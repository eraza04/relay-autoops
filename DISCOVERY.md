# Relay AutoOps discovery

Date: 2026-12-10

## Repository findings

- The workspace currently contains `PLAN.md` only; no Relay application source, project manifest, deployment configuration, or existing documentation was found.
- Checked sibling project folders under `C:\Users\ezanr\orca\projects`; none was identifiable as the Relay app from its top-level contents. No sibling files were opened or modified.
- The Relay stack, local run and deployment steps, payment flow, mock gateway, and existing telemetry cannot be assessed until the application repository or source is available.
- A new local demo has since been started in `app/` using Node.js built-ins, with a fake payment route, protected failure controls, fallback mode, health endpoint, in-memory events, and dashboard. `scripts/traffic.js` generates fake traffic; `queries/` contains draft KQL for future Application Insights ingestion.
- The app now has optional Application Insights custom-event/request/dependency telemetry. Root `package.json` and lockfile are present. Baseline KQL and alert templates use workspace tables. Bicep templates for foundation, alerts, and workbook compile locally.
- `git remote -v` returned no remote, so no incident GitHub repository can be inferred.

## Azure findings

- Azure CLI is not available in this environment (`az` was not recognized), so subscription, tenant, signed-in identity, region, quotas, existing deployment, and Observability Agent availability remain unverified.
- No Azure CLI executable was found through the current PowerShell command lookup or the standard Azure CLI install directory check.
- User confirmed subscription `Azure for Students` in tenant `Institute of Business Administration` (tenant ID `fee3b916-01c1-4987-a646-e193432b9eaa`) and selected East Asia.
- User-provided read-only inventory shows resource groups `VM1_group` (Canada East) and `NetworkWatcherRG` (East Asia), plus VM `VM1` in `VM1_GROUP` (East Asia). The case discrepancy is preserved as reported. Existing resources are outside project scope and must not be changed.
- Read-only Azure CLI calls from the agent shell confirmed subscription `Azure for Students`, tenant ID `fee3b916-01c1-4987-a646-e193432b9eaa`, and signed-in user `m.raza.29179@khi.iba.edu.pk`. Existing groups and VM match user-provided output.
- East Asia is a valid Azure location. VM quota output showed some regional capacity, but no App Service or Logic Apps quota validation was completed.
- Provider states were `NotRegistered` for `Microsoft.Web`, `Microsoft.Insights`, and `Microsoft.Logic`; no provider registration was performed. `Microsoft.CostManagement` was `Registered`.
- `Microsoft.OperationalInsights` was also `NotRegistered`. App Service F1 is available in East Asia, but the required deployment providers are unregistered. Provider registration changes subscription-level state outside the project's approved resource-group boundary, so it was not performed.
- User later registered `Microsoft.Web`, `Microsoft.Insights`, and `Microsoft.OperationalInsights`; agent read-only verification confirmed all three `Registered` in the approved Azure for Students subscription.
- Created and verified `rg-relay-autoops` in East Asia with tags `project=relay-autoops`, `owner=m.raza.29179@khi.iba.edu.pk`, `purpose=course-task3`. Created and verified `relay-autoops-20-usd`: $20 monthly with actual and forecast 80% email alerts to both agreed recipients. This was the first project resource operation after user approval.
- Azure CLI has a `costmanagement` extension available, but the command group was not installed; no extension was installed and no budget eligibility was confirmed.
- User approved a $20 budget alert threshold and provided alert recipients `m.raza.29179@khi.iba.edu.pk` and `f.siddiqui.29275@khi.iba.edu.pk`.
- User provided the incident repository URL: `https://github.com/eraza04/relay-autoops` (reported private; no GitHub connection was available to verify it).
- App Service F1 availability in East Asia was checked. No app, monitor, or alert resource has been deployed.

## Remaining setup items

1. Resolve the approval for passing the secure failure-control value to the Azure deployment.
2. Verify the deployed app, alerts, workbook, KQL, and email delivery with live evidence.
3. Verify GitHub repository access and obtain a minimum-scope Issues-only token only when the workflow phase needs it.

## Next step

Phase 0 has account, region, identity, budget, provider, and inventory findings. Cloud deployment has not started. The preview attempt was rejected by automatic approval review because it would transmit the failure-control secret as a deployment parameter. No deployment was run after that rejection.
