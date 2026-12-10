# Relay incident automation (Consumption)

The two JSON files are ARM workflow definitions for the Logic Apps Consumption resource provider. They are deployed by `infra/logicapps.bicep`; `infra/deploy-logicapps.ps1` checks the approved subscription, resource group budget, workspace and app, then deploys both workflows **disabled**. The baseline action group and baseline rule definitions are untouched.

## What the workflows do

- `incident-opener.workflow.json` accepts a common alert schema and asynchronously acknowledges the webhook. It normalizes alert identity/state/time, queries measured failed count/value and infers app versus gateway cause from event properties. A stable alert ID marker correlates fired/resolved events; serialized trigger concurrency and repo-scoped lookup prevent duplicate issue creation or recovery for a duplicate firing. New issues receive the alert marker, impact, UTC/PKT times, runbook/dashboard, and checklist; duplicate comments use GitHub's required `{body: ...}` shape.
- `auto-recover.workflow.json` enables the protected mock fallback for gateway degradation, or restarts only the configured site for an app cause. It samples health and distinct post-action payment windows three times 30 seconds apart; queued 202 responses remain acceptance/mitigation data and never count as settled success. Gateway fallback can keep the service available while payments remain queued; this records `recovery_mitigated`, comments that the incident is still open, applies `needs-human`, and escalates without MTTR or `incident_closed`. Only three HTTP 200 health checks plus at least 95% settled payments allow `recovery_completed` and issue closure. A later Resolved notification does not close an unverified or `needs-human` issue; human review must confirm gateway restoration and settlement. Resolved alerts only close issues already marked `auto-resolved` and never close `needs-human` or unverified issues.

The escalation target is an **HTTP callback** supplied as a secure `escalationCallbackUrl`; these definitions do not include an email connector. To meet the plan's email escalation requirement, point it at an approved mail-relay/Logic App HTTP endpoint configured to send the escalation email, or add a supported email connector before enabling. No outbound message is sent by local validation. GitHub, failure-control, and callback HTTP actions mask runtime inputs/outputs.

## Prerequisites

1. The pre-production owner must confirm the budget remains eligible; the project group and verified $20/80% budget must exist before deployment. The workflow template targets `rg-relay-autoops` and creates two Consumption workflows plus role assignments at the project workspace and Relay site.
2. Existing Relay App Service, workspace, baseline telemetry, and `/health`, `/admin/fallback`, `/admin/simulate-failure` endpoints must be present. `Microsoft.Logic` must already be registered by the subscription owner; this workflow does not register providers.
3. Create a GitHub fine-grained token restricted to `eraza04/relay-autoops`, Issues read/write only. Confirm the repo has `incident`, `auto-opened`, `sev1`, `sev2`, `auto-resolved`, and `needs-human` labels (GitHub issue creation fails if labels do not exist).
4. Configure an escalation HTTP callback as described above. The callback URL can contain a secret; protect the local parameter file and never paste it into logs or commit it.
5. The deployment grants both workflow identities Log Analytics Reader at the one workspace. Before deployment, provide a pre-created custom restart-only role definition containing only `Microsoft.Web/sites/read` and `Microsoft.Web/sites/restart/action`; the workflow identity receives it only at the explicit Relay site resource scope. The subscription-scoped role definition itself is a prerequisite and is not created by this project template.
6. Complete PLAN.md's human checkpoint for the first full end-to-end failure test before enabling or testing automatic recovery. No test is run by these deployment artifacts.

## Prepare secure local parameters

Create `logicapps.parameters.local.json` in the repository root (it is ignored by Git). Use the ARM parameters-file shape below and fill in the existing `siteName` from the approved Relay deployment, your project owner tag, a real dashboard URL, a configured escalation callback URL, the repo-scoped token, and the same demo failure-control secret already configured on the app. Do not put credentials in a checked-in file or shell history.

