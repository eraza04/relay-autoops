const assert=require('node:assert/strict');
const fs=require('node:fs');
const opener=JSON.parse(fs.readFileSync('logicapps/incident-opener.workflow.json','utf8'));
const recover=JSON.parse(fs.readFileSync('logicapps/auto-recover.workflow.json','utf8'));
const bicep=fs.readFileSync('infra/logicapps.bicep','utf8');
const deploy=fs.readFileSync('infra/deploy-logicapps.ps1','utf8');
const business=fs.readFileSync('infra/business-alerts.bicep','utf8');
const app=fs.readFileSync('app/server.js','utf8');
const incidentActionGroup=fs.readFileSync('infra/incident-actiongroup.bicep','utf8');
const incidentActionDeploy=fs.readFileSync('infra/deploy-incident-actiongroup.ps1','utf8');
const workbook=JSON.parse(fs.readFileSync('workbook/manager-dashboard.json','utf8'));
const alert=opener.definition.triggers.alertWebhook;
assert.equal(opener.definition.actions.List_open_repo_issues.type,'Http');
assert.equal(opener.definition.parameters.escalationCallbackUrl.type,'SecureString');
assert.equal(opener.definition.parameters.escalationEmailRecipient.type,'SecureString');
assert.ok(!opener.definition.actions.Find_duplicate.inputs.where.includes("item()?['state']"));
assert.deepEqual(alert.runtimeConfiguration.secureData.properties,['inputs','outputs']);
assert.equal(alert.conditions.length,1);
assert.match(alert.conditions[0].expression,/fired/); assert.match(alert.conditions[0].expression,/resolved/); assert.match(alert.conditions[0].expression,/originAlertId/);
assert.match(bicep,/@secure\(\)\s+param recoveryCallbackUrl string/);
assert.match(bicep,/autoRecoverUrl: \{ value: recoveryCallbackUrl \}/);
assert.match(deploy,/recoveryCallbackUrl/);
assert.match(bicep,/state: 'Disabled'/);
assert.equal((bicep.match(/roleDefinitionId: subscriptionResourceId/g)||[]).length,2);
assert.match(bicep,/scope: site/); assert.match(bicep,/siteResourceId: \{ value: siteResourceId \}/);
assert.match(business,/settled=countif\(Name=="payment_success" and tostring\(Properties\.reason\)!="queued_fallback"\)/);
assert.match(business,/attempts=settled\+failed/);
assert.match(business,/print attempts=toscalar\(AppEvents.*\| count\) \| where attempts == 0/);
assert.match(incidentActionGroup,/emailReceivers:/);assert.match(incidentActionGroup,/webhookReceivers:/);assert.match(incidentActionGroup,/@secure\(\)\s+@description.*\s+param incidentEmail string/s);assert.match(incidentActionDeploy,/incidentEmail/);
assert.equal((business.match(/resource (paymentSuccess|noPayments|gatewayFailures)/g)||[]).length,3);
assert.match(incidentActionGroup,/emailAddress: incidentEmail/);
assert.match(business,/actionGroups: incidentActions/);
assert.match(opener.definition.actions.Find_duplicate.inputs.where,/relay-alert-id/);
assert.ok(opener.definition.actions.If_duplicate.else.actions.If_alert_is_fired.actions.Escalate_issue_creation_failure.runAfter.Create_issue.includes('Failed'));
assert.ok(opener.definition.actions.Escalate_issue_list_failure.runAfter.List_open_repo_issues.includes('Failed'));
assert.ok(opener.definition.actions.If_duplicate.actions.Escalate_duplicate_comment_failure.runAfter.Comment_existing.includes('Failed'));
assert.equal(opener.definition.actions.If_duplicate.actions.Comment_existing.inputs.body.body.startsWith('@concat('),true);
const recoverRoot=recover.definition.actions.If_alert_resolved;
assert.match(recoverRoot.actions.If_verified_and_not_escalated.expression,/relay-alert-id/);
const recoveryActions=recoverRoot.else.actions;
assert.match(recoveryActions.If_gateway_cause.expression,/equals\(toLower\(triggerBody\(\)\?\['cause'\]\), 'gateway'\)/);
assert.match(recoveryActions.If_gateway_cause.else.actions.If_app_cause.expression,/equals\(toLower\(triggerBody\(\)\?\['cause'\]\), 'app'\)/);
assert.match(recoveryActions.Recovery_succeeded.expression,/equals\(toLower\(triggerBody\(\)\?\['cause'\]\), 'gateway'\)/);
assert.match(recoveryActions.Recovery_succeeded.expression,/\?\[4\], 0\)\), 95\)/);
for(let n=1;n<=3;n++){
 const sample=recoveryActions[`Payment_sample_${n}`];
 assert.match(sample.inputs.body.query,/queued=countif/);
 assert.ok(sample.inputs.body.query.includes('attempts=settled+failed')); assert.ok(sample.inputs.body.query.includes('settlementRate='));
 assert.ok(sample.runAfter[`Sample_window_${n}_end`]);
}
assert.deepEqual(recoveryActions.Recovery_succeeded.actions.Healthy_at.runAfter,{});
assert.ok(recoveryActions.Recovery_succeeded.actions.Close_issue.runAfter.Record_recovery_completed.includes('Succeeded'));
assert.ok(recoveryActions.Escalate_recovery_start_telemetry_failure.runAfter.Record_recovery_started.includes('Failed'));
assert.ok(recoveryActions.Escalate_recovery_verification_action_failure.runAfter.Recovery_succeeded.includes('Failed'));
assert.ok(recoveryActions['Sample_window_1_end'].runAfter.Health_check_1.includes('Failed'));
assert.ok(recoveryActions.Recovery_succeeded.actions.Record_incident_closed.runAfter.Close_issue.includes('Succeeded'));
assert.ok(recoveryActions.Recovery_succeeded.actions.Escalate_comment_failure.runAfter.Comment_recovered.includes('Failed'));
assert.ok(recoveryActions.Recovery_succeeded.actions.Escalate_label_failure.runAfter.Label_resolved.includes('Failed'));
assert.deepEqual(recoveryActions.Escalate_recovery_action_failure.runAfter,{If_gateway_cause:['Failed','TimedOut']});
assert.match(app,/failureWindowStart = now\.getTime\(\) - 30 \* 60 \* 1000/);
assert.match(app,/const settlementRatePercent = attempts \? 100 \* successes\.length \/ attempts : 0/);
assert.match(app,/if \(settlementRatePercent < 95\)/);
assert.match(app,/const healthyAt = now\.toISOString\(\)/);
assert.match(app,/body\.eventType/);
assert.match(app,/body\.eventType === 'recovery_mitigated'/);
const fallbackBranch=recoveryActions.Recovery_succeeded.else.actions;
assert.ok(fallbackBranch.If_fallback_mitigated.expression.includes("?[4]"));
assert.equal(fallbackBranch.If_fallback_mitigated.actions.Record_recovery_mitigated.inputs.body.eventType,'recovery_mitigated');
assert.match(fallbackBranch.Comment_recovery_unverified.inputs.body.body,/Fallback is mitigating/);
assert.ok(fallbackBranch.Comment_recovery_unverified.inputs.body.body.includes('no MTTR'));
assert.ok(app.includes('queued.length === 0 || settlementRatePercent >= 95'));
assert.equal(workbook.items.find(x=>x.name==='Latest incident outcome and timings').content.title,'Latest recovery or mitigation outcome');
assert.match(workbook.items.find(x=>x.name==='Settlement versus acceptance rate').content.query,/settlementRate/);
assert.match(workbook.items.find(x=>x.name==='Settlement versus acceptance rate').content.query,/acceptanceRate/);
let maskedActions=0;
for (const [name,workflow] of [['opener',opener],['recovery',recover]]) {
 for(const trigger of Object.values(workflow.definition.triggers)) assert.ok(trigger.runtimeConfiguration?.secureData?.properties?.includes('inputs'),name+' trigger inputs must be masked');
 function audit(actions,path){
  if(!actions)return;
  const siblings=new Set(Object.keys(actions));
  for(const [actionName,action] of Object.entries(actions)){
   for(const dependency of Object.keys(action.runAfter||{}))assert.ok(siblings.has(dependency),name+':'+path+'.'+actionName+' has non-sibling runAfter '+dependency);
   if(action.type==='Http'&&/github\.com|escalationCallbackUrl|autoRecoverUrl|\/admin\/fallback/.test(action.inputs?.uri||'')){
    assert.ok(action.runtimeConfiguration?.secureData?.properties?.includes('inputs'),name+':'+actionName+' inputs must be masked');
    assert.ok(action.runtimeConfiguration?.secureData?.properties?.includes('outputs'),name+':'+actionName+' outputs must be masked'); maskedActions++;
   }
   audit(action.actions,path+'.'+actionName+'.actions');audit(action.else?.actions,path+'.'+actionName+'.else.actions');
  }
 }
 audit(workflow.definition.actions,'actions');
}
assert.ok(maskedActions>=30);
console.log('Incident automation static contracts passed.');
