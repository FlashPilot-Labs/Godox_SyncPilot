"""Derive an allowlist from known raw G3 BINs. Never writes a firmware file."""
import argparse
import hashlib
import json
import re
import struct
from collections import Counter
from pathlib import Path

import capstone as cs

ROOT = Path(__file__).resolve().parents[1]
MD = cs.Cs(cs.CS_ARCH_ARM, cs.CS_MODE_THUMB | cs.CS_MODE_MCLASS)
TAIL = bytes.fromhex('aa55669977882233')
FACTORY = 50024


def need(ok, message):
    if not ok:
        raise ValueError(message)


def word(data, at):
    return struct.unpack_from('<I', data, at)[0]


def call(data, at):
    op = next(MD.disasm_lite(data[at:at+4], at), None)
    if op and op[2] == 'bl':
        return int(op[3][1:], 16)


def find(data, pattern):
    return [m.start() for m in re.finditer(pattern, data, re.S) if not m.start() % 2]


def wrapper(data):
    if not data.endswith(TAIL):
        return 0
    n = int.from_bytes(data[-10:-8], 'little')
    end = len(data) - 26 - n
    need(0 < n < 256 and end > 0, 'bad trailer')
    need(hashlib.md5(data[:end]).digest() == data[end:end+16], 'bad content digest')
    need(data[end+16:-10].decode('ascii').lower().endswith('.bin'), 'unexpected trailer name')
    return end


def refs(d, x):
    return [p for p in range(max(0, x-1024), x, 2)
            if d[p+1] >> 3 == 9 and ((p+4) & ~3) + 4*d[p] == x]


def paths(d):
    # offset, encoding, entry, address of first writer call, code loading K
    for x in find(d, rb'\x68\xc3\x00\x00'):
        if x % 4:
            continue
        p, = refs(d, x)
        if d[p:p+8] == bytes.fromhex('0c4a10b5411c1046'):
            yield x, 'pool', p, p+18, p
        elif d[p-4:p+4] == bytes.fromhex('10b501460b48491c'):
            yield x, 'pool', p-4, p+14, p
        else:
            raise ValueError('unknown literal reference')
    for x in find(d, rb'\x4c\xf2\x68[\x30-\x3f]'):
        reg = d[x+3] & 15
        if reg == 0 and d[x+4:x+10] == bytes.fromhex('611cb0fbf1f4'):
            need(d[x-16:x-10] == bytes.fromhex('70b514460546'), 'unexpected inline ID source')
            yield x, 'inline', x, x+14, x
        elif reg == 1 and d[x-2:x] == b'\x10\xb5' and d[x+4:x+10] == bytes.fromhex('401cb1fbf0f4'):
            yield x, 'movw', x-2, x+14, x
        elif reg == 4 and d[x-6:x] == bytes.fromhex('0122034610b5'):
            yield x, 'buffer', x-6, x+24, x
        elif reg in (4, 6) and d[x+4:x+6] == b'\x36\x20' and d[x-4:x-2] == b'\x70\xb5':
            yield x, 'delayed', x-4, x+36, x
        else:
            raise ValueError('unknown instruction context')


def table(d, entry, base, writer, buffer):
    choices = []
    for ptr in range(entry-32, entry, 2):
        index = word(d, ptr)-base
        if index <= 0 or index+100 >= len(d) or not refs(d, ptr):
            continue
        for stride, count, lo, hi, band in ((32,32,2400,2500,'2.4'),(33,32,2400,2500,'2.4'),
                                             (-36,32,2400,2500,'2.4'),(3,3,400,470,'433')):
            if index + stride*2 < 0:
                continue
            channel = [sum(d[index+j+stride*k] << (16-8*k) for k in range(3))*26/65536
                       for j in range(count)]
            if lo < min(channel) and max(channel) < hi and all(a < b for a,b in zip(channel,channel[1:])):
                choices.append((band,index,stride))
    if not choices:
        return None
    value, = choices
    # The same register writer must also handle FREQ2, FREQ1 and FREQ0.
    regs = set()
    for a in range(entry-220, entry, 2):
        if d[a+1] == 0x20 and call(d, a+(6 if buffer else 2)) == writer:
            regs.add(d[a])
    need({13,14,15} <= regs, f'frequency writer {regs}')
    return value


