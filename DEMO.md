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

## Cloud end-to-end demo (not yet deployed)

After required providers are registered by the subscription owner, deploy the app, action group and alerts. Generate enough gateway errors for the 5xx or payment success alert, then show the email, issue, recovery, and updated dashboard. Capture actual timing values; don’t claim the under-two-minute pitch until measured. Use [evidence/README.md](evidence/README.md) to name captured files.
