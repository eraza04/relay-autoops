# Five-minute demo

This script describes the intended end-to-end demo. Cloud alerting, GitHub automation, screenshots, and the backup recording are pending Azure setup and human-authenticated access; do not present those as completed.

## Local app walkthrough

1. Start the server:

   ```powershell
   $env:SIMULATE_FAILURE_SECRET = 'choose-a-local-secret-of-at-least-16-characters'
   npm start
   ```

2. Open `http://127.0.0.1:8000/` and enter the same local secret in the prompt. Show the healthy dashboard and explain the labelled assumption: 500 payments/min × Rs 15,000 = Rs 7.5M at risk per failed minute.
3. In a second terminal, generate traffic:

   ```powershell
   $env:COUNT = '100'
   node scripts/traffic.js
   ```

4. On the dashboard, select **Gateway timeout**, then send payments. Show failures and degraded gateway health at `/health`.
5. Select **Switch on fallback**, send a payment, and show the queued/delayed result. Clear failures and disable fallback to reset the healthy state.

## Cloud end-to-end demo

To use the dashboard controls without typing a secret, run `powershell -File scripts/open-presenter.ps1` from this project. It opens the dashboard in your default browser with four hours of access to the mock gateway controls. Keep the presenter tab open during the demo.

### Verify an open incident after Azure resolves its alert

For a new Azure Resolved notification, Relay automatically rechecks an open incident for about ten minutes. Leave Relay in normal mode and send fresh payments while the follow-up is active. The workflow checks normal health, at least three settled payments, a settlement rate of at least 95%, and no queued payments or mode changes in the sample before closing the issue. Earlier Resolved notifications are not replayed automatically.

Restore normal mode, send a fresh batch of synthetic payments, and allow time for Application Insights to ingest them. From the project folder, run `./scripts/verify-and-close-incidents.ps1 -IssueNumber 3` to preview eligibility. Add `-Apply` to let the script add its evidence comment and close the issue if verification passes. Replace 3 with the incident number you want to check.

The check requires an open Relay incident with a recorded Azure resolution, normal app and gateway health, at least three fresh settled payments, at least 95% settlement, and no queued payments or control changes in the verification window. This follow-up runs on demand. Its comment reports the observed evidence and leaves the original MTTR unspecified.

1. Open the [Relay dashboard](https://relay-autoops-eraza04-20261210.azurewebsites.net/) and send a synthetic payment in normal mode.
2. Run the approved controlled demo with `powershell -File scripts/cloud-failure-test.ps1 -Minutes 8`. It reads the local ignored settings, sends synthetic payments during a gateway timeout, and restores normal mode when it exits.
3. Show the Azure Monitor alert and the [Relay GitHub issues](https://github.com/eraza04/relay-autoops/issues). The business rules evaluate every five minutes, so allow time for evaluation and log ingestion.
4. Show the dashboard in fallback mode and explain that queued payments await settlement. An issue can stay open for human follow-up after fallback mitigates a gateway incident. Report closure and recovery timing only when the workflow records settled payment verification.
5. Confirm normal health and send another synthetic payment. Save the run output and relevant alert and issue evidence using [the evidence guide](evidence/README.md).
