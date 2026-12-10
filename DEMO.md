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

1. Open the [Relay dashboard](https://relay-autoops-eraza04-20261210.azurewebsites.net/) and send a synthetic payment in normal mode.
2. Run the approved controlled demo with `powershell -File scripts/cloud-failure-test.ps1 -Minutes 8`. It reads the local ignored settings, sends synthetic payments during a gateway timeout, and restores normal mode when it exits.
3. Show the Azure Monitor alert and the [Relay GitHub issues](https://github.com/eraza04/relay-autoops/issues). The business rules evaluate every five minutes, so allow time for evaluation and log ingestion.
4. Show the dashboard in fallback mode and explain that queued payments await settlement. An issue can stay open for human follow-up after fallback mitigates a gateway incident. Report closure and recovery timing only when the workflow records settled payment verification.
5. Confirm normal health and send another synthetic payment. Save the run output and relevant alert and issue evidence using [the evidence guide](evidence/README.md).
