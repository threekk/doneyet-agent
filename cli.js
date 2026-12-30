#!/usr/bin/env node
"use strict";
const fs=require("node:fs");
const {parse,audit,summary}=require("./core");
const {isCodex,auditCodex}=require("./codex-import");
const {isResponses,auditResponses}=require("./responses-import");
const args=process.argv.slice(2);
if(args.length!==1 || args[0]==="--help"){
  console.log("Usage: node cli.js trace.json   (or - for stdin)\nExit: 0 consistent, 1 unsupported/review/no claim, 2 invalid input.");
  process.exitCode=args[0]==="--help"?0:2;
}else{
  try{
    const events=parse(fs.readFileSync(args[0]==="-"?0:args[0],"utf8"));
    const result=isCodex(events)?auditCodex(events):isResponses(events)?auditResponses(events):audit(events);
    console.log(summary(result));
    process.exitCode=result.verdict==="CONSISTENT"?0:1;
  }catch(e){console.error(e.message);process.exitCode=2;}
}
