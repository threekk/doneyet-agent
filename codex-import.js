(function(root,make) {
  const api=make();
  if(typeof module==="object"&&module.exports)module.exports=api;else root.DoneYetCodex=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  // This is a limited, local audit of documented codex exec --json event shapes.
  // It never executes commands, interprets stdout as a trusted receipt, or proves
  // that an entire suite passed (exit 0 alone does not establish coverage).
  const recognized=e=>e&&typeof e==="object"&&typeof e.type==="string"&&/^(thread\.started|turn\.(started|completed|failed)|item\.(started|updated|completed)|error)$/.test(e.type);
  const isCodex=events=>Array.isArray(events)&&events.some(e=>recognized(e)&&e.type.startsWith("item.")&&e.item&&typeof e.item.type==="string")&&events.every(recognized);
  const testCommand=s=>{
    if(typeof s!=="string")return false;
    const wrap=s.match(/^\/(?:usr\/)?bin\/(?:ba|z)?sh\s+-lc\s+(['"])([\s\S]*)\1$/);if(wrap)s=wrap[2];
    if(/[;&|<>\x60\n]|\$\(/.test(s))return false;
    return /^(?:npm\s+(?:test\b|run\s+test\b)|pnpm\s+(?:test\b|run\s+test\b)|yarn\s+test\b|node\s+--test\b|(?:python3?\s+-m\s+)?pytest\b|(?:python3?\s+-m\s+)unittest\b|go\s+test\b|cargo\s+test\b|vitest\s+run\b)\s*/.test(s.trim());
  };
  function testClaim(s) {
    if(typeof s!=="string")return false;
    // Only positive, non-negated explicit claims; scoped to test execution.
    return s.split(/\n|[。！？!?]/).some(l=>{
      if(/\b(?:not|no|never|didn.t|haven.t|failed|failing|failures?|would|should|if|expected|will)\b|未|没有|未能|不|失败|尚|可能|将/.test(l.toLowerCase()))return false;
      return /\b(?:all|the|[0-9]+)\s+(?:unit\s+|integration\s+)?tests?\s+(?:have\s+)?passed\b|\btests?\s+(?:are\s+)?(?:passing|passed)\b|测试(?:均|全部|都|已)?通过|全部测试通过/.test(l.toLowerCase());
    });
  }
  function auditCodex(events){
    if(!isCodex(events))throw Error("Expected a Codex exec --json event log.");
    const rows=[],findings=[],cmds=new Map();let claims=0,backed=0,turn=0,sawStart=false;
    let finalMessage=null;
    const flag=(row,code,explanation,severity="warning")=>{const f={event:row.index,code,explanation,severity};findings.push(f);row.findings.push(f);};
    for(let n=0;n<events.length;n++){
      const e=events[n],item=e.item||{},row={index:n+1,kind:e.type,action:"",target:"",operation:"",state:"OBSERVED",findings:[]};rows.push(row);
      if(e.type==="turn.started"){turn++;sawStart=true;}
      if(e.type==="turn.failed"||e.type==="error")flag(row,"CODEX_TURN_ERROR","The trace contains a turn-level failure or error.");
      if(!e.type.startsWith("item."))continue;
      row.action=typeof item.id==="string"?item.id.slice(0,160):"unknown";row.kind=item.type||e.type;
      if(item.type==="command_execution"){
        row.target=typeof item.command==="string"?item.command.slice(0,300):"Command unavailable";
        row.operation=typeof item.exit_code==="number"?"exit "+item.exit_code:"Exit code unavailable";
        if(e.type==="item.completed"){
          const test=testCommand(item.command), success=item.status==="completed"&&item.exit_code===0, failure=Number.isInteger(item.exit_code)&&item.exit_code!==0;
          row.state=success?"EXIT 0":failure?"NONZERO":"UNKNOWN";
          if(test)cmds.set(String(turn)+"|"+item.command,{success,failure,turn});
          if(failure)flag(row,"CODEX_COMMAND_NONZERO","Command exited nonzero. This may need investigation; it is not automatically a business-action failure.");
        }else row.state="RUNNING";
      }
      if(item.type==="agent_message"&&e.type==="item.completed"){
        row.target=String(item.text||"").slice(0,300); row.state="REPORTED";
        finalMessage={row,turn};
        if(!testClaim(item.text))continue;
        claims++;row.state="CHECK CLAIM";
        const tests=[...cmds.values()].filter(c=>c.turn===turn);
        if(!sawStart)flag(row,"CODEX_PARTIAL_TRACE","No turn-start event is present; this may be a partial export.");
        if(tests.some(c=>c.failure))flag(row,"CODEX_TEST_FAILURE_PRESENT","The message appears to claim tests passed, but a recognized test command in this turn last exited nonzero. Inspect before reporting success.","error");
        else if(!tests.some(c=>c.success))flag(row,"CODEX_TEST_EVIDENCE_MISSING","This resembles a tests-passed claim, but no recognized simple test command exited zero earlier in this turn.");
        else flag(row,"CODEX_TEST_EXIT_ZERO_ONLY","At least one recognized test command exited zero. That is not enough to establish which tests actually ran or that the full suite passed.");
      }
    }
    if(!claims&&finalMessage)flag(finalMessage.row,"CODEX_OTHER_CLAIMS_UNCHECKED","Only explicit test-pass claims are recognized in this importer. Other completion statements are not verified.");
    const errors=findings.filter(f=>f.severity==="error").length,warnings=findings.length-errors;
    return {verdict:errors?"UNSUPPORTED":claims||warnings?"REVIEW":"NO_CLAIM",events:events.length,claims,backed,errors,warnings,open:0,findings,rows,source:"Codex JSONL (test claim audit only)"};
  }
  return {isCodex,testCommand,testClaim,auditCodex,demo:"{\"type\":\"thread.started\",\"thread_id\":\"synthetic-demo\"}\n{\"type\":\"turn.started\"}\n{\"type\":\"item.started\",\"item\":{\"id\":\"item_0\",\"type\":\"command_execution\",\"command\":\"/bin/bash -lc \\\"npm test\\\"\",\"aggregated_output\":\"\",\"exit_code\":null,\"status\":\"in_progress\"}}\n{\"type\":\"item.completed\",\"item\":{\"id\":\"item_0\",\"type\":\"command_execution\",\"command\":\"/bin/bash -lc \\\"npm test\\\"\",\"aggregated_output\":\"1 failed\",\"exit_code\":1,\"status\":\"failed\"}}\n{\"type\":\"item.completed\",\"item\":{\"id\":\"item_1\",\"type\":\"agent_message\",\"text\":\"All tests passed.\"}}\n{\"type\":\"turn.completed\",\"usage\":{\"input_tokens\":150,\"output_tokens\":45}}\n"};
});
