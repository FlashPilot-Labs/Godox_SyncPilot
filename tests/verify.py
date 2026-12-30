"""Match JS output hashes independently. Emulate only the ID arithmetic and register writes."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import struct
import capstone as cs
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_THUMB, UC_MODE_MCLASS, UC_HOOK_CODE
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R4, UC_ARM_REG_SP, UC_ARM_REG_PC, UC_ARM_REG_LR

ROOT=Path(__file__).resolve().parents[1]
md=cs.Cs(cs.CS_ARCH_ARM,cs.CS_MODE_THUMB|cs.CS_MODE_MCLASS)
if not __debug__:
    raise SystemExit("Run with Python assertions enabled")


def oracle(original, profile, facts, k):
    d=bytearray(original)
    for path in facts['paths']:
        a=path['offset']
        if path['table'] and path['table'][0]=='433':
            continue
        if path['kind']=='pool':
            assert struct.unpack_from('<I',d,a)[0]==50024
            struct.pack_into('<I',d,a,k)
        else:
            reg=(d[a+3]&15)
            h1=0xf240+(k>>12)+(((k>>11)&1)<<10)
            h2=(reg<<8)+(k&255)+(((k>>8)&7)<<12)
            struct.pack_into('<HH',d,a,h1,h2)
            op,=md.disasm(bytes(d[a:a+4]),a)
            assert op.mnemonic=='movw' and op.op_str==f'r{reg}, #{k:#x}',op.op_str
    end=profile['tail']
    if end:
        d[end:end+16]=hashlib.md5(d[:end]).digest()
    return bytes(d)


def emulate(d,facts,k):
    base=facts['base']
    count=0
    cpu=Uc(UC_ARCH_ARM, UC_MODE_THUMB|UC_MODE_MCLASS)
    cpu.mem_map(base&~4095, (len(d)+(base&4095)+4095)&~4095)
    cpu.mem_write(base,d)
    cpu.mem_map(0x20000000,0x10000)
    for p in facts['paths']:
        entry=base+p['entry']
        first=base+p['call']
        indirect=p['kind']=='buffer'
        stop=first+(16 if indirect else 8)+4
        expected=50024 if p['table'] and p['table'][0]=='433' else k
        seen=[]
        def capture(cpu,addr,size,user):
            reg,val=cpu.reg_read(UC_ARM_REG_R0),cpu.reg_read(UC_ARM_REG_R1)
            if indirect:
                assert cpu.reg_read(UC_ARM_REG_R2)==1
                val=cpu.mem_read(val,1)[0]
            seen.append((reg,val))
            cpu.reg_write(UC_ARM_REG_PC,cpu.reg_read(UC_ARM_REG_LR))
        target=base+p['writer']
        hooks=[cpu.hook_add(UC_HOOK_CODE,capture,begin=target,end=target)]
        if p['kind']=='delayed':
            def skip(cpu,addr,size,user):
                cpu.reg_write(UC_ARM_REG_PC,cpu.reg_read(UC_ARM_REG_LR))
            calls=[int(t[1:],16) for addr,n,m,t in md.disasm_lite(d[entry-base:first-base],entry) if m=='bl']
            assert len(calls)==3 and calls[0]==calls[1]
            for addr in set(calls):
                hooks.append(cpu.hook_add(UC_HOOK_CODE,skip,begin=addr,end=addr))
        for i in range(100):
            seen.clear()
            cpu.reg_write(UC_ARM_REG_SP,0x2000fff0)
            cpu.reg_write(UC_ARM_REG_R0, i if p['kind']!='inline' else 222)
            cpu.reg_write(UC_ARM_REG_R4, i if p['kind']=='inline' else 222)
            cpu.emu_start(entry|1,stop,count=2000)
            q=expected//(i+1)
            assert cpu.reg_read(UC_ARM_REG_PC)==stop and seen==[(4,q>>8),(5,q&255)],(facts['model'],p,i,k,seen,hex(cpu.reg_read(UC_ARM_REG_PC)))
            count+=1
        for hook in hooks:
            cpu.hook_del(hook)
    return count


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('folder',type=Path)
    folder=ap.parse_args().folder.absolute()
    profiles=json.loads((ROOT/'profiles/devices.json').read_text('utf8'))
    reports=json.loads((ROOT/'docs/evidence.json').read_text('utf8'))
    hashes=json.loads(subprocess.check_output(['node',ROOT/'tests/check.cjs',folder],cwd=ROOT))
    expected={(n,k):digest for n,k,digest in hashes}
    assert len(expected)==4*len(profiles)
    count=0
    for p,facts in zip(profiles,reports,strict=True):
        assert p['name']==facts['model']
        data=(folder/(p['name']+'.bin')).read_bytes()
        for k in (50024,8190,32768,40859,65535):
            d=oracle(data,p,facts,k)
            assert hashlib.sha256(d).hexdigest()==(p['sha'] if k==50024 else expected[p['name'],k])
            count+=emulate(d,facts,k)
        print('OK',p['name'],flush=True)
    print(f'Passed {len(profiles)} profiles, {len(expected)} independent hashes and {count} ARM path/ID cases.')


if __name__=='__main__':
    main()
