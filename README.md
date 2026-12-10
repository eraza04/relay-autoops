# Relay AutoOps

Relay AutoOps is a pre-production course demo for a fictional Pakistani retail bank. It uses synthetic payment data and a mock gateway to demonstrate early failure detection, incident handling, and estimated payment value at risk. It does not connect to real financial systems.

## Run locally

Use Node.js 24 for the Azure build and Application Insights integration.

```powershell
$env:SIMULATE_FAILURE_SECRET = 'choose-a-local-secret-of-at-least-16-characters'
npm start
```

Open `http://127.0.0.1:8000/`. The dashboard prompts for the same secret to control simulated failures. In another PowerShell window:

```powershell
$env:COUNT = '100'
node scripts/traffic.js
```

All events are synthetic and held in memory. See [app/docs/README.md](app/docs/README.md) for routes.

## Cloud deployment status

Azure files are in `infra/`. The `rg-relay-autoops` resource group and $20 monthly budget alert have been created and verified. `infra/deploy.ps1` checks the budget before deploying app resources; `infra/deploy-alerts.ps1` checks it again before the action group and alert rules.

Azure has the approved B1 plan and web app, Application Insights, Log Analytics workspace, two baseline rules, email action group, five saved searches, and manager workbook. The app upload and live telemetry checks are tracked in `RUNLOG.md`. The Logic App files are scaffolds.

## Demo and report

- Demo sequence: [DEMO.md](DEMO.md)
- Operational steps: [docs/runbook.md](docs/runbook.md)
- Report draft: [REPORT.md](REPORT.md)
- Saved KQL: `queries/` (workspace tables; see `queries/README.md` for Metrics Explorer evidence steps)
- Evidence destination: `evidence/`

Never commit local `.env` files, GitHub tokens, Azure tokens, or connection strings. Teardown stays disabled until grading is finished and the owner explicitly confirms.
