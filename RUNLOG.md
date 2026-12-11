# Run log

## 2026-12-10 — Supervisor blocker remediation

- Corrected the Bicep `loadJsonContent` accessors, gave both workflow identities workspace query rights, passed and validated the exact site resource ID, and assigned a supplied restart-only custom role at that site. The custom role definition remains a pre-provisioned prerequisite because role-definition creation is subscription scoped and outside this project's resource-group boundary.
- Made webhook triggers asynchronous with serialized opener runs; correlated alerts by stable ID; fixed GitHub comment request shape; prevented duplicate fired deliveries from invoking recovery; and limited resolved-event closure to already verified issues without `needs-human`. Failure escalation and GitHub needs-human labeling now run independently.
- Added secure parameter types and runtime masking for token, fallback secret, and callback actions. Impact now reports measured failure start/count/value with corrected table indexes. Three post-action samples distinguish settled, queued, failed, acceptance, and settlement rates; the app emits protected incident lifecycle/timing events consumed by the workbook.
- Added a separate budget-gated business-alert template/script that validates the exact incident action group ID and deploys only the three business rules; the baseline template and deploy path remain baseline only.
- Verification: workflow/workbook JSON parsed; static workflow contract checks passed; Node syntax checks, all infrastructure PowerShell parser checks, and `git diff --check` passed. Local HTTP checks verified protected incident telemetry, MTTD/MTTR fields, queued/settled metrics, gateway unhealthy status, and fallback healthy/degraded reporting. Bicep CLI and Azure Logic App schema validation were unavailable; no Azure/GitHub calls or credentials were used.

## 2026-12-10 — Incident automation artifacts

- Replaced both Logic App placeholder workflows with Consumption workflow definitions for common alert schema intake, measured failed-payment value, repo-scoped open-issue deduplication, GitHub issue create/comment, gateway fallback or app restart, three health and settled-payment checks, success closure/timing telemetry, and unresolved escalation callback. Added a Consumption Bicep deployment template with disabled-by-default workflows and managed identities scoped to the workspace and Relay site.
- Added a separate incident webhook action group template and optional business-alert routing. Baseline action group email receivers and 5xx/response-time thresholds remain unchanged. Added a budget/workspace/site-guarded deployment script and documented token/label, callback, escalation relay, provider, approval, and evidence prerequisites.
- Updated `/health` so enabled fallback correctly reports service availability while identifying the mock gateway as degraded; app-mode failures still report unhealthy. Added `.parameters.local.json` ignore rule.
- Verification: both workflow JSON files parsed successfully; PowerShell parsers accepted the deployment scripts; `git diff --check` passed; Node syntax checks passed. Local health contract returned 503 for a simulated gateway outage, then 200 with fallback enabled while identifying the gateway as degraded, and returned healthy after reset. Bicep compilation and Azure/GitHub execution were not available/performed; no cloud resources were provisioned, no external messages sent, and no credentials accessed. Full payload compatibility, role assignments, email escalation relay, and three approved end-to-end runs remain to be validated.

- Deployed dashboard commit `b6b88cf` through a full Azure package after the single-file update failed live verification. OneDeploy marked `d63c1ec9-7904-44cf-aae1-95b161fa0a5e` active. The public dashboard returned HTTP 200 with the redesigned title, and `/health` reported healthy.

## Approved East Asia B1

