/* All changes take place in a copy, only after exact profile recognition. */
const SyncFirmware = ((analysis) => {
  "use strict";
  const {FACTORY}=analysis;
  const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
  function check(test,reason){if(!test) throw Error(reason);}
  async function sha(data) {
    check(globalThis.crypto?.subtle, "浏览器无法校验 SHA-256。请用新版 Chrome 或 Edge 打开本地 HTML。");
    return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", data)));
  }
  // RFC 1321 file digest for the known G3 trailer format only.
  const mdK=Int32Array.from({length:64},(_,i)=>Math.floor(Math.abs(Math.sin(i+1))*4294967296));
  const rot=[7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21];
  function md5(bytes){
    const len=bytes.length, pad=new Uint8Array((len+72)&~63);
    pad.set(bytes); pad[len]=128;
    const view=new DataView(pad.buffer);
    view.setUint32(pad.length-8,len*8,true);
    const state=new Int32Array([0x67452301,0xefcdab89,0x98badcfe,0x10325476]);
    for(let pos=0;pos<pad.length;pos+=64){
      let [a,b,c,d]=state;
      for(let i=0;i<64;i++){
        let g,f;
        if(i<16){ f=(b&c)|(~b&d);g=i; }
        else if(i<32){ f=(d&b)|(~d&c);g=(5*i+1)&15; }
        else if(i<48){ f=b^c^d;g=(3*i+5)&15; }
        else { f=c^(b|~d);g=(7*i)&15; }
        const r=rot[(i>>4)*4+(i&3)];
        const x=(a+f+mdK[i]+view.getInt32(pos+g*4,true))|0;
        const next=(b+((x<<r)|(x>>>(32-r))))|0;
        a=d;d=c;c=b;b=next;
      }
      state[0]+=a;state[1]+=b;state[2]+=c;state[3]+=d;
    }
    const result=new DataView(new ArrayBuffer(16));
    state.forEach((v,i)=>result.setInt32(i*4,v,true));
    return new Uint8Array(result.buffer);
  }
  function read(d,[p,type]){
    if(type==="pool"){
      check(!d[p+2]&&!d[p+3],"常量池格式不匹配。");
      return d[p]|(d[p+1]<<8);
    }
    check(type==="movw" && (d[p]&240)===64 && (d[p+1]&251)===242 && d[p+3]<128,"指令不匹配。");
    return ((d[p]&15)<<12)|((d[p+1]&4)<<9)|((d[p+3]&112)<<4)|d[p+2];
  }
  function write(d,[p,type],k){
    if(type==="pool"){d[p]=k&255; d[p+1]=k>>8; return;}
    d[p]=64|(k>>12);
    d[p+1]=242|((k>>9)&4);
    d[p+2]=k&255;
    d[p+3]=(d[p+3]&15)|((k>>4)&112);
  }
  function withConstant(d,profile,k){
    const copy=Uint8Array.from(d);
    for(const site of profile.sites) write(copy,site,k);
    if(profile.tail) copy.set(md5(copy.subarray(0,profile.tail)),profile.tail);
    return copy;
  }
  async function identify(d,profiles){
    check(d instanceof Uint8Array && d.length>0,"文件为空或不可读。");
    const possible=profiles.filter(p=>p.size===d.length);
    check(possible.length,"文件大小不匹配。请使用支持列表中的原厂 BIN。");
    const hash=await sha(d);
    for(const p of possible){
      if(p.tail && hex(md5(d.subarray(0,p.tail)))!==hex(d.subarray(p.tail,p.tail+16)))continue;
      let k;
      try{
        const codes=p.sites.map(s=>read(d,s));
        if(!codes.every(x=>x===codes[0])) continue;
        k=codes[0];
      } catch {continue;}
      if(hash===p.sha && k===FACTORY)return {profile:p,k,hash};
      // Reconstitute the factory image and verify its entire SHA-256.
      if(analysis.valid(k) && k!==FACTORY && await sha(withConstant(d,p,FACTORY))===p.sha)
        return {profile:p,k,hash};
    }
    throw Error("未通过原厂指纹或尾部校验。请核对原厂版本，勿使用其他改版。");
  }
  async function convert(d,profiles,k){
    check(analysis.valid(k),"常数超出范围或造成组内同步字重复。");
    const before=await identify(d,profiles), p=before.profile;
    const out=withConstant(d,p,k);
    const after=await identify(out,[p]);
    check(after.k===k && out.length===d.length,"输出回读失败。");
    if(k===FACTORY)check(after.hash===p.sha,"恢复结果与原厂不同。");
    const allowed=new Set();
    for(const [a,t] of p.sites)for(let i=0;i<(t==="pool"?2:4);i++)allowed.add(a+i);
    if(p.tail)for(let i=0;i<16;i++)allowed.add(p.tail+i);
    let changes=0;
    for(let i=0;i<d.length;i++)if(out[i]!==d[i]){
      check(allowed.has(i),"检测到修改范围之外的变化。");changes++;
    }
    return {out,changes,hash:after.hash,profile:p,from:before.k,k,
      name:p.name+(k===FACTORY?"":"_sync"+k)+".bin"};
  }

  // Store only the files explicitly provided by the user, with UTF-8 paths.
  const table=Uint32Array.from({length:256},(_,n)=>{
    for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;
    return n;
  });
  function zip(entries){
    const local=[],central=[],encoder=new TextEncoder();
    let offset=0,length=0;
    for(const {name,out} of entries){
      const fn=encoder.encode(name);
      let crc=-1;
      for(const v of out)crc=table[(crc^v)&255]^(crc>>>8);
      const header=new DataView(new ArrayBuffer(30));
      header.setUint32(0,0x04034b50,true);
      header.setUint16(4,20,true);header.setUint16(6,2048,true);
      header.setUint16(12,33,true);
      header.setUint32(14,~crc,true);header.setUint32(18,out.length,true);
      header.setUint32(22,out.length,true);header.setUint16(26,fn.length,true);
      const index=new DataView(new ArrayBuffer(46));
      index.setUint32(0,0x02014b50,true);index.setUint16(4,20,true);
      new Uint8Array(index.buffer,6,26).set(new Uint8Array(header.buffer,4,26));
      index.setUint32(42,offset,true);
      local.push(header,fn,out);central.push(index,fn);
      offset+=30+fn.length+out.length;length+=46+fn.length;
    }
    const end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,entries.length,true);end.setUint16(10,entries.length,true);
    end.setUint32(12,length,true);end.setUint32(16,offset,true);
    return new Blob([...local,...central,end],{type:"application/zip"});
  }
  return {identify,convert,zip,sha,md5,hex};
})(typeof module!=="undefined"?require("./analysis.js"):SyncAnalysis);
if(typeof module!=="undefined")module.exports=SyncFirmware;
