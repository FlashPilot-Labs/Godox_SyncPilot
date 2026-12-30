"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const crypto=require("node:crypto");
const F=require("../src/firmware.js"), A=require("../src/analysis.js"), profiles=require("../profiles/devices.json");
const factory = A.FACTORY;
const hash=(algo,d)=>crypto.createHash(algo).update(d).digest("hex");
const load=p=>fs.readFileSync(path.join(process.argv[2],p.name+".bin"));
async function main(){
  assert.equal(profiles.length,79);
  for(const len of [0,1,55,56,63,64,65,120,2114,753664]){
    const d=crypto.randomBytes(len);
    assert.equal(F.hex(F.md5(d)),hash("md5",d));
  }
  const catalog=A.stats();
  assert.deepEqual(catalog,{unique:56821,candidates:3394});
  assert.equal(A.inspect(factory).internal,11);
  assert.equal(A.inspect(factory).rows[79].local.min,1);
  for(const v of [0,-1,1,8189,8200,9800,65536,1.5,NaN])assert(!A.valid(v));
  for(const v of [8190,9801,50024,65535])assert(A.valid(v));
  for(const arr of [[],[1,1],[0,100],[0.1],[-1]])assert.throws(()=>A.validateIDs(arr));
  for(const ids of [[0],[1],[99],[25,8,99],[1,2,3]]){
    const ranked=A.recommend(ids), pool=A.shortlist(ids,ranked);
    const best=A.inspect(ranked[0]);
    assert.equal(pool[0],ranked[0]);
    assert(pool.length>=2 && pool.length<=32);
    for(const k of pool){
      const r=A.inspect(k);
      assert.equal(r.exact,0);
      assert.equal(r.repeats,0);
      assert(ids.every(id=>r.rows[id].min>=Math.min(3,best.rows[id].min) && r.rows[id].min>=2));
      for(const other of pool)if(other!==k){
        const xor=A.word(other,ids[0])^r.rows[ids[0]].x;
        assert(xor && (xor & (xor-1)));
      }
    }
  }
  const results=[];
  for(const p of profiles){
    const d=load(p),before=hash("sha256",d);
    assert.equal(before,p.sha);
    assert.equal((await F.identify(d,profiles)).k,factory);
    for(const k of [8190,32768,40859,65535]){
      const r=await F.convert(d,profiles,k);
      assert.equal(r.out.length,d.length);
      assert.equal(r.hash,hash("sha256",r.out));
      assert.equal((await F.identify(r.out,profiles)).k,k);
      if(p.tail)assert.equal(hash("md5",r.out.subarray(0,p.tail)),F.hex(r.out.subarray(p.tail,p.tail+16)));
      const back=await F.convert(r.out,profiles,factory);
      assert(Buffer.from(back.out).equals(d));
      results.push([p.name,k,r.hash]);
    }
    const prev=await F.convert(d,profiles,32973);
    assert.equal((await F.convert(prev.out,profiles,48158)).hash,(await F.convert(d,profiles,48158)).hash);
    assert.equal(hash("sha256",d),before);
    for(const at of [0,d.length-1, p.tail || (p.sites[0][0]+4)]){
      const t=Buffer.from(d); t[at]^=1;
      await assert.rejects(F.identify(t,profiles));
    }
    if(p.tail){
      const wrong=Buffer.from(prev.out); wrong[20]^=1;
      wrong.set(F.md5(wrong.subarray(0,p.tail)),p.tail);
      await assert.rejects(F.identify(wrong,profiles));
    }
    await assert.rejects(F.identify(d.subarray(0,-1),profiles));
    await assert.rejects(F.convert(d, profiles,9800));
    if(p.sites.length===2){
      const t=Buffer.from(d); t[p.sites[0][0]+2]^=1;
      if(p.tail)t.set(F.md5(t.subarray(0,p.tail)),p.tail);
      await assert.rejects(F.identify(t,profiles));
    }
  }
  process.stdout.write(JSON.stringify(results));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
