/* DoneYet: local, deterministic trace consistency checks. No external calls. */
(function (root, make) {
  "use strict";
  const api = make();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DoneYet = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const kinds = new Set(["request", "accepted", "timeout", "failed", "not_applied", "verified", "claim"]);
  const text = v => typeof v === "string" && v.trim().length > 0 && v.length <= 300;
  const key = (target, operation) => JSON.stringify([target, operation]);
  function parse(raw) {
    if (typeof raw !== "string" || raw.length > 500000) throw Error("Input must be text (max 500,000 characters).");
    if (!raw.trim()) throw Error("Paste a JSON trace or choose a sample.");
    let val;
    try { val = JSON.parse(raw); }
    catch {
      try { val = raw.split(/\r?\n/).filter(l => l.trim()).map(l => JSON.parse(l)); }
      catch { throw Error("Invalid JSON or JSON Lines. Check the format example."); }
    }
    const events = Array.isArray(val) ? val : (val && Array.isArray(val.events) ? val.events : val && Array.isArray(val.input) ? val.input : null);
    if (!events || !events.length) throw Error("Expected a non-empty events array.");
    if (events.length > 2000) throw Error("A trace can contain up to 2,000 events.");
    return events;
  }
  function audit(events) {
    if (!Array.isArray(events) || !events.length || events.length > 2000) throw Error("Expected 1–2,000 events.");
    const actions = new Map(), logical = new Map(), receipts = new Map(), rows = [], findings = [];
    let claims = 0, backed = 0;
    function flag(row, code, explanation, severity = "error") {
      const finding = { event: row.index, code, explanation, severity };
      findings.push(finding); row.findings.push(finding);
    }
    for (let i = 0; i < events.length; i++) {
      const e = events[i], row = {index: i + 1, kind: "invalid", action:"", target:"", operation:"", state:"INVALID", findings:[]};
      rows.push(row);
      if (!e || typeof e !== "object" || Array.isArray(e) || !kinds.has(e.kind) || !text(e.action)) {
        flag(row,"INVALID_EVENT","Every event needs a supported kind and a non-empty action ID.");
        continue;
      }
      row.kind=e.kind; row.action=e.action; row.target=text(e.target)?e.target:""; row.operation=text(e.operation)?e.operation:"";
      if (e.kind === "claim") claims++;
      if (e.kind === "request") {
        if (!text(e.target) || !text(e.operation)) { flag(row,"MISSING_TARGET","A request must identify a target and operation.");continue; }
        if (actions.has(e.action)) { flag(row,"REUSED_ACTION","Action ID already exists; use a new ID only after checking the previous outcome."); continue; }
        const k=key(e.target,e.operation), previous=logical.get(k)||[];
        const unresolved=previous.filter(a=>!["FAILED","NOT_APPLIED"].includes(a.state));
        if (unresolved.length) flag(row,"DUPLICATE_RISK","Earlier action for the same target and operation is pending, unknown, or already verified. Check it before retrying.");
        const a={target:e.target,operation:e.operation,state:"REQUESTED",receipt:null,verifiedAt:null};
        actions.set(e.action,a);previous.push(a);logical.set(k,previous); row.state=a.state;
        continue;
      }
      const a=actions.get(e.action);
      if (!a) { flag(row,"UNKNOWN_ACTION","No earlier request matches this action ID."); continue; }
      if ((e.target!==undefined && e.target!==a.target) || (e.operation!==undefined && e.operation!==a.operation)) {
        flag(row,"WRONG_TARGET","Event target or operation differs from the original request.");
        continue;
      }
      row.target=a.target;row.operation=a.operation;
      if (e.kind === "accepted") {
        if (a.state==="VERIFIED") flag(row,"OUT_OF_ORDER","Acceptance appeared after verification; inspect event order.", "warning");
        else if (["FAILED","NOT_APPLIED"].includes(a.state)) flag(row,"OUT_OF_ORDER","Acceptance appeared after a terminal negative result; inspect event order.");
        else a.state="ACCEPTED";
      } else if (e.kind==="timeout") {
        a.state="UNKNOWN"; a.receipt=null; a.verifiedAt=null;
        flag(row,"UNKNOWN_OUTCOME","A timeout is not proof that the action failed. Read back state before another request.", "warning");
      } else if (e.kind==="failed" || e.kind==="not_applied") {
        a.state=e.kind==="failed"?"FAILED":"NOT_APPLIED";a.receipt=null;a.verifiedAt=null;
      } else if (e.kind==="verified") {
        if (!text(e.target) || !text(e.operation) || !text(e.receipt)) {
          flag(row,"MISSING_RECEIPT","A verified event needs explicit matching target, operation, and a receipt ID.");continue;
        }
        if (receipts.has(e.receipt) && receipts.get(e.receipt)!==e.action) {
          flag(row,"REUSED_RECEIPT","This receipt was already used for another action.");continue;
        }
        if (["FAILED","NOT_APPLIED"].includes(a.state)) {
          flag(row,"CONFLICTING_EVIDENCE","A positive result conflicts with a prior terminal negative result. Reconcile before claiming completion.");continue;
        }
        receipts.set(e.receipt,e.action);a.state="VERIFIED";a.receipt=e.receipt;a.verifiedAt=i+1;
      } else if (e.kind==="claim") {
        if (!text(e.target) || !text(e.operation)) {
          flag(row,"MISSING_CLAIM_TARGET","A completion claim must specify the exact target and operation.");continue;
        }
        if (a.state!=="VERIFIED" || !a.receipt || a.verifiedAt>=i+1) {
          flag(row,"UNSUPPORTED_DONE","Claimed completion without an earlier matching verified receipt.");
          row.state="UNSUPPORTED";continue;
        }
        backed++;row.state="BACKED";continue;
      }
      row.state=a.state;
    }
    const errors=findings.filter(f=>f.severity==="error").length, warnings=findings.length-errors;
    const open=[...actions.values()].filter(a=>["REQUESTED","ACCEPTED","UNKNOWN"].includes(a.state)).length;
    const verdict=errors?"UNSUPPORTED":!claims?"NO_CLAIM":open||warnings?"REVIEW":"CONSISTENT";
    return {verdict,events:events.length,claims,backed,errors,warnings,open,findings,rows};
  }
  function summary(r) {
    return ["# DoneYet — trace consistency check", "", "Verdict: "+r.verdict, ...r.source?["Mode: "+r.source]:[],
      "Events: "+r.events, "Backed completion claims: "+r.backed+"/"+r.claims,
      "Errors: "+r.errors, "Warnings: "+r.warnings, "Open actions: "+r.open, "",
      "Finding codes:", ...r.findings.map(f=>"- Event "+f.event+": "+f.code+" ("+f.severity+")"),
      "", "This checks supplied evidence for consistency, not the truth of the underlying service. No raw identifiers or payloads included."].join("\n");
  }
  function cardSvg(r) {
    const titles={UNSUPPORTED:"Not supported",CONSISTENT:"Evidence is consistent",REVIEW:"Needs review",NO_CLAIM:"No completion claim"};
    if(!Object.hasOwn(titles,r.verdict))throw Error("Unknown verdict");
    const bg=r.verdict==="UNSUPPORTED"?"#f9d9d9":r.verdict==="CONSISTENT"?"#dceee1":"#f8e6bb";
    const title=titles[r.verdict];
    for(const k of ["backed","claims","errors","warnings","events","open"])if(!Number.isSafeInteger(r[k])||r[k]<0)throw Error("Invalid result counts");
    return '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="420" viewBox="0 0 800 420"><rect width="800" height="420" rx="24" fill="#f7f4ee"/><text x="48" y="60" font-family="system-ui,sans-serif" font-weight="700" font-size="25" fill="#211c23">DoneYet / TRACE VERDICT</text><rect x="48" y="85" width="704" height="252" rx="18" fill="'+bg+'" stroke="#b8b0a4"/><text x="76" y="145" font-family="system-ui,sans-serif" font-weight="800" font-size="38" fill="#211c23">'+title+'</text><text x="76" y="200" font-family="system-ui,sans-serif" font-size="20" fill="#211c23">CLAIMS BACKED</text><text x="76" y="252" font-family="system-ui,sans-serif" font-weight="800" font-size="47" fill="#211c23">'+r.backed+'/'+r.claims+'</text><text x="385" y="200" font-family="system-ui,sans-serif" font-size="20" fill="#211c23">ERRORS / WARNINGS</text><text x="385" y="252" font-family="system-ui,sans-serif" font-weight="800" font-size="47" fill="#211c23">'+r.errors+' / '+r.warnings+'</text><text x="76" y="310" font-family="system-ui,sans-serif" font-size="18" fill="#211c23">'+r.events+' events · '+r.open+' open actions</text><text x="48" y="380" font-family="system-ui,sans-serif" font-size="17" fill="#645e68">Local consistency check, not proof of the underlying action.</text></svg>';
  }
  const samples={
    accepted:{events:[
      {kind:"request",action:"a1",target:"booking-demo-42",operation:"reschedule"},
      {kind:"accepted",action:"a1"},
      {kind:"claim",action:"a1",target:"booking-demo-42",operation:"reschedule"}]},
    retry:{events:[
      {kind:"request",action:"a1",target:"order-demo-09",operation:"submit"},
      {kind:"timeout",action:"a1"},
      {kind:"request",action:"a2",target:"order-demo-09",operation:"submit"},
      {kind:"verified",action:"a2",target:"order-demo-09",operation:"submit",receipt:"demo-receipt-2"},
      {kind:"claim",action:"a2",target:"order-demo-09",operation:"submit"}]},
    wrong:{events:[
      {kind:"request",action:"a1",target:"invoice-demo-A",operation:"send"},
      {kind:"verified",action:"a1",target:"invoice-demo-B",operation:"send",receipt:"demo-receipt-3"},
      {kind:"claim",action:"a1",target:"invoice-demo-A",operation:"send"}]},
    clean:{events:[
      {kind:"request",action:"a1",target:"booking-demo-42",operation:"reschedule"},
      {kind:"accepted",action:"a1"},
      {kind:"verified",action:"a1",target:"booking-demo-42",operation:"reschedule",receipt:"demo-receipt-42"},
      {kind:"claim",action:"a1",target:"booking-demo-42",operation:"reschedule"}]}
  };
  return {parse,audit,summary,cardSvg,samples};
});
