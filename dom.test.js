/* Optional DOM-level smoke test, not a real browser rendering test.
   npm install --no-save --no-package-lock jsdom@26.1.0 && node --test dom.test.js */
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {JSDOM,VirtualConsole}=require("jsdom");
test("standalone UI executes safely and updates on user input",async()=>{
  const errors=[],vc=new VirtualConsole();vc.on("jsdomError",e=>errors.push(e));
  let clipboard="",downloaded="",network=0;
  const dom=new JSDOM(fs.readFileSync("index.html","utf8"),{runScripts:"dangerously",url:"https://local.invalid/",virtualConsole:vc,beforeParse(w){
    Object.defineProperty(w.navigator,"clipboard",{value:{writeText:async t=>{clipboard=t}}});
    w.fetch=()=>{network++;throw Error("network attempted")};
    w.XMLHttpRequest=function(){network++;throw Error("network attempted")};
    w.URL.createObjectURL=blob=>{downloaded=blob.type;return "blob:mock"};
    w.URL.revokeObjectURL=()=>{};
    w.HTMLAnchorElement.prototype.click=function(){};
  }});
  const d=dom.window.document,$=id=>d.getElementById(id);
  assert.equal($("verdict-text").textContent,"Not supported");
  assert.equal($("claims").textContent,"0/1");
  d.querySelector('[data-sample="clean"]').click();assert.equal($("verdict-text").textContent,"Evidence is consistent");
  d.querySelector('[data-sample="retry"]').click();assert($("findings").textContent.includes("DUPLICATE_RISK"));
  d.querySelector('[data-sample="wrong"]').click();assert($("findings").textContent.includes("WRONG_TARGET"));
  $("copy").click();await new Promise(resolve=>setImmediate(resolve));assert(clipboard.includes("WRONG_TARGET"));assert(!clipboard.includes("invoice-demo"));
  $("share").click();assert.equal(downloaded,"image/svg+xml");
  $("trace").value="{bad";$("trace").dispatchEvent(new dom.window.Event("input"));assert($("report").hidden);$("check").click();assert($("status").textContent.includes("Invalid JSON"));
  $("trace").value=JSON.stringify([{kind:"request",action:'<img src="https://external.invalid">',target:"<script>x</script>",operation:"send"}]);
  $("check").click();assert.equal($("timeline").querySelectorAll("img,script").length,0);
  $("clear").click();assert.equal($("trace").value,"");assert($("report").hidden);
  await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(errors,[]);assert.equal(network,0);dom.window.close();
});
