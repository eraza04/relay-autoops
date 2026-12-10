# Azure infrastructure

The approved `rg-relay-autoops` resource group and $20 monthly budget already exist in East Asia. The budget script uses the documented Consumption Budgets REST API and is safe to rerun for the same budget name.

The approved budget alert is $20 with notifications to the two recipients recorded in `DISCOVERY.md`. Budget alerts warn about spend; they do not stop consumption.

`deploy.ps1` verifies that budget before deploying workspace, Application Insights, F1 App Service, and source ZIP. `deploy-alerts.ps1` separately verifies the same budget and workspace before deploying the action group, alert rules, and workbook. These templates target only this resource group. The required providers have been registered by the subscription owner. App deployment uses a secure parameter for `SIMULATE_FAILURE_SECRET`; never put it in a tracked parameter file.

The owner approved a new failure-control secret. The foundation script generates it in memory with `-GenerateFailureSecret` and sends it directly to Azure Resource Manager as a secure parameter. Run this switch only when provisioning the app. The existing budget, workspace, Application Insights, two baseline rules, and saved searches are in the project group.

The default `deploy-alerts.ps1` run provisions the shared baseline email action group, the two baseline rules, and five saved workspace queries. Use `-IncludeWorkbook` to add the workbook after those resources. The separate `ag-relay-incidents` action group has both the incident opener common-schema webhook and a configurable common-schema email receiver for the business alerts. The business-only `business-alerts.bicep` and `deploy-business-alerts.ps1` path deploys exactly three payment alerts through the separately validated ID and does not include baseline resources. The zero-payments query uses `toscalar(... | count)` with `print` to guarantee a row on empty input; only a live Log Analytics query can validate KQL execution.

`deploy-logicapps.ps1` verifies the same budget, workspace, site ID, and a supplied custom restart-only role definition ID before deploying two disabled Consumption workflows. Both workflow identities receive workspace query access; the recovery identity gets the custom restart-only role assignment only on the explicit App Service site resource. The role definition must pre-exist because creating Azure role definitions is a subscription-scope change outside this project's resource-group boundary. Treat local Logic App parameter files and generated trigger callback URLs as secrets.

The foundation defaults to F1. Use `-UseBasic` only for the approved single Linux B1 instance in East Asia. Azure bills for the allocated B1 plan even when the web app is stopped.