- The owner approved a single Linux B1 instance in East Asia. The foundation template now defaults to F1 and requires the explicit `-UseBasic` switch for B1.
- Azure reported the B1 foundation deployment succeeded. The separate source ZIP upload reached App Service's deployment service.
- The initial upload commands stalled or returned HTTP 504 while Oryx was running npm install. The locked Application Insights SDK declares support for Node 22, 24, and 26 at specific minimum patch levels. Updated the app to Node 24 and resubmitted the source ZIP. Azure accepted the ZIP and reported the build in progress.
- Deployed the manager workbook successfully to the existing workspace. Opening the workbook with live demo data still needs verification.
- Azure's deployment status API timed out while the Node 24 build was in progress. Added a source upload option that bundles the installed dependencies to run without remote npm install.
- Resubmitted the bundled source. Azure CLI could not enable runtime status tracking, and the public health check timed out. The approved alert test was prepared in `scripts/baseline-failure.js` and held until healthy startup.
- Redeployed the workbook with a 95% target series and the payment failure source breakdown. Azure confirmed the workbook deployment succeeded.
- The user's browser showed Azure's HTML 503 page. Deployment history showed the Node 24 remote build failed and the bundled upload was still receiving changes. An app restart interrupted that upload. The web root still held only Azure's default page. Retried the bundled upload after changing the script to avoid rewriting an unchanged build setting and disabling CLI startup tracking.
- The bundled deployment succeeded and activated as OneDeploy `a7551878-34bf-470d-9e92-9cd520e12bca`. Azure startup logs showed Relay listening on port 8080 and the owner confirmed healthy JSON.
- Two approved fault runs each returned ten HTTP 502 payments and restored health to HTTP 200. Live query output is saved in `evidence/04-baseline-kql-results.json`. AppRequests recorded duration and success but returned status 0 even after an HTTP method attribute was added. AppEvents recorded all twenty exact 502 status values. Redeployed the baseline 5xx alert to count those events with the same threshold and action group. A fresh test was started after the rule update.
- After the owner entered the verification code, Azure confirmed both action group receivers were Verified. Another approved test returned ten gateway timeouts and restored HTTP 200. Azure Monitor listed both baseline rules as Fired and the records were saved in `evidence/06-fired-alert.json`. Inbox delivery and screenshots still need recipient confirmation.

## First Azure foundation deployment

- The owner approved sending a fresh failure-control secret to Azure. The deployment script generates it in memory and submits it as a secure ARM parameter. Source packaging includes only the server and npm manifests.
- Azure created the project Log Analytics workspace and Application Insights component. The East Asia Linux F1 plan failed on both attempts with a capacity error.
- Azure reported success for all five saved baseline searches and for the two required alert rules and shared email action group.
- The owner approved trying another Linux F1 region within the same group. Southeast Asia was denied by the subscription's region policy. The template now lets the app and plan use a different region from the existing telemetry resources.
- The same policy denied Canada East and Japan East. The effective policy assignment query returned no region allowlist. No App Service plan or app was deployed in those attempts, and no live alert test was run.

## Baseline deployment isolation

- Default monitoring deployment now includes the two required alerts, their email action group, and five saved workspace searches loaded from the existing KQL files. Business alerts and the workbook require opt-in.
- The foundation preview remains blocked by automatic approval review over transmission of the failure-control secret to Azure. This change makes no Azure requests.

## 2026-12-10 — Local app foundation

