# Relay demo app

The app is a local-only payment demo. It uses Node.js built-ins and fake payment data. It does not connect to a bank or payment provider.

Run from the repository root in PowerShell:

```powershell
$env:SIMULATE_FAILURE_SECRET = 'replace-with-a-local-demo-secret'
npm start
```

Open `http://127.0.0.1:8000/`. The first protected control prompts for the local secret. The page keeps it in memory until reload or close and sends it only to protected controls in the `X-Simulate-Secret` header.

- `GET /health` reports app and mock gateway health.
- `POST /payments` accepts `{"amount":15000}` and returns a synthetic result.
- `POST /admin/simulate-failure` accepts `gateway_timeout`, `gateway_errors`, `app_errors`, and `off`.
- `POST /admin/fallback` enables or disables the queued-payment fallback simulation.
- `POST /admin/incident-event` accepts only `incident_opened`, `recovery_started`, `recovery_mitigated`, `recovery_completed`, and `incident_closed` events; it derives timestamps and payment counts from server-side events and records fallback mitigation without recovery or closure, and rejects closure before verified settlement. Caller-supplied timing and metrics are ignored. It is protected by the same demo secret and intended for the disabled-by-default Logic App workflows.
- `POST /admin/reset` resets mode and in-memory events.
- `GET /telemetry` returns the in-memory synthetic event list.

All `/admin/*` routes require the matching `X-Simulate-Secret` header. The gateway is a local mock. Do not expose this development server to the public internet.

Generate synthetic traffic from a second terminal:

```powershell
$env:COUNT = '100'
$env:AMOUNT = '15000'
node scripts/traffic.js
```

The traffic script defaults to `http://127.0.0.1:8000`; set `RELAY_URL` only when intentionally targeting another demo instance. Draft Application Insights/Log Analytics queries are in `queries/`.

Use the local helper to control failures without adding the secret to command history:

```powershell
node scripts/control.js timeout
node scripts/control.js fallback
node scripts/control.js reset
```

Set `SIMULATE_FAILURE_SECRET` in the environment before running the control helper.
