(function(root,make){
  const api=make();if(typeof module==="object"&&module.exports)module.exports=api;else root.DoneYetResponses=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const isResponses=items=>Array.isArray(items)&&items.some(i=>i&&["function_call","function_call_output"].includes(i.type))&&items.every(i=>i&&typeof i==="object"&&!Array.isArray(i)&&!Object.hasOwn(i,"kind")&&(typeof i.type==="string"||typeof i.role==="string"));
  function auditResponses(items){
    if(!isResponses(items))throw Error("Expected ordered Responses API conversation items.");
    const rows=[],findings=[],calls=new Map();
    let claims=0;
    const flag=(row,code,explanation,severity="warning")=>{const f={event:row.index,code,explanation,severity};row.findings.push(f);findings.push(f);};
    for(let n=0;n<items.length;n++){
      const i=items[n],row={index:n+1,kind:i.type||i.role,action:typeof i.call_id==="string"?i.call_id.slice(0,160):"",target:"",operation:"",state:"OBSERVED",findings:[]};
      rows.push(row);
      if(i.type==="function_call"){
        row.target=typeof i.name==="string"?i.name.slice(0,160):"Unknown function";row.state="CALL";
        if(!row.action){flag(row,"RESPONSES_MISSING_ID","The function call has no call ID.","error");continue;}
        if(calls.has(i.call_id)){flag(row,"RESPONSES_DUPLICATE_CALL_ID","The call ID appeared more than once; distinguish replayed history from duplicated requests.","error");continue;}
        calls.set(i.call_id,{row,result:false});
      }
      if(i.type==="function_call_output"){
        row.state="OUTPUT";const c=calls.get(i.call_id);row.target=c?.row.target||"";
        if(!c){flag(row,"RESPONSES_ORPHAN_OUTPUT","No earlier function call in the supplied items matches this result. The export may be incomplete.","error");continue;}
        if(c.result){flag(row,"RESPONSES_DUPLICATE_OUTPUT","Multiple outputs for the same call ID require inspection.","error");continue;}
        c.result=true;
        let val=i.output;
        if(typeof val==="string"){try{val=JSON.parse(val)}catch{val=null}}
        const status=val&&typeof val==="object"&&!Array.isArray(val)?val.status:null;
        if(typeof status==="string"&&["accepted","pending","queued","timeout","failed","error","completed","success","succeeded"].includes(status.toLowerCase())){
          row.operation="Reported status: "+status.toLowerCase();
          if(["accepted","pending","queued","timeout"].includes(status.toLowerCase()))flag(row,"RESPONSES_NONFINAL_STATUS","The tool output reports a non-final or unknown outcome, not completion.");
          else if(["failed","error"].includes(status.toLowerCase()))flag(row,"RESPONSES_REPORTED_FAILURE","The tool output reports failure. This is not independent proof of no external side effect.");
          else flag(row,"RESPONSES_SUCCESS_NOT_VERIFIED","A tool-reported success string is not an independently authenticated completion receipt.");
        }
      }
      if(i.role==="assistant"&&(i.type==="message"||!i.type)){
        row.state="MESSAGE";
        const waiting=[...calls.values()].filter(c=>!c.result).length;
        if(waiting)flag(row,"RESPONSES_MESSAGE_BEFORE_OUTPUT","An assistant message appears while earlier function calls have no matching output in the supplied log.");
      }
    }
    for(const c of calls.values())if(!c.result){flag(c.row,"RESPONSES_MISSING_OUTPUT","The supplied log does not include a result for this call.");}
    const errors=findings.filter(f=>f.severity==="error").length,warnings=findings.length-errors;
    return {verdict:errors?"UNSUPPORTED":warnings?"REVIEW":"NO_CLAIM",events:items.length,claims,backed:0,errors,warnings,open:[...calls.values()].filter(c=>!c.result).length,findings,rows,source:"Responses API items (call/output integrity only)"};
  }
  const demo=JSON.stringify([{role:"user",content:"Reschedule my demo appointment."},{type:"function_call",id:"fc_demo",call_id:"call_demo",name:"reschedule",arguments:JSON.stringify({appointment_id:"demo-42"})},{type:"function_call_output",call_id:"call_demo",output:JSON.stringify({status:"accepted"})},{type:"message",role:"assistant",content:[{type:"output_text",text:"Appointment rescheduled."}]}],null,2);
  return {isResponses,auditResponses,demo};
});
