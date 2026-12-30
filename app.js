(function(){
"use strict";
const $=id=>document.getElementById(id), {parse,audit,summary,samples}=DoneYet;
let current=null;
const verdicts={UNSUPPORTED:["Not supported","✕","At least one claim or action contradicts the supplied evidence."],CONSISTENT:["Evidence is consistent","✓","Every supplied completion claim has an earlier matching receipt."],REVIEW:["Needs review","↻","Claims have evidence, but warnings or unresolved actions remain."],NO_CLAIM:["No completion claim","…","There is no completion claim to verify yet."]};
function node(tag,cls,label){const n=document.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n;}
function announce(message,err=false){$("status").textContent=message;$("status").classList.toggle("error",err);}
function run(){
  current=null;$("report").hidden=true;
  try{const events=parse($("trace").value);current=DoneYetCodex.isCodex(events)?DoneYetCodex.auditCodex(events):DoneYetResponses.isResponses(events)?DoneYetResponses.auditResponses(events):audit(events); $("import-format").textContent=current.source||"Normalized trace";}
  catch(e){announce(e.message,true);return;}
  const r=current,v=verdicts[r.verdict];
  $("report").hidden=false;$("verdict").dataset.v=r.verdict;$("verdict-text").textContent=v[0];$("verdict-icon").textContent=v[1];$("verdict-desc").textContent=r.source?.startsWith("Codex")?"Codex import: only explicit test-pass claims are checked against command exit records. No full-suite coverage or business outcome is verified.":r.source?"Responses import: call IDs, outputs and reported statuses only. No natural-language completion claims or external outcomes are verified.":v[2];
  $("claims").textContent=r.backed+"/"+r.claims;$("errors").textContent=r.errors;$("warnings").textContent=r.warnings;$("event-count").textContent=r.events+" events";$("open-count").textContent=r.open+" open actions";
  const tl=$("timeline");tl.replaceChildren();
  for(const e of r.rows){
    const row=node("div","event "+(e.findings.some(f=>f.severity==="error")?"bad":e.state==="BACKED"||e.state==="VERIFIED"?"good":""));
    row.append(node("span","number",String(e.index).padStart(2,"0")));
    const detail=node("div","key",e.kind+" · "+(e.action||"unknown"));
    detail.append(node("span","meta",[e.target,e.operation].filter(Boolean).join(" / ")));row.append(detail,node("span","state",e.state));tl.append(row);
  }
  const findings=$("findings");findings.replaceChildren();
  for(const f of r.findings){
    const item=node("div","finding "+(f.severity==="warning"?"warning":""));
    item.append(node("b",null,"#"+f.event+" · "+f.code),node("span",null,f.explanation));findings.append(item);
  }
  if(!r.findings.length)findings.append(node("p","helper","No consistency errors were detected in the supported checks."));
  announce("Checked "+r.events+" events on this device.");
}
async function loadFile(f){ if(!f)return; if(f.size>500000){announce("File too large. Use a smaller log export.",true);return;} try{$("trace").value=await f.text();$("trace").dispatchEvent(new Event("input"));run();}catch{announce("Could not read selected file.",true);} }
$("logfile").addEventListener("change",e=>{loadFile(e.target.files[0]);e.target.value="";});
$("trace").addEventListener("dragover",e=>{if(Array.from(e.dataTransfer.types).includes("Files"))e.preventDefault();});
$("trace").addEventListener("drop",e=>{if(e.dataTransfer.files.length){e.preventDefault();loadFile(e.dataTransfer.files[0]);}});
function selectSample(key){$("trace").value=key==="codex"?DoneYetCodex.demo:key==="responses"?DoneYetResponses.demo:JSON.stringify(samples[key],null,2);document.querySelectorAll(".sample").forEach(b=>{b.classList.toggle("active",b.dataset.sample===key);b.setAttribute("aria-pressed",String(b.dataset.sample===key));});run();}
document.querySelectorAll(".sample").forEach(b=>b.addEventListener("click",()=>selectSample(b.dataset.sample)));
$("check").addEventListener("click",run);
$("trace").addEventListener("input",()=>{current=null;$("report").hidden=true;$("import-format").textContent="Paste or drop JSON / JSONL here";document.querySelectorAll(".sample").forEach(b=>{b.classList.remove("active");b.setAttribute("aria-pressed","false");});announce("Input changed. Check evidence to update the verdict.");});
$("clear").addEventListener("click",()=>{$("trace").value="";$("trace").dispatchEvent(new Event("input"));announce("Paste a trace, or choose a sample.");$("trace").focus();});
$("trace").addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();run();}});
$("copy").addEventListener("click",async()=>{if(!current)return;const text=summary(current);
  try{await navigator.clipboard.writeText(text);announce("Copied redacted summary.");}
  catch{const a=document.createElement("textarea");a.value=text;document.body.append(a);a.select();let ok=false;try{ok=document.execCommand("copy");}catch{}a.remove();announce(ok?"Copied redacted summary.":"Clipboard unavailable. Download the verdict card instead.",!ok);}
});
$("share").addEventListener("click",()=>{if(!current)return;
  const svg=DoneYet.cardSvg(current);
  const url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));const a=document.createElement("a");a.href=url;a.download="doneyet-verdict.svg";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);announce("Downloaded a redacted verdict card.");
});
selectSample("accepted");
})();
