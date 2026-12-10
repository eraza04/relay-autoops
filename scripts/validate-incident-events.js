const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const port=8147, base=`http://127.0.0.1:${port}`, secret='incident-contract-local-only';
const child=spawn(process.execPath,['app/server.js'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',SIMULATE_FAILURE_SECRET:secret},stdio:['ignore','pipe','pipe']});
let output=''; child.stdout.on('data',d=>output+=d); child.stderr.on('data',d=>output+=d);
async function request(path,body,authorized=true){return fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...(authorized?{'x-simulate-secret':secret}:{})},body:JSON.stringify(body)});}
async function waitReady(){for(let n=0;n<60;n++){if(child.exitCode!==null)throw Error(`server exited: ${output}`);try{if((await fetch(base+'/health')).ok)return;}catch{}await sleep(100);}throw Error(`server did not start: ${output}`);}
(async()=>{
 try{
  await waitReady();
  assert.equal((await request('/admin/incident-event',{eventType:'incident_opened',alertId:'bad'},false)).status,401);
  await request('/admin/simulate-failure',{mode:'app_errors'});
  assert.equal((await request('/payments',{amount:100})).status,500);
  const openedAt=Date.now();
  assert.equal((await request('/admin/incident-event',{eventType:'incident_opened',alertId:'azure-instance-1',failureStartTime:'1900-01-01T00:00:00Z',failedCount:999})).status,202);
  assert.equal((await request('/admin/incident-event',{eventType:'recovery_started',alertId:'azure-instance-1',actionTime:'1900-01-01T00:00:00Z'})).status,202);
  await request('/admin/simulate-failure',{mode:'off'});
  await request('/admin/fallback',{enabled:true});
  assert.equal((await request('/payments',{amount:100})).status,202);
  await request('/admin/fallback',{enabled:false});
  for(let n=0;n<8;n++)assert.equal((await request('/payments',{amount:100})).status,200);
  assert.equal((await request('/admin/incident-event',{eventType:'recovery_completed',alertId:'azure-instance-1',healthyTime:'1900-01-01T00:00:00Z',settledCount:999,failedCount:999})).status,202);
  const events=(await(await fetch(base+'/telemetry')).json()).events;
  const completed=events.find(e=>e.name==='recovery_completed'&&e.alertId==='azure-instance-1');
  assert.ok(completed);assert.equal(completed.settledCount,8);assert.equal(completed.failedCount,0);assert.equal(completed.queuedCount,1);assert.equal(completed.settlementRatePercent,100);
  assert.ok(Date.parse(completed.healthyTime)>=openedAt);assert.notEqual(completed.healthyTime,'1900-01-01T00:00:00Z');
  assert.equal((await request('/admin/incident-event',{eventType:'incident_closed',alertId:'azure-instance-1'})).status,202);
  assert.equal((await request('/admin/incident-event',{eventType:'incident_closed',alertId:'azure-instance-1'})).status,202);
  const closedEvents=(await(await fetch(base+'/telemetry')).json()).events.filter(e=>e.name==='incident_closed'&&e.alertId==='azure-instance-1');
  assert.equal(closedEvents.length,1);
  await request('/admin/incident-event',{eventType:'incident_opened',alertId:'unverified-instance'});
  assert.equal((await request('/admin/incident-event',{eventType:'incident_closed',alertId:'unverified-instance'})).status,409);
  await request('/admin/reset',{});
  await request('/admin/incident-event',{eventType:'incident_opened',alertId:'queued-only'});
  await request('/admin/incident-event',{eventType:'recovery_started',alertId:'queued-only'});
  await request('/admin/fallback',{enabled:true});
  assert.equal((await request('/payments',{amount:50})).status,202);
  assert.match(await (await fetch(base+'/')).text(),/Not verified/);
  assert.equal((await request('/admin/incident-event',{eventType:'recovery_mitigated',alertId:'queued-only'})).status,202);
  const mitigation=(await(await fetch(base+'/telemetry')).json()).events.find(e=>e.name==='recovery_mitigated'&&e.alertId==='queued-only');
  assert.ok(mitigation);assert.equal(mitigation.queuedCount,1);assert.equal(mitigation.settledCount,0);assert.equal(mitigation.settlementRatePercent,0);assert.equal(mitigation.acceptanceRatePercent,100);
  assert.equal((await(await fetch(base+'/telemetry')).json()).events.filter(e=>e.name==='recovery_completed'&&e.alertId==='queued-only').length,0);
  assert.equal((await request('/admin/incident-event',{eventType:'incident_closed',alertId:'queued-only'})).status,409);
  await request('/admin/fallback',{enabled:false});
  for(let n=0;n<8;n++)assert.equal((await request('/payments',{amount:50})).status,200);
  assert.equal((await request('/admin/incident-event',{eventType:'recovery_completed',alertId:'queued-only'})).status,202);
  assert.equal((await request('/admin/incident-event',{eventType:'incident_closed',alertId:'queued-only'})).status,202);
  console.log('Incident event runtime contract passed: secret gate, server timing/count derivation, post-action settlement excluding queued 202 and pre-action failure, verified closure.');
 } catch(e){console.error(e);process.exitCode=1;} finally {child.kill();}
})();
