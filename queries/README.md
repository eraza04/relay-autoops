# Baseline KQL and metrics

These queries target the Log Analytics workspace attached to Application Insights. Workspace-based Application Insights tables use `AppRequests`, `AppEvents`, and `AppDependencies`.

## Required saved queries

- `failed-requests-by-endpoint.kql`
- `slowest-operations.kql`
- `error-rate-per-minute.kql`
- `payment-success-rate-per-minute.kql`
- `failed-value-per-minute.kql`

Business-alert queries are separate so the required baseline query set stays clear.

## Metrics Explorer evidence

After the app is deployed and traffic is flowing, select the App Service and capture three charts over the demo window:

1. Requests: total requests.
2. HTTP server errors: failed requests / 5xx.
3. Response time: average response time.

Save screenshots under `evidence/` with descriptive names. Use the KQL query results for payment-specific success and value analysis.
