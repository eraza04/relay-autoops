# Evidence capture checklist

Save only synthetic demo evidence here. Never include access tokens, connection strings, private account details, or real payment data.

- `01-resource-group-budget.png`
- `02-action-group.png`
- `03-alert-rules.png`
- `04-kql-*.png`
- `05-metrics-explorer.png`
- `06-fired-alert.png`
- `07-alert-email.png` (redact unrelated inbox content)
- `08-dashboard-healthy.png`
- `09-dashboard-incident.png`
- `10-incident-recovery.png`
- `payloads/` for common alert schema examples without secrets
- `runs/` for measured MTTD/MTTR outcomes

Current status: [live baseline query results](04-baseline-kql-results.json) are available. The approved demo generated HTTP 502 responses and returned to HTTP 200 afterward. Capture the rule, charts, and inbox screenshots as they become available.