- Applied the user-requested Sherwani AGENTS guidance; user confirmed this is a pre-production demo with no real users.
- Added root and scoped `AGENTS.md` files with project status and fake-data/secrets/cloud guardrails.
- Added a Node.js standard-library local demo app with synthetic payments, mock gateway failure modes, protected admin controls, fallback simulation, `/health`, and in-memory telemetry. Python was not installed as an executable in this environment, so Node.js was used instead; no dependency was added.
- Added `app/docs/README.md` with local run and endpoint instructions.
- No dependencies installed, no Azure resources changed, and no secrets added to files.
- Verification: started the server locally and checked dashboard HTTP 200, `/health`, unauthorized admin HTTP 401, authorized timeout mode, simulated payment HTTP 502, and telemetry event capture (3 events).
- Added a configurable localhost synthetic traffic script and five draft Application Insights/Log Analytics KQL queries from the monitoring plan.
- Verified the traffic script against a local app instance: 10 synthetic payments sent, all successful, with 10 attempts and 10 success events in telemetry.
- KQL schema/query execution remains pending until Application Insights is provisioned; no Azure resources have been created.
- Added optional Application Insights SDK initialization to the app, package manifest, scoped infrastructure instructions, a resource-group budget REST script with dry-run mode, an initial Bicep template, and a deployment gate. No package install, provider registration, or Azure resource operation was performed.
- Reviewed Microsoft Learn: resource-group budgets are supported through the Cost Management/Consumption Budgets APIs; App Service F1 is documented for nonproduction workloads. Links: https://learn.microsoft.com/en-us/rest/api/consumption/budgets/create-or-update?view=rest-consumption-2023-05-01 and https://learn.microsoft.com/en-us/azure/app-service/overview-manage-costs.
- Verification: `node --check app/server.js` and `node --check scripts/traffic.js` passed. Budget script dry-run passed using a process-scoped PowerShell execution-policy bypass and sent no Azure request. Bicep compile not run because no Bicep executable is installed. No package install, provider registration, or Azure resource operation was performed.
- Remaining: verify budget eligibility through API, then create the approved budget first. Provider registration and GitHub token are still separate checkpoints.
- Open cloud items: verify $20 resource-group budget eligibility; service quota checks; later obtain minimum-scope GitHub Issues token if needed.

## 2026-12-10 — Baseline and handover buildout

- Preserved the plan's baseline alert thresholds: HTTP 5xx count >5 in 5 minutes and average response time >2 seconds over 5 minutes, with both emails wired in the action group template.
- Added request and dependency telemetry hooks, optional Application Insights SDK custom events, business alert query drafts, manager workbook draft, deployment/budget scripts, a dry-run-only teardown script, project README, demo script, report draft, runbook, and evidence checklist.
- Added synthetic control helper for timeout/errors/app failure/recovery/reset. It acts only against the local Relay mock.
- `node --check` and the budget script dry-run passed earlier. Bicep compilation remains unavailable in this shell. No SDK dependencies were installed; Azure telemetry requires `npm --prefix app install` and the environment connection string.
- Cloud baseline remains incomplete: no budget or other resources exist, no provider registrations were done, and no alert, email, KQL, workbook, GitHub, or recovery evidence has been captured. Do not claim grading completion until those are actually deployed and demonstrated.
- Final verification: `node --check` passed for the app and both scripts; budget bootstrap dry-run and teardown dry-run passed. Local runtime returned dashboard 200, healthy `/health` initially, 502 on simulated gateway timeout, and 503 from `/health` while gateway failure was active. No Azure or GitHub operations were performed.
- After user approval, created only `rg-relay-autoops` in East Asia with required tags and the approved $20 monthly budget. A read-only follow-up verified the amount, 80% threshold, and both email contacts.
- Read-only availability checks found App Service F1 in East Asia; Microsoft.Web, Microsoft.Insights, Microsoft.OperationalInsights, and Microsoft.Logic are not registered. Provider registration was not attempted because it is subscription-level, outside the approved resource-group boundary.
- Cloud app/alert deployment remains blocked on provider registration by the subscription owner. Baseline templates exist in code but are not deployed or evidenced.
- Continued build: moved package manifest to repository root, generated `package-lock.json`, installed the Application Insights SDK, and corrected saved KQL, alerts, and workbook to use workspace table names (`AppRequests`, `AppEvents`, `AppDependencies`). Added six-tile workbook source and Bicep deployment template; incident/MTTD/MTTR tiles await workflow events.
- Added deploy sequencing for app ZIP, separate budget-guarded action/alert deployment, and workbook. Added incident issue/workflow templates, explicitly marked unconfigured and not required for baseline.
- Final verification in this continuation: local flow healthy → simulated gateway timeout (502) → health unhealthy (503) → fallback queued (202) → reset healthy; Node syntax checks passed; workbook JSON parsed; main, alerts, and workbook Bicep templates compiled successfully. No additional Azure resources created.
- Additional validation: PowerShell parser passed for all four infrastructure scripts; Node parsed `package.json`, `package-lock.json`, and workbook JSON; `npm ls --depth=0` reports the Application Insights dependency installed. Budget and teardown dry-runs passed.
- User reported the three required providers registered; agent verified `Microsoft.Web`, `Microsoft.Insights`, and `Microsoft.OperationalInsights` are all `Registered` and the Azure for Students subscription is active.
- A scoped foundation what-if attempt was rejected by automatic approval review because it would send the demo failure-control secret as a deployment parameter. Per review instruction, no alternate or indirect attempt was made. No new Azure resources were deployed.
- Baseline still needs live deployment and evidence: required providers are not registered, so Azure app/alert/workbook deployment, KQL runs, fired alert/email, and screenshot capture remain pending. GitHub incident workflow is still a scaffold and needs a repo-scoped token plus implementation/testing before use.

