const test=require('node:test'),assert=require('node:assert/strict');
const {parse,summary}=require('./core'),{isResponses,auditResponses,demo}=require('./responses-import');
test('native item list flags accepted not complete',()=>{let r=auditResponses(parse(demo));assert.equal(r.verdict,'REVIEW');assert.equal(r.claims,0);assert.ok(r.findings.some(f=>f.code==='RESPONSES_NONFINAL_STATUS'));});
test('missing result and message before output',()=>{let a=parse(demo);a.splice(2,1);let r=auditResponses(a);assert.equal(r.open,1);assert.ok(r.findings.some(f=>f.code==='RESPONSES_MESSAGE_BEFORE_OUTPUT'));});
test('orphan result',()=>{let a=parse(demo);a[2].call_id='wrong';let r=auditResponses(a);assert.equal(r.verdict,'UNSUPPORTED');assert.ok(r.findings.some(f=>f.code==='RESPONSES_ORPHAN_OUTPUT'));});
test('duplicate output',()=>{let a=parse(demo);a.splice(3,0,{...a[2]});assert.ok(auditResponses(a).findings.some(f=>f.code==='RESPONSES_DUPLICATE_OUTPUT'));});
test('duplicate call id',()=>{let a=parse(demo);a.splice(2,0,{...a[1]});assert.ok(auditResponses(a).findings.some(f=>f.code==='RESPONSES_DUPLICATE_CALL_ID'));});
test('reported success never becomes verified receipt',()=>{let a=parse(demo);a[2].output='{"status":"success"}';let r=auditResponses(a);assert.equal(r.backed,0);assert.equal(r.verdict,'REVIEW');});
test('input wrapper and redacted summary',()=>{let a=parse(JSON.stringify({input:parse(demo)}));assert.ok(isResponses(a));assert.doesNotMatch(summary(auditResponses(a)),/call_demo|demo-42|Appointment rescheduled/);});
