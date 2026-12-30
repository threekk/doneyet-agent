"use strict";
const fs=require("node:fs");
const files={"/*__CSS__*/":"style.css","/*__CORE__*/":"core.js","/*__CODEX__*/":"codex-import.js","/*__RESPONSES__*/":"responses-import.js","/*__APP__*/":"app.js"};
let html=fs.readFileSync("page.html","utf8");
for(const [marker,filename] of Object.entries(files)) html=html.replace(marker,()=>fs.readFileSync(filename,"utf8"));
fs.writeFileSync("index.html",html);
