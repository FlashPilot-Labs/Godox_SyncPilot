/* The two repeated 16-bit sync words are compared in phase. No RF timing model. */
const SyncAnalysis = (() => {
  "use strict";
  const FACTORY = 50024, LAST = 65535, N = 100;
  const pop = new Uint8Array(65536);
  for (let x=1; x<=LAST; x++) pop[x] = pop[x>>1]+(x&1);
  const word = (k,id) => Math.floor(k/(id+1));
  const words = k => Array.from({length:N}, (_,i)=>word(k,i));
  const stock = words(FACTORY);
  const valid = k => Number.isInteger(k) && k>=8190 && k<=LAST && new Set(words(k)).size===N;
  function validateIDs(ids) {
    if (!Array.isArray(ids) || !ids.length || ids.length>N || new Set(ids).size!==ids.length ||
        ids.some(i=>!Number.isInteger(i) || i<0 || i>=N)) throw Error("请填写互不重复的无线 ID，范围为 0–99。");
  }
  function nearest(x, table, skip=-1) {
    let min=17, match=[];
    for(let i=0; i<N; i++) if (i!==skip) {
      const d = pop[x^table[i]];
      if (d<min) {min=d; match=[i];}
      else if(d===min) match.push(i);
    }
    return {min, match};
  }
  // A short-period word or preamble-like word deserves separate bench testing.
  function shape(v) {
    const run=Math.max(...v.toString(2).padStart(16,"0").match(/0+|1+/g).map(x=>x.length));
    const pattern=Math.min(pop[v^0xaaaa],pop[v^0x5555]);
    return {run, pattern, caution:run>=12 || pattern<=1 || (v&255)===(v>>8)};
  }
  function inspect(k) {
    if(!Number.isInteger(k)||k<1||k>LAST) throw Error("常数需为 1–65535 的整数。");
    const w=words(k), rows=[];
    let exact=0, close=0, internal=0, repeats=0;
    for(let id=0;id<N;id++) {
      const x=w[id], external=nearest(x,stock), local=nearest(x,w,id);
      if(external.min===0) exact++;
      if(external.min===1) close++;
      for(let j=0;j<id;j++) {
        if(w[j]===x) repeats++;
        else if(pop[w[j]^x]===1) internal++;
      }
      rows.push({id,x,external,local,shape:shape(x),min:Math.min(external.min,local.min)});
    }
    return {k,rows,exact,close,internal,repeats,valid:valid(k)};
  }

  // Only records that keep 100 different words with zero exact OEM matches
  // enter the automatic ranking. Cache distances to the closest factory ID.
  let candidates;
  function catalogue() {
    if(candidates) return candidates;
    const dist=new Uint8Array(65536).fill(17);
    for(let i=0;i<=LAST;i++) for(let j=0;j<N;j++) {
      const v=pop[i^stock[j]];
      if(v<dist[i]) dist[i]=v;
    }
    const result=[], w=new Uint16Array(N);
    let unique=0;
    for(let k=8190;k<=LAST;k++) {
      let exact=false, close=0, distinct=true;
      for(let i=0;i<N;i++) {
        const x=w[i]=word(k,i);
        if(i && x===w[i-1]) {distinct=false;break;}
        if(!dist[x]) exact=true;
        if(dist[x]===1) close++;
      }
      if(!distinct) continue;
      unique++;
      if(exact) continue;
      let internal=0;
      const local=new Uint8Array(N).fill(17), ext=new Uint8Array(N);
      for(let i=0;i<N;i++) {
        ext[i]=dist[w[i]];
        for(let j=0;j<i;j++) {
          const d=pop[w[i]^w[j]];
          if(d===1) internal++;
          if(d<local[i]) local[i]=d;
          if(d<local[j]) local[j]=d;
        }
      }
      result.push({k,close,internal,local,ext});
    }
    return candidates={unique, result};
  }
  function recommend(ids) {
    validateIDs(ids);
    const {result}=catalogue();
    const ranked=result.map(r=>{
      const distances=ids.map(id=>Math.min(r.ext[id],r.local[id]));
      const safe=distances.filter(v=>v>=2).length;
      const quality=ids.map(id=>shape(word(r.k,id)).caution?0:1);
      // Prefer covering all requested IDs. When coverage is impossible,
      // prefer protecting earlier entries before comparing overall coverage.
      const rank=[+(safe===ids.length),...distances.map(x=>+(x>=2)),
        ...quality,...distances, ...ids.map(i=>r.ext[i]), -r.close-r.internal, -r.close];
      return {k:r.k,rank};
    });
    ranked.sort((a,b)=>{
      for(let i=0;i<a.rank.length;i++) if(a.rank[i]!==b.rank[i]) return b.rank[i]-a.rank[i];
      return a.k-b.k;
    });
    return ranked.map(r=>r.k);
  }
  // Distribute independent users among strong alternatives. Preserve coverage for
  // each priority and avoid choosing adjacent words for the first priority.
  function shortlist(ids,ranked) {
    const records = new Map(catalogue().result.map(r=>[r.k,r]));
    const distance=(k,id)=>Math.min(records.get(k).ext[id],records.get(k).local[id]);
    const top=ranked[0], chosen=[], first=[];
    const thresholds=ids.map(id=>Math.min(3,distance(top,id)));
    const caution=ids.map(id=>shape(word(top,id)).caution);
    for(const k of ranked.slice(0,128)){
      const x=word(k,ids[0]);
      if(first.some(v=>pop[v^x]<2)) continue;
      if(ids.some((id,i)=>distance(k,id)<thresholds[i] || (!caution[i] && shape(word(k,id)).caution))) continue;
      first.push(x); chosen.push(k);
      if(chosen.length===32) break;
    }
    return chosen;
  }
  return {FACTORY,LAST,word,words,stock,valid,inspect,validateIDs,recommend,shortlist,
    stats:()=>({unique:catalogue().unique,candidates:catalogue().result.length})};
})();
if(typeof module!=="undefined")module.exports=SyncAnalysis;
