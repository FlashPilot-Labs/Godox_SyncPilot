(() => {
"use strict";
const A=SyncAnalysis,F=SyncFirmware,$=id=>document.getElementById(id);
const t=(zh,en)=>english?en:zh;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const icon=id=>'<svg aria-hidden="true"><use href="#ico-'+id+'"/></svg>';
const hx=x=>"0x"+x.toString(16).toUpperCase().padStart(4,"0");
const idstr=x=>"ID "+String(x).padStart(2,"0")+(x===0?" · OFF":"");
let english=false, dark=false, ids=["1"], mode="auto", selected=0, choice=0, ranked=[], files=[], analysis=null, busy=false;
try{const saved=localStorage.getItem("syncpilot-theme");dark=saved?saved==="dark":!!window.matchMedia?.("(prefers-color-scheme: dark)").matches;}catch{}
function applyTheme(){
  document.documentElement.dataset.theme=dark?"dark":"light";
  const label=dark?t("切换到浅色模式","Switch to light mode"):t("切换到深色模式","Switch to dark mode");
  $("theme").innerHTML=icon(dark?"sun":"moon");
  $("theme").title=label;$("theme").setAttribute("aria-label",label);
  $("theme").setAttribute("aria-pressed",dark);
}
const choices=new Map();
const numbers=()=>ids.map(x=>/^\d{1,2}$/.test(x)?Number(x):NaN);
const idOK=()=>{try{A.validateIDs(numbers());return true;}catch{return false;}};
function translate(){
  document.documentElement.lang=english?"en":"zh-CN";
  document.title="SyncPilot · "+t("无线同步字配置","Wireless sync setup");
  document.querySelectorAll("[data-l]").forEach(e=>e.textContent=e.dataset.l.split("|")[+english]);
  $("lang").textContent=t("EN","中文");
  $("number").textContent=PROFILES.length;
  applyTheme();
}
function refreshIDs(){
  $("ids").innerHTML=ids.map((x,i)=>'<div class="idRow"><label for="id'+i+'">#'+(i+1)+'</label>'+
    '<input autocomplete="off" inputmode="numeric" maxlength="3" id="id'+i+'" data-id="'+i+'" value="'+esc(x)+'">'+
    '<small>0–99</small>'+[[-1,"↑",t("上移","Move up"),!i],[1,"↓",t("下移","Move down"),i===ids.length-1],[0,icon("close"),t("删除","Remove"),ids.length===1]].map(([delta,label,name,disabled])=>
    '<button data-idx="'+i+'" data-move="'+delta+'" aria-label="'+name+'" title="'+name+'" '+(disabled?"disabled":"")+'>'+label+'</button>').join("")+'</div>').join("");
  $("add").disabled=ids.length>=100;
}
function clearReceipt(){$("receipt").innerHTML="";}
function regenerate(){
  clearReceipt();
  ranked=[];
  if(idOK() && mode==="auto"){
    const ordered=numbers(), key=ordered.join(","), all=A.recommend(ordered);
    const pool=A.shortlist(ordered,all);
    const start=choices.get(key) ?? pool[crypto.getRandomValues(new Uint32Array(1))[0]%pool.length];
    choices.set(key,start);
    ranked=[...pool,...all.filter(k=>!pool.includes(k))];
    choice=ranked.indexOf(start);
    $("k").value=start;
  } else if(mode==="restore")$("k").value=A.FACTORY;
  else if(mode==="auto")$("k").value="";
  render();
}
function showMode(next){
  mode=next;
  if(next==="manual" && +$("k").value===A.FACTORY)$("k").value="";
  regenerate();
  if(next==="manual"){$("k").focus();$("k").select();}
}
function bits(x,y,highlight){
  return '<div class="bits" aria-hidden="true">'+x.toString(2).padStart(16,"0").split("").map((c,i)=>
    '<span class="'+(highlight && ((x^y)>>(15-i)&1)?"diff":"")+'">'+c+'</span>').join("")+'</div>';
}
const bitGap=n=>n?t("相差 "+n+" 位",n+(n===1?" bit":" bits")+" apart"):t("完全相同","Identical");
const idList=list=>list.map(i=>idstr(i).replaceAll(" ","&nbsp;")).join(t("、",", "));
function nearest(n){
  const count=n.match.length;
  const label=count===1?t("最近","Closest"):t(count+" 个并列",count+" tied");
  return label+" · "+idList(n.match.slice(0,5))+(count>5?" …":"");
}
function gapGuide(){
  const levels=[
    [t("完全相同","Identical"),"16",t("仅靠同步字无法区分，建议避开","Indistinguishable by sync word. Avoid.")],
    [t("相差 1 位","1 bit"),"15",t("仍在容差内，可能串闪","Within tolerance. Cross-trigger possible.")],
    [t("相差 2 位","2 bits"),"14",t("刚超出容差，达到建议下限","Just outside tolerance. Suggested minimum.")],
    [t("相差 ≥ 3 位","3+ bits"),"≤ 13",t("区分余量更大，同等条件下优先选","More margin. Prefer when other factors tie.")]
  ];
  return '<details class="guide-fold"><summary>'+t("位差判定标准与模型说明","Gap reference & model notes")+'</summary>'+
    '<table class="gaps"><thead><tr><th>'+t("位差","Gap")+'</th><th>'+t("相同位数","Bits alike")+'</th><th>'+t("如何选择","What it means")+'</th></tr></thead><tbody>'+
    levels.map(([gap,same,note],i)=>'<tr><th scope="row" class="'+(i<2?"warn":"")+'">'+gap+'</th><td>'+same+' / 16</td><td>'+note+'</td></tr>').join("")+
    '</tbody></table><p class="riskkey">'+t("按同步字对齐、无传输误码的接收模型估算，实际串闪情况需实测。","Assumes aligned words with no transmission errors. Verify with real devices.")+'</p></details>';
}
function showAnalysis(){
  $("currentId").hidden=!analysis || mode==="restore";
  $("currentId").textContent="";
  if(!analysis){
    if(mode==="restore"){
      $("preview").innerHTML='<div class="placeholder">'+t("恢复原厂常数 50024，无需填写 ID。","Restoring factory K = 50024. No IDs required.")+'</div>';
      $("risk").innerHTML='<p class="hint">'+t("只导出与原厂 SHA-256 完全一致的文件。","Only files matching the factory SHA-256 are exported.")+'</p>';
      return;
    }
    $("preview").innerHTML='<div class="placeholder">'+t("请先填写有效的 ID 和常数","Enter a valid ID and constant")+'</div>';
    $("risk").innerHTML='<p class="hint">'+t("等待有效输入","Waiting for valid input")+'</p>';
    return;
  }
  const nums=numbers(), id=nums[selected], data=analysis.rows[id], original=A.stock[id];
  const changes=original.toString(2).padStart(16,"0").split("").filter((v,i)=>+v!==((data.x>>(15-i))&1)).length;
  const tabs=nums.map((x,i)=>'<button data-tab="'+i+'" class="'+(i===selected?"active":"")+'" aria-pressed="'+(i===selected)+'">'+idstr(x)+'</button>').join("");
  $("preview").innerHTML='<div class="tabs">'+tabs+'</div>'+
    '<div class="signal-row"><div class="signal"><div class="val"><small>'+t("原厂同步字","Factory word")+'</small><b>'+hx(original)+'</b></div>'+icon("arrow")+
    '<div class="val"><small>'+t("目标同步字","Target word")+'</small><b class="new">'+hx(data.x)+'</b></div></div><span class="delta-pill">'+changes+' / 16 '+t("位变化","bits changed")+'</span></div>'+
    '<div class="bits-wrap">'+bits(original,data.x,false)+bits(data.x,original,true)+'</div>'+
    '<div class="legend">'+t("上排原厂 · 下排目标（反白为变化位）","Top: stock · Bottom: target (inverted = changed)")+'</div>';
  const active=$("preview").querySelector(".tabs .active");
  if(active)active.parentNode.scrollLeft=Math.max(0,active.offsetLeft-active.parentNode.offsetLeft-50);
  if(mode==="restore"){
    $("risk").innerHTML='<p class="hint">'+t("还原后与原厂完全一致，无需比较位差。导出时会核对原厂 SHA-256。","Restoring factory values. No distance check needed. Export verifies the original SHA-256.")+'</p>';
    return;
  }
  $("currentId").textContent=idstr(id);
  function metric(title,item){
    return '<div class="metric"><div class="metric-top"><span>'+title+'</span><b class="'+(item.min<=1?"warn":"")+'">'+bitGap(item.min)+'</b></div><small>'+nearest(item)+'</small></div>';
  }
  const atRisk=nums.filter(i=>analysis.rows[i].min<=1);
  const summary=atRisk.length?
    t("常用 ID 中，"+idList(atRisk)+" 至少有一项相差 0–1 位。建议换常数或改用其他 ID。",
      "Check "+idList(atRisk)+". At least one comparison is within 1 bit. Try another constant or ID."):
    t("所选 "+nums.length+" 个常用 ID 的两项位差均 ≥ 2 位。",
      "All preferred IDs ("+nums.length+") differ by at least 2 bits in both comparisons.");
  $("risk").innerHTML='<div class="metrics-grid">'+
    metric(t("对比原厂 100 ID","vs. 100 factory IDs"),data.external)+
    metric(t("对比本方案 99 ID","vs. 99 preset IDs"),data.local)+
    '</div><p class="preferred'+(atRisk.length?" warn":"")+'">'+summary+'</p>'+
    (data.shape.caution?'<p class="warn-msg">'+t("当前同步字含过长连续位、重复字节或接近前导码，建议换一个常数。","Long run, repeated byte or preamble-like word. Try another constant.")+'</p>':'')+
    gapGuide();
}
function render(){
  $("modes").querySelectorAll("button").forEach(b=>{b.classList.toggle("active",b.dataset.mode===mode); b.setAttribute("aria-pressed",b.dataset.mode===mode);});
  $("k").readOnly=mode!=="manual";$("another").hidden=mode!=="auto";$("another").disabled=!ranked.length;
  const value=$("k").value, k=Number(value);
  const ok=/^\d{1,5}$/.test(value)&&k>0&&k<=65535;
  analysis=idOK()&&ok?A.inspect(k):null;
  $("hex").textContent=ok?hx(k):"—";
  $("explain").textContent=mode==="auto"?
    t("按常用 ID 从 3,394 个候选中推荐。整套设备请通过顶部「方案管理」保存共用。","Ranked from 3,394 candidates. Save via Presets above to reuse across your set."):
    mode==="manual"?t("整数 8190–65535。低于 9801 时部分常数会造成重复，工具将逐项检查。","Integer 8190–65535. Some values below 9801 cause duplicates. Each entry is checked."):
    t("导入本工具修改过的文件，还原为对应的原厂 BIN。","Use a previously modified file to reconstruct the factory BIN.");
  let error="";
  if(mode==="restore")error="";
  else if(!idOK())error=t("请填写 0–99 的整数，ID 不能重复。","Use unique integer IDs from 0 to 99.");
  else if(!ok)error=t("请输入有效的 16 位正整数。","Enter a valid positive 16-bit integer.");
  else if(!analysis.valid)error=t("100 个 ID 中存在同步字重复，请更换常数。","Duplicate sync words detected. Choose a different constant.");
  else if(k===A.FACTORY && mode!=="restore")error=t("50024 是原厂值，请更换常数或选择「还原原厂」。","50024 is the factory value. Choose Restore or a different constant.");
  $("error").textContent=error;
  $("all").disabled=!analysis;
  showAnalysis();
  const validFiles=files.length && files.every(f=>f.info);
  const noChange=validFiles && files.every(f=>f.info.k===k);
  $("generate").disabled=busy || !validFiles || !!error || noChange;
  $("status").textContent=busy?t("正在核验文件，请稍候…","Checking files…"):!files.length?t("导入固件后即可导出","Load firmware to enable export"):
    !validFiles?t("请移除无法识别的文件","Remove unsupported files first"):error?t("请先修正输入","Check your input"):noChange?t("所有文件已经是该常数","All files already use this constant"):
    t("已识别 "+files.length+" 份固件 · 导出前再次核验","Verified "+files.length+" files · Rechecked before export");
}
function renderFiles(){
  $("clear").hidden=!files.length;
  $("drop").classList.toggle("small",!!files.length);
  $("files").innerHTML=files.map((f,i)=>{
    const info=f.info,p=info?.profile;
    const name=p?p.name.replaceAll("_","  "):f.name;
    const detail=p?t("当前 K = "+info.k+" · "+p.sites.length+" 处","K = "+info.k+" · "+p.sites.length+" site(s)")+
      (p.tail?" · MD5 ✓":"")+(p.preserve433?t(" · 433 MHz 保留"," · 433 MHz kept"):""):f.error;
    return '<div class="frow '+(p?"":"bad")+'">'+icon(p?"tick":"info")+'<div><strong>'+esc(name)+'</strong><small>'+esc(detail)+'</small>'+
    (info?'<details><summary>'+t("文件信息","File info")+'</summary>'+esc(f.name)+'<br>SHA-256 · '+info.hash+'<br>'+p.sites.map(([a,kind])=>hx(a)+" · "+kind.toUpperCase()).join(" / ")+'</details>':"")+
    '</div><button data-remove="'+i+'" aria-label="'+t("移除","Remove")+'" '+(busy?"disabled":"")+'>'+icon("close")+'</button></div>';
  }).join("");
}
async function importFiles(list){
  if(busy||!list.length)return;
  if(files.length+list.length>PROFILES.length){dialog(t("文件过多","Too many files"),t("每次最多导入 79 份。","Choose at most 79 files."));return;}
  busy=true;clearReceipt();render();renderFiles();
  $("clear").disabled=$("drop").disabled=true;
  try{
    for(const f of list){
      try{
        if(!/\.bin$/i.test(f.name)||!PROFILES.some(p=>p.size===f.size))throw Error(t("不支持此文件。请核对型号和版本，选择原厂 .bin。","Unsupported file. Check device/version and load an original BIN."));
        const bytes=new Uint8Array(await f.arrayBuffer());
        const info=await F.identify(bytes,PROFILES);
        if(files.some(x=>x.info?.profile.sha===info.profile.sha))throw Error(t("该机型及版本已在列表。","This profile is already loaded."));
        files.push({name:f.name,info,bytes});
      }catch(e){files.push({name:f.name,error:english&&/[一-鿿]/.test(e.message)?"Unrecognized file or failed integrity check. Use the supported original BIN.":e.message});}
    }
  }finally{
    busy=false;$("clear").disabled=$("drop").disabled=false;renderFiles();render();
  }
}
function dialog(title,html){
  $("subject").textContent=title;$("body").innerHTML=html;
  if(!$("modal").open)$("modal").showModal();
  $("modal").scrollTop=0;
}
function table(headers,rows){return '<table><thead><tr>'+headers.map(v=>'<th>'+v+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table>';}
function devices(){
  dialog(t("支持的原厂固件","Supported firmware"),'<p>'+t("79 份样本按完整文件指纹识别。仅通过离线验证，未进行真机测试。固件不随网页分发。","79 exact file profiles, offline checks only. No physical tests. Firmware is not included.")+'</p><input type="search" id="filter" placeholder="'+t("搜索型号或版本，如 X3、V1.25","Find model or version, e.g. X3, V1.25")+'"><div id="matches"></div>');
  function update(){
    const query=$("filter").value.toLowerCase().replace(/[-_ ]/g,"");
    const matches=PROFILES.filter(p=>p.name.toLowerCase().replace(/[-_ ]/g,"").includes(query));
    $("matches").innerHTML=matches.length?table([t("机型及基线","Model and baseline"),t("计算位置","Sites"),t("封装","Format")],matches.map(p=>
      '<tr><td>'+esc(p.name.replaceAll("_"," "))+(p.preserve433?'<small> · 433 MHz '+t("保留","kept")+'</small>':"")+'</td><td class="mono">'+p.sites.length+'</td><td class="mono">'+(p.tail?"BIN + MD5":"BIN")+'</td></tr>')):t("无匹配的版本","No matching profile");
  }
  $("filter").oninput=update;update();
}
function guide(){
  const list=[
    [t("1. 核对机型","1. Check the model"),t("只用支持列表中与你的设备及硬件修订相符的原厂 BIN。G3 能识别设备、恢复入口可用且留有原厂文件后再考虑刷写。FlashPilot 等第三方固件不在当前列表。","Use the exact listed factory BIN and hardware revision. Keep your original, verify G3 detection and recovery first. Third-party firmware including FlashPilot is not supported.")],
    [t("2. 配置整套设备","2. Configure the set"),t("导入引闪器与接收端文件，按重要程度添加常用无线 ID。可以用「换一个」挑选不同方案。把同一常数用于整套设备，再在机身上设为相同频道和 ID。网页里的 ID 只影响评估和推荐，不会改机内预设。","Load the trigger and receiver files. Prioritize IDs, then use Another to compare options. Use the same constant, channel and ID on both ends. Preferred IDs affect ranking only, not the saved device settings.")],
    [t("3. 看懂冲突检查","3. Read the comparison"),t("同步字取常数除以（ID + 1）的整数部分，原厂常数为 50024。按 30/32 位匹配模型，16 位同步字重复两次，字间距离为 0 或 1 时仍有可能通过。距离指二进制位不同的数量。实际接收还受前导码、噪声和数据包校验影响。","The sync word is floor(K / (ID + 1)), with factory K = 50024. With two copies of the 16-bit word and a 30/32 threshold, distances of 0 or 1 may pass. Distance counts differing bits. Noise, preamble and packet checks affect actual reception.")],
    [t("4. 检查再下载","4. Review and export"),t("推荐会尽量让常用 ID 与原厂及本套其他 ID 相差至少 2 位。无法保证完全隔离，也不会阻止相同配置的其他设备。导出只修改已核对的 2.4 GHz 计算位置和必要文件摘要。433 MHz 与初始化时的固定同步字保留。依赖 ID 0 的配对或特殊功能也可能受影响。","The ranking aims for at least 2 bits of separation for preferred IDs, with no guarantee of isolation. Only verified 2.4 GHz calculations and necessary file digests change. 433 MHz and fixed radio startup values are preserved. Pairing or special modes using ID 0 may be affected.")],
    [t("5. 小范围验证和还原","5. Test and restore"),t("先用一对自己的设备、低功率和单次 TEST 验证，确认重启、切换 ID、接收和恢复正常后再考虑其他设备。多文件下载为 ZIP，解压后按设备说明选择对应 BIN。需要恢复时优先使用留存的原厂文件。本工具也能将已识别的修改版还原并核对原厂 SHA-256。","Use one authorized pair with low-power TEST. Check restart, switching IDs, reception and recovery before other devices. Extract ZIPs before loading the correct BIN per device instructions. Prefer your saved original for recovery. Restore also verifies the original SHA-256.")]];
  dialog(t("使用说明","Guide"),list.map(([h,p])=>'<h3>'+h+'</h3><p>'+p+'</p>').join(""));
}
function allIDs(){
  const report=analysis;
  if(!report)return;
  dialog(t("全部 100 个无线 ID","All 100 wireless IDs"),'<p>K = <code class="mono">'+report.k+'</code> · '+t("每行用左侧 ID 的目标同步字，分别对比原厂 100 个 ID 和本方案另外 99 个 ID。右侧两列列出最小位差及所有并列最近的 ID。","Each row compares the target word with 100 factory IDs and the other 99 IDs in this preset. Both columns show the smallest bit difference and all ties.")+'</p>'+
    '<p class="sm">'+t("对比原厂，"+report.exact+" 个 ID 的最小位差为 0，"+report.close+" 个 ID 的最小位差为 1。每个 ID 只计一次。",
      "Against factory words, "+report.exact+" IDs match exactly and "+report.close+" are 1 bit away at closest. Each ID counts once.")+'<br>'+
    t("本方案内，"+report.repeats+" 对 ID 完全相同，"+report.internal+" 对 ID 相差 1 位。两个 ID 各占一行，统计只算一对。",
      "Within this preset, "+report.repeats+" pairs match exactly and "+report.internal+" pairs differ by 1 bit. Each pair counts once across both rows.")+'</p>'+
    '<p class="sm">'+t("浅灰底为常用 ID。红色表示相差 0–1 位，按模型可能串闪。","Shaded rows mark preferred IDs. Red marks a possible cross-trigger in the model (0–1 bit).")+'</p>'+
    '<label class="confirm" style="margin-bottom:12px"><input type="checkbox" id="riskOnly"><span>'+t("只看至少一项相差 0–1 位的 ID","Only IDs within 1 bit in either comparison")+'</span></label><div id="rows"></div>');
  function cell(n){return '<td class="'+(n.min<=1?"warn":"")+'">'+n.min+t(" 位 ",n.min===1?" bit ":" bits ")+'<small>· ID '+n.match.map(i=>String(i).padStart(2,"0")).join(", ")+'</small></td>';}
  function show(){
    const nums=numbers();
    $("rows").innerHTML=table(["ID",t("同步字","Word"),t("原厂最近","Factory"),t("本方案最近","Same preset")],report.rows.filter(r=>!$("riskOnly").checked||r.min<=1).map(r=>
      '<tr class="'+(nums.includes(r.id)?"flash":"")+'"><td class="mono">'+String(r.id).padStart(2,"0")+'</td><td class="mono">'+hx(r.x)+'</td>'+cell(r.external)+cell(r.local)+'</tr>'));
  }
  $("riskOnly").onchange=show;show();
}
function save(data,name){
  const link=document.createElement("a"),url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:"application/octet-stream"}));
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),45000);
}
function savePreset(){
  save(JSON.stringify({syncpilot:1,k:analysis.k,ids:numbers()},null,2),"SyncPilot_"+analysis.k+".json");
}
function presets(){
  dialog(t("方案管理","Presets"),'<p>'+t("只保存常数和常用 ID 的优先顺序。下次给同一套设备加灯，请先导入原方案。导入方案后会切到手动模式，文件留在本机。","Save only K and ordered IDs. Reuse the preset when adding lights. Import switches to Manual. Firmware stays local.")+'</p><button class="link" id="savePreset" '+(!analysis?.valid||analysis.k===A.FACTORY?"disabled":"")+'>'+t("导出方案","Export JSON")+'</button><button class="link" id="openPreset">'+t("导入方案","Import JSON")+'</button>');
  $("savePreset").onclick=savePreset;
  $("openPreset").onclick=()=>$("loadConfig").click();
}
$("loadConfig").onchange=async e=>{
  const f=e.target.files[0];e.target.value="";
  if(!f)return;
  try{
    if(f.size>4096)throw Error();
    const cfg=JSON.parse(await f.text());
    A.validateIDs(cfg.ids);
    if(cfg.syncpilot!==1||!A.valid(cfg.k)||cfg.k===A.FACTORY)throw Error();
    selected=0;ids=cfg.ids.map(String);refreshIDs();$("k").value=cfg.k;showMode("manual");$("modal").close();
  }catch{dialog(t("无法导入","Import failed"),t("请选择有效的 SyncPilot 方案文件。","Choose a valid SyncPilot JSON preset."));}
};
function review(){
  if($("generate").disabled)return;
  const list=files.slice(), restore=mode==="restore", k=restore?A.FACTORY:analysis.k;
  const risky=restore?[]:numbers().filter(i=>analysis.rows[i].min<=1);
  const shapes=restore?[]:numbers().filter(i=>analysis.rows[i].shape.caution);
  const note=restore?t("将还原原厂内容。请优先使用自行保存的原厂固件。","This restores original bytes. Prefer your own backup."):
    t("引闪器与接收灯需使用同一常数、频道和 ID。未进行真机测试，不能保证消除误触发。","Match K, channel and ID on every device. No physical validation or guarantee of isolation.");
  dialog(t("导出前核对","Before export"),'<p class="note">'+note+'</p>'+
    (!restore&&risky.length?'<p class="warn">'+t("以下常用 ID 仍存在 0–1 位匹配风险 ","Close matches (0–1 bit): ")+risky.map(idstr).join(", ")+'</p>':"")+
    (!restore&&analysis.exact?'<p class="warn">'+t("注意，全部 ID 中有 "+analysis.exact+" 个与原厂完全相同。建议改用智能推荐。",analysis.exact+" ID(s) exactly match factory words. Consider Recommend.")+'</p>':"")+
    (shapes.length?'<p class="warn">'+t("以下同步字有过长连续位、重复字节或接近前导码，建议换常数。","Long runs, repeated bytes or preamble-like words. Consider another K. ")+shapes.map(idstr).join(", ")+'</p>':"")+
    table([t("识别到的固件","Verified profile"),t("当前","From"),t("目标","To")],list.map(f=>'<tr><td>'+esc(f.info.profile.name)+'</td><td class="mono">'+f.info.k+'</td><td class="mono">'+k+'</td></tr>'))+
    '<p style="margin-top:14px">'+t("请按机身和硬件版本核对上表。先保留原厂恢复文件，从一对设备低功率试闪开始。","Check the device and hardware revision against this list. Keep original files and start with one pair at low power.")+'</p>'+
    '<label class="confirm"><input type="checkbox" id="confirm"><span>'+t("我已核对型号与原厂版本，并了解刷写风险。","I checked model and version and understand the risks.")+'</span></label>'+
    '<button class="primary" disabled id="download">'+icon("download")+t("生成并下载 ","Generate and download ")+(list.length===1?"BIN":"ZIP")+'</button><p class="error" id="exportError"></p>');
  $("confirm").onchange=()=>$("download").disabled=!$("confirm").checked;
  $("download").onclick=async()=>{
    if(busy||!$("confirm").checked)return;
    busy=true;$("confirm").disabled=$("download").disabled=$("close").disabled=true;
    $("download").textContent=t("正在回读校验…","Verifying…");
    try{
      const results=[];
      for(const f of list)results.push(await F.convert(f.bytes,PROFILES,k));
      if(list.length===1)save(results[0].out,results[0].name);
      else save(F.zip(results),"SyncPilot_"+k+".zip");
      $("receipt").innerHTML='<details open><summary>'+t("已校验输出 · SHA-256","Verified output · SHA-256")+'</summary>'+results.map(r=>'<p>'+esc(r.name)+' · '+r.changes+' B<code>'+r.hash+'</code></p>').join("")+'</details>';
      if(!restore){
        const keep=document.createElement("button");
        keep.className="link";keep.id="keep";
        keep.textContent=t("保存本次方案","Save this preset")+" · K = "+k;
        keep.onclick=savePreset;
        $("receipt").prepend(keep);
      }
      $("modal").close();
    }catch(e){$("exportError").textContent=t("校验失败，已停止输出。","Verification failed. No export.")+" "+e.message;$("download").textContent=t("导出已停止","Export stopped");}
    finally{busy=false;$("close").disabled=false;render();}
  };
}
$("devices").onclick=devices;$("guide").onclick=guide;$("all").onclick=allIDs;$("config").onclick=presets;
$("license").onclick=()=>{
  dialog("SyncPilot · GPL-3.0-only",'<p>Copyright © 2026 Ha.</p><p>'+
    t("本工具按 GNU GPL 第 3 版（仅此版本）发布，不提供担保。原厂固件不在本许可范围内。",
      "This tool is distributed under GNU GPL version 3 only, without warranty. The license excludes manufacturer firmware.")+
    '</p><p>'+t("源码","Source")+' · <code>github.com/FlashPilot-Labs/Godox_SyncPilot</code></p>');
  $("body").append($("licenseText").content.cloneNode(true));
};
$("close").onclick=()=>$("modal").close();
$("modal").oncancel=e=>{if($("close").disabled)e.preventDefault();};
$("theme").onclick=()=>{dark=!dark;try{localStorage.setItem("syncpilot-theme",dark?"dark":"light");}catch{}applyTheme();};
$("lang").onclick=()=>{english=!english;translate();refreshIDs();renderFiles();render();};
$("generate").onclick=review;
$("add").onclick=()=>{if(ids.length<100){ids.push("");refreshIDs();selected=ids.length-1;regenerate();$("id"+selected).focus();}};
$("ids").oninput=e=>{if(e.target.matches("input")){selected=+e.target.dataset.id;ids[selected]=e.target.value;regenerate();}};
$("ids").onclick=e=>{
  const b=e.target.closest("button");if(!b)return;
  const i=+b.dataset.idx,d=+b.dataset.move;
  if(!d)ids.splice(i,1);else [ids[i],ids[i+d]]=[ids[i+d],ids[i]];
  selected=Math.min(i+d,ids.length-1);refreshIDs();regenerate();
};
$("modes").onclick=e=>{const b=e.target.closest("button");if(b && mode!==b.dataset.mode)showMode(b.dataset.mode);};
$("preview").onclick=e=>{const b=e.target.closest("[data-tab]");if(b){selected=+b.dataset.tab;showAnalysis();}};
$("another").onclick=()=>{
  if(!ranked.length)return;
  const nums=numbers(), current=analysis;
  for(let n=1;n<=ranked.length;n++){
    choice=(choice+1)%ranked.length;
    const k=ranked[choice];
    if(A.word(k,nums[0])!==current.rows[nums[0]].x){
      choices.set(nums.join(","),k);
      $("k").value=k;clearReceipt();render();return;
    }
  }
};
$("k").oninput=()=>{clearReceipt();render();};
$("drop").onclick=()=>$("choose").click();
$("choose").onchange=e=>{const list=Array.from(e.target.files);e.target.value="";importFiles(list);};
for(const type of ["drop","dragover"])window.addEventListener(type,e=>e.preventDefault());
$("drop").ondragover=e=>{e.preventDefault();$("drop").classList.add("over");};
$("drop").ondragleave=()=>$("drop").classList.remove("over");
$("drop").ondrop=e=>{e.preventDefault();$("drop").classList.remove("over");importFiles(Array.from(e.dataTransfer.files));};
$("files").onclick=e=>{const b=e.target.closest("[data-remove]");if(b&&!busy){files.splice(+b.dataset.remove,1);clearReceipt();renderFiles();render();}};
$("clear").onclick=()=>{files=[];clearReceipt();renderFiles();render();};
translate();refreshIDs();regenerate();
})();