## 2026-12-09 — Phase 0 discovery attempt

- Inspected workspace files: only `PLAN.md` is present; no app code or project configuration is available.
- Checked git status/remotes: `PLAN.md` is untracked and no remote was listed.
- Attempted `az account show --output json`; Azure CLI is unavailable in this environment (`az` not recognized).
- Checked sibling project folders and the standard Azure CLI install location; no Relay source or Azure CLI installation was identified.
- No Azure changes or resource creation performed.
- Evidence/findings recorded in `DISCOVERY.md`.
- Open items: obtain Relay source, make Azure CLI available and authenticated, then confirm subscription/tenant/region, GitHub incident repository, alert email, and budget limit.

## 2026-12-09 — User supplied setup details

- Confirmed from user-provided CLI output: enabled `Azure for Students` subscription, tenant `Institute of Business Administration` (`fee3b916-01c1-4987-a646-e193432b9eaa`), existing resource groups `VM1_group` / `NetworkWatcherRG`, and VM `VM1` in East Asia. Existing resources remain out of scope and untouched.
- User selected East Asia, approved a $20 budget alert threshold, supplied two alert recipients, and supplied private incident repo URL `https://github.com/eraza04/relay-autoops`.
- Direct CLI queries from this agent shell still fail because `az` is not on its PATH; no Azure-side changes made.
- Relay source does not exist in this workspace; local implementation can begin as a new app. Quota and budget eligibility still need checking before provisioning.
## 2026-12-10 — Salary-day dashboard UI

- Redesigned the local Relay dashboard around a four-step salary-day demo flow: send payments, simulate a failure, enable fallback, then restore normal processing. Added clearer status and recovery guidance, responsive layouts, keyboard focus styles, larger controls, and live screen-reader announcements.
- Split settled successes, fallback-queued payments, and historical failed value into distinct indicators. Queued fallback events remain represented by the existing telemetry event, but are excluded from the settled success rate and visibly marked as delayed; current simulation mode and session history are labelled separately.
- Added progress and error feedback for single and 20-payment requests, and preserved the payment/admin API, telemetry event/dependency recording, and secret-header control handling. No packages or Azure resources changed.
- Verification: `node --check app/server.js` passed; `git diff --check` passed. No runtime/browser checks were run.

## Incident automation supervisor remediation and local verification (2026-12-10)