```json
{
  "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#",
  "contentVersion": "1.0.0.0",
  "parameters": {
    "owner": { "value": "<student-owner>" },
    "appName": { "value": "<existing-relay-site-name>" },
    "siteResourceId": { "value": "/subscriptions/<subscription-id>/resourceGroups/rg-relay-autoops/providers/Microsoft.Web/sites/<existing-relay-site-name>" },
    "siteRestartRoleDefinitionId": { "value": "/subscriptions/<subscription-id>/providers/Microsoft.Authorization/roleDefinitions/<restart-only-role-guid>" },
    "workspaceName": { "value": "<existing-relay-site-name>-law" },
    "dashboardUrl": { "value": "<existing-manager-workbook-url>" },
    "recoveryCallbackUrl": { "value": "" },
    "escalationCallbackUrl": { "value": "<approved-secure-http-mail-relay-callback>" },
    "escalationEmailRecipient": { "value": "<approved-incident-recipient>" },
    "githubToken": { "value": "<repo-scoped-token>" },
    "simulateFailureSecret": { "value": "<existing-app-control-secret>" }
  }
}
```

Keep the JSON file's ACL restricted to the student account. Avoid printing it, including in PowerShell transcripts. Azure deployment receives secure Bicep parameters for both callbacks, the email recipient, GitHub token, and failure-control secret. Workflows stay disabled until these callbacks have been configured and validated.

## Deployment and evidence steps

Run from the repository root in PowerShell. These commands are documentation only; no Azure deployment was run while preparing this change.

```powershell
# Preview: verifies subscription, budget, workspace and site; makes no deployment request.
.\infra\deploy-logicapps.ps1 -Owner '<student-owner>' -SiteName '<existing-relay-site-name>' -ParameterFile '.\logicapps.parameters.local.json' -WhatIf

# After budget eligibility and checkpoint details are confirmed:
.\infra\deploy-logicapps.ps1 -Owner '<student-owner>' -SiteName '<existing-relay-site-name>' -ParameterFile '.\logicapps.parameters.local.json'
```

Both workflows remain disabled. The Logic App generates its request callback URL only after creation, so deploy with `recoveryCallbackUrl` present and empty in the ignored parameter file; both workflows remain disabled and the recovery endpoint is unused. Retrieve the recovery trigger callback URL from Azure in memory, store it in the ignored local parameter file, and rerun `deploy-logicapps.ps1`; the deployment reapplies it as a secure Bicep parameter while both workflows remain disabled. Restrict the file ACL, and do not put the callback URL in source, command history, or deployment logs. Validate the configured email-relay callback and recipient with the relay owner, and confirm workspaceId, app URL, and callback URLs before explicitly enabling workflows.

Retrieve the opener trigger callback URL in memory and create the ignored parameter file `incident-actiongroup.parameters.local.json`:

```json
{
  "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#",
  "contentVersion": "1.0.0.0",
  "parameters": {
    "openerCallbackUrl": { "value": "<callback URL>" },
    "incidentEmail": { "value": "<PLAN-approved Sev1/2 business alert recipient>" }
  }
}
```

Treat the callback URL as a secret. The deployment script validates the address shape, and Bicep accepts the email as a secure parameter; restrict the ignored file's ACL. Deploy the separate action group only after confirming the budget and provider prerequisites:

```powershell
# Budget-gated deployment; first call is preview-only.
.\infra\deploy-incident-actiongroup.ps1 -Owner '<student-owner>' -ParameterFile '.\incident-actiongroup.parameters.local.json' -WhatIf
.\infra\deploy-incident-actiongroup.ps1 -Owner '<student-owner>' -ParameterFile '.\incident-actiongroup.parameters.local.json'
$incidentActionGroupId = az resource show --resource-group rg-relay-autoops --resource-type Microsoft.Insights/actionGroups --name ag-relay-incidents --query id --output tsv
.\infra\deploy-business-alerts.ps1 -Owner '<student-owner>' -SiteName '<existing-relay-site-name>' -IncidentActionGroupId $incidentActionGroupId -WhatIf
.\infra\deploy-business-alerts.ps1 -Owner '<student-owner>' -SiteName '<existing-relay-site-name>' -IncidentActionGroupId $incidentActionGroupId
```

