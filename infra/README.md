# Azure infrastructure

The approved `rg-relay-autoops` resource group and $20 monthly budget already exist in East Asia. The budget script uses the documented Consumption Budgets REST API and is safe to rerun for the same budget name.

The approved budget alert is $20 with notifications to the two recipients recorded in `DISCOVERY.md`. Budget alerts warn about spend; they do not stop consumption.

`deploy.ps1` verifies that budget before deploying workspace, Application Insights, F1 App Service, and source ZIP. `deploy-alerts.ps1` separately verifies the same budget and workspace before deploying the action group, alert rules, and workbook. These templates target only this resource group. The required providers have been registered by the subscription owner. App deployment uses a secure parameter for `SIMULATE_FAILURE_SECRET`; never put it in a tracked parameter file.

The owner approved a new failure-control secret. The foundation script generates it in memory with `-GenerateFailureSecret` and sends it directly to Azure Resource Manager as a secure parameter. Run this switch only when provisioning the app. The existing budget, workspace, Application Insights, two baseline rules, and saved searches are in the project group.

The default `deploy-alerts.ps1` run provisions the shared email action group, the two required alerts, and five saved workspace queries. Use `-IncludeWorkbook` to add the workbook after those resources. The business alert definitions in `alerts.bicep` require the separate `includeBusinessAlerts` opt-in.

The foundation defaults to F1. Use `-UseBasic` only for the approved single Linux B1 instance in East Asia. Azure bills for the allocated B1 plan even when the web app is stopped.