- Replaced the hardcoded recovery endpoint with a secure `recoveryCallbackUrl` Bicep parameter, passed by `deploy-logicapps.ps1`. The initial secure parameter file may keep it empty because Azure generates the trigger URL only after workflow creation; both Consumption workflows deploy disabled. Then retrieve the trigger URL, store it in the ignored local parameter file, and rerun the guarded deployment to pass it as a secure Bicep parameter while workflows remain disabled.
- Corrected the business-only settled payment rate to omit `queued_fallback` from both settled successes and the settled-plus-failed denominator. The baseline action group and thresholds remain independent of the business-only template.
- Recovery now uses three non-overlapping post-action event windows, retains queued/settled/failed columns separately, and requires at least 95% settled success plus three HTTP 200 health checks. Server incident telemetry ignores client-supplied metrics/timestamps, derives timing and counts from recent in-memory synthetic events, excludes pre-action payment failures and queued 202s from settlement verification, and refuses `incident_closed` until verified recovery.
- Stable Azure alert instance IDs are used in the issue marker and recovery correlation; the repository issue list walks all pages, and the alert request trigger only accepts Fired/Resolved payloads with a usable instance ID. Trigger and secret-bearing HTTP action histories request secure input/output masking. `incident_opened` follows successful issue creation; `incident_closed` follows verified recovery, successful issue closure, and recorded completion.
- GitHub comment, label, close, recovery-action, verification, and labeling failures each have an isolated configurable HTTP mail-relay escalation path. Unknown causes never satisfy the recovery gate. Resolved notifications require the stable alert marker, `auto-resolved`, and absence of `needs-human` before comment/close.
- Local validation passed: `node scripts/validate-incident-contracts.js`; `node scripts/validate-incident-events.js`; `node --check app/server.js`; PowerShell parser check for every `infra/*.ps1`; JSON parsing of both workflow definitions and workbook; workflow sample-window/escalation graph checks; and `git diff --check`.
- No Azure, GitHub, email, or credential side effects were performed. Azure CLI Bicep compiler 0.49.2 compiled both `infra/logicapps.bicep` and `infra/business-alerts.bicep` locally. Azure Logic Apps request-definition schema validation, role assignment validity, mail relay delivery, and the checkpoint-approved synthetic end-to-end test remain unverified.
- Before any deployment, re-confirm PLAN.md budget eligibility, existing project workspace/site and custom restart-only role ID, owner/site values, approved repo-scoped token and app secret, generated recovery callback, configured relay URL/recipient, registered Logic provider, and human checkpoint details. Never deploy until the required checkpoint is confirmed.

## Sol NO-GO follow-up: mitigated versus recovered, business email routing, and empty-window alert (2026-12-10)

- Gateway fallback now records `recovery_mitigated` only when server-side post-action telemetry has queued fallback payments and settled verification remains below 95%. It records acceptance and settlement separately, leaves `recoveredAt` unset, and cannot emit `recovery_completed` or `incident_closed` from that branch. The GitHub comment says the issue remains open with `needs-human` until the gateway is restored and settled checks pass; the escalation callback receives separate settled, queued, failed, and rate fields.
- Updated the workbook's payment volume/rate queries to distinguish settled, queued, and failed outcomes. The latest incident outcome panel includes `recovery_mitigated` and `recovery_completed`, while open incident counts remain open until a verified close.
- Added a secure configurable email receiver to the separate `ag-relay-incidents` action group alongside its common-schema opener webhook. The existing `ag-relay-autoops` action group and baseline rules were not changed for this route; all three Sev1/2 business alerts continue to reference only the separate incident group.
- Rewrote the no-payments query as `print attempts=toscalar(AppEvents | where ... | count) | where attempts == 0` so a scalar zero materializes as one alert row on empty input. This was syntax-checked through Bicep only; actual Log Analytics query execution remains a deployment-time validation requirement.
- Kept `Relay-AutoOps-Guide.pdf` as the intended deliverable. It is a one-page, 3,789-byte text PDF; extracted text was inspected, with no email address, password/token/secret/API-key/connection-string assignment, or signed callback URL detected, and its content describes the course demo without credentials.
- Added the new mitigation, action group, no-payments row, and workbook outcome expectations to `scripts/validate-incident-contracts.js` and `scripts/validate-incident-events.js`. No Azure, GitHub, or email calls were made.

- Final local verification for this follow-up: both workflow JSON files and workbook JSON parsed; static and loopback mitigation contracts passed; Node syntax and every infrastructure PowerShell parser passed; all seven `infra/*.bicep` templates compiled with Azure CLI Bicep 0.49.2; and `git diff --check` passed. No deployment, GitHub push, or email send was performed; Log Analytics KQL execution and actual action-group receiver delivery remain unverified until authorized evidence runs.

