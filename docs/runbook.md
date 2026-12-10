# Relay AutoOps runbook

## Before the demo

- Confirm the Azure budget alert is enabled and review actual spend.
- Confirm all intended alert rules are enabled and the email action group is verified.
- Confirm the GitHub token secret is valid if incident automation is configured.
- Start the traffic script and confirm it only targets the demo app.
- Reset failures and fallback mode; close old demo incidents.
- Confirm the app `/health` endpoint reports healthy.

## During a simulated gateway incident

1. Trigger `gateway_timeout` through the protected control or dashboard.
2. Generate synthetic payments.
3. Compare app health and gateway dependency telemetry to identify the failing side.
4. If configured, switch on queued fallback; confirm health and payment success recover.
5. Record detection, recovery, and healthy timestamps in UTC and PKT.
6. Capture portal, KQL, email, and issue evidence under `evidence/`.

## Reset

Turn failure mode off, disable fallback, and confirm `/health` is healthy. Do not delete Azure resources during demo cleanup.
