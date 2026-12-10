# Run log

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