## Email escalation foundation

- Registered Microsoft.Communication after explicit subscription approval. Azure CLI reported Succeeded for the Relay Email Communication Service, Communication Service, Azure-managed sender domain, and domain linking in rg-relay-autoops.
- Relay workflow integration, mail delivery, and end-to-end failure evidence remain pending.

## 2026-12-11 - Incident workflow deployment

- Deployed the Azure Communication Email connector and escalation Logic App. The first relay request returned HTTP 202 but its connector action failed with HTTP 404. Added the connector API version and started a redeployment. Delivery remains unverified.
- Corrected live Azure workflow schema, dependency ordering, pagination variable assignment, and request acknowledgement errors. Azure reported successful deployment of both disabled incident workflows and scoped role assignments. Configured the signed recovery callback in the ignored parameter file and redeployed successfully.
- Deployed the separate incident email and webhook action group. Local incident contract check passed. Business rule activation and full failure testing remain pending.

## 2026-12-11 - First full test preflight

- Owner approved the first full simulated failure test. The updated mail relay accepted a smoke request and Azure reported the relay run Succeeded. Inbox delivery has not been confirmed.
- Azure rejected two business rule queries. Separated the KQL calculations and used a five-minute evaluation frequency for query compatibility, then submitted the corrected business rule deployment.
- Live health was healthy. A harmless authenticated probe of POST /admin/incident-event returned 404. The full failure simulation is pending deployment of the current app code under the project resource modification rule.

## 2026-12-11 - Live failure test 1

- App ZIP was activated as OneDeploy 74594c94-3290-40cd-a99c-b38de622f751. After startup recovered, live health reported normal payment mode and the incident endpoint returned HTTP 400 for an intentionally invalid event.
- The project owner confirmed receipt of the relay smoke email. All three business rules deployed. Updated the gateway rule to query the AppEvents fields observed in the live workspace.
- The payment success alert opened GitHub issue #1. Azure confirmed Enable_fallback and Record_recovery_started succeeded. Recovery verification initially failed due to a KQL alias. Corrected all three samples and verified the calculation against live telemetry. See evidence/cloud-incident-01.md.

## Follow-up verification and incident closure

- The on-demand reconciler found Azure resolution comments on GitHub issues 1, 2, and 3. Its initial preview found no eligible recent settlements and made no changes.
- Sent ten successful synthetic payments in normal mode, allowed ingestion, and reran verification with Apply. The script recorded live verification evidence and GitHub confirmed all three issues closed. This demonstrates programmatic closure after an explicit follow-up run. It does not produce a measured MTTR for the original incidents.

## Relay dashboard redesign

- Reworked the payment dashboard for the presentation with a service status header, four payment metrics, incident controls, and a PKT activity table with distinct payment outcomes. Removed demo terminology from the interface. Kept the payment API, presenter authorization, and telemetry contract.
- Node syntax validation passed. Uploaded the updated server file to the existing Relay App Service and restarted the app.

## Google Sheets payment register

- Added payment references for all outcomes and optional background export to a Payments tab. Live Sheets access and delivery remain pending service account configuration.

## Automatic post-resolution verification

- Added a bounded follow-up to the resolved alert branch. It checks fresh settled payments and normal health before closing the matching open issue and posting verification evidence. It does not measure the original incident MTTR.
- The static workflow contracts passed. Azure accepted the updated workflow deployment and both incident workflows were enabled. Resolved alerts delivered before this update do not automatically start a new run.
- Replayed a previously recorded resolution for issue #4. The new Azure workflow closed it after 10 settled payments, zero failures, and zero queued payments.
- A fresh Azure Resolved notification started the new follow-up for issue #6 without the manual script. GitHub confirmed closure with auto-resolved after 12 settled payments, zero failures, and zero queued payments. Verification was recorded at 12:06:04 UTC on December 11, 2026.