def radio(d, writer, buf):
    if buf:
        hi = find(d, rb'\xc3\x22\x0d\xeb\x08\x01\x8d\xf8\x07\x20\x04\x20\x22\x46....\x68\x22\x0d\xeb\x08\x01\x8d\xf8\x07\x20\x05\x20\x22\x46')
        mode = find(d, rb'.\x22\x0d\xeb\x08\x01\x8d\xf8\x07\x20\x12\x20\x22\x46')
        gap, step = 14, 18
    else:
        hi = find(d, rb'\xc3\x21\x04\x20....\x68\x21\x05\x20')
        mode = find(d, rb'.\x21\x12\x20')
        gap, step = 4, 8
    start, = [a for a in hi if call(d,a+gap) == call(d,a+gap+step) == writer]
    modes = [(a,d[a]) for a in mode if call(d,a+gap) == writer]
    need(modes and all((v & 7) == 3 for _,v in modes), f'unexpected sync mode {modes}')
    return [start, start+step], modes


def analyze(f):
    d = f.read_bytes()
    end = wrapper(d)
    data = d[:end] if end else d
    # Resolve the APP base from a PC-relative channel table and check the reset vector.
    freq, = [m.start() for m in re.finditer(re.escape(b'\x5c'*3+b'\x5d'*12), data)]
    sites = list(paths(data))
    need(1 <= len(sites) <= 2, 'unexpected number of sites')
    bases = {word(data,i)-freq for x,kind,entry,w,load in sites for i in range(entry-32,entry,2)
             if (word(data,i)-freq) % 2048 == 0 and 0x08000000 <= word(data,i)-freq <= word(data,4) < word(data,i)-freq+len(data)}
    base, = bases
    result = []
    for x,kind,entry,w,load in sites:
        wr = call(data,w)
        need(wr and wr < len(data) and wr == call(data,w+(16 if kind=='buffer' else 8)), 'SYNC1/0 writers')
        tab = table(data,entry,base,wr,kind=='buffer')
        result.append(dict(offset=x,kind=kind,entry=entry,call=w,writer=wr,table=tab))
    writers = {p['writer'] for p in result if p['table'] and p['table'][0]=='2.4'}
    writer, = writers
    for p in result:
        if p['table'] and p['table'][0]=='433':
            need(p['writer']!=writer, 'shared out-of-band writer')
        else:
            need(p['writer']==writer and (p['table'] or p['kind']=='inline'), 'unclassified writer')
    active = [p for p in result if p['writer']==writer]
    init,modes = radio(data,writer,active[0]['kind']=='buffer')
    profile = dict(name=f.stem,size=len(d),sha=hashlib.sha256(d).hexdigest(),tail=end,
                   sites=[[p['offset'], 'pool' if p['kind']=='pool' else 'movw'] for p in active],
                   preserve433=len(active)<len(sites))
    return profile,dict(model=f.stem,base=base,paths=result,init=init,modes=modes)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--write',action='store_true',help='Write profiles only after review')
    args=parser.parse_args()
    profiles,report=[],[]
    for f in sorted(args.folder.glob('*.bin')):
        try:
            profile,notes=analyze(f)
            profiles.append(profile)
            report.append(notes)
        except Exception as e:
            print(f.name,repr(e))
    print('classified',len(profiles),'paths',Counter(p['kind'] for r in report for p in r['paths']),
          'band',Counter(p['table'][0] if p['table'] else 'shared' for r in report for p in r['paths']),
          'trailers',sum(bool(p['tail']) for p in profiles),'settings',Counter(v for r in report for a,v in r['modes']))
    need(len(profiles)==len(list(args.folder.glob('*.bin')))==len({p['sha'] for p in profiles})>0,'incomplete or duplicate inputs')
    doc='[\n'+',\n'.join('  '+json.dumps(p,ensure_ascii=False) for p in profiles)+'\n]\n'
    if args.write:
        (ROOT/'profiles/devices.json').write_text(doc,encoding='utf8',newline='\n')
        (ROOT/'docs/evidence.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8',newline='\n')
    else:
        need(doc==(ROOT/'profiles/devices.json').read_text('utf8'),'different profiles')
        saved=json.loads((ROOT/'docs/evidence.json').read_text('utf8'))
        need(json.loads(json.dumps(report))==saved, 'different evidence')


if __name__=='__main__':
    main()