The separate `ag-relay-incidents` action group routes Sev1/2 business alerts to both the common-schema opener webhook and the configured email receiver. The business-only deployment validates its exact resource ID and includes only payment-success, no-payments, and gateway-failure rules; it does not deploy or update baseline `ag-relay-autoops`, its HTTP 5xx/response-time rules, or its email receivers. Add all six GitHub labels listed above. For a harmless common-schema sample, keep both workflows disabled and use a temporary test opener endpoint as the action group receiver; alternatively send a sample directly to the opener only after replacing its recovery callback with a non-actioning test stub. Save a redacted sample and run histories under `evidence/payloads/` (that directory is ignored). Enable opener and recovery only after reviewing those results and receiving the PLAN.md full-test checkpoint approval.

For the approved synthetic end-to-end test, trigger only the mock gateway control, generate fake payments, and capture: common-schema input; measured-impact query result; opened/reused issue; recovery action; three health/payment checks; final comment/labels/state; UTC timestamps and computed MTTD/MTTR; and escalation payload on a forced unhealthy result. Repeat three times before claiming acceptance. Keep screenshots and evidence synthetic and redact callback URLs, tokens, and control secrets. No production payment data is used.

## Verification status and current limits

No Azure/GitHub deployment or call is made by local verification. Run these from the repository root:

```powershell
node -e "for(const f of ['logicapps/incident-opener.workflow.json','logicapps/auto-recover.workflow.json','workbook/manager-dashboard.json']) JSON.parse(require('fs').readFileSync(f,'utf8'))"
node --check app/server.js
node scripts/validate-incident-contracts.js
node scripts/validate-incident-events.js
Get-ChildItem infra -Filter *.ps1 | ForEach-Object { $t=$null; $e=$null; [System.Management.Automation.Language.Parser]::ParseFile($_.FullName,[ref]$t,[ref]$e) | Out-Null; if($e.Count){ throw $e } }
git diff --check
az bicep build --file infra/logicapps.bicep --stdout
az bicep build --file infra/business-alerts.bicep --stdout
```

The contract checks use only local files and a loopback demo server on port 8147 with a throwaway test secret. They make no Azure or GitHub calls. The no-payments query uses a scalar `count` plus `print`, so empty input still materializes one row; Bicep compilation does not validate Log Analytics KQL against the live service, so confirm this query in the portal before enabling the alert.

## Supervisor re-review notes

- Confirm the Bicep workflow definitions use the object returned by `loadJsonContent` directly (`openerTemplate.definition` / `recoveryTemplate.definition`); each identity has Log Analytics Reader at the workspace; restart uses the explicit checked site ID and a supplied custom role assignment scoped to that site.
- Confirm the separate `business-alerts.bicep` has exactly three rule resources and the guarded PowerShell deployment accepts only the existing `ag-relay-incidents` ID in `rg-relay-autoops`; the baseline deployment script/template and thresholds have no incident action group input.
- Confirm `Query_measured_impact` columns are failure start, failed count, failed rupees, app failures, gateway failures; recovery sample columns are settled, queued, failed, settled-plus-failed attempts, settlement rate, accepted-with-queue rate. The successful-recovery comment uses the same column order. Three captured non-overlapping post-action sample windows start at the prior window end; pre-action failures and queued 202 responses cannot qualify as settled success. The issue body reads the corresponding measured-impact columns.
- Confirm fired/resolved messages share the stable alert marker, the duplicate comment uses `{ "body": ... }`, a duplicate fired alert does not call recovery, and only a verified `auto-resolved` issue without `needs-human` can close from a resolved notification.
- Confirm recovery failure leaves the issue open and the escalation HTTP call is a sibling of the GitHub label call; secure parameters and `secureData` mask token, fallback secret, and callback-bearing HTTP actions.
- Confirm the app accepts only the protected synthetic incident event types and the workbook reads `incident_opened`, `incident_closed`, and `recovery_completed` including measured failure start, MTTD/MTTR, and queue-versus-settlement metrics.

The contract check script, workflow JSON, app syntax, PowerShell parsing, health/fallback/event endpoint behavior, and diff whitespace can be checked locally. Both Bicep templates compile with the local Azure CLI Bicep compiler (0.49.2), but live Logic App request-definition validation is unavailable locally; Azure role assignments, common-alert variants, GitHub labels, callback delivery, escalation email relay, and three checkpoint-approved end-to-end runs remain unverified. Baseline email action group and thresholds remain separately defined in `infra/alerts.bicep`.
