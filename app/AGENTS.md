# App rules

- Use the Node.js standard library; do not add runtime dependencies.
- Keep all data fake; the payment gateway is a local mock only.
- Protect failure-control endpoints with `SIMULATE_FAILURE_SECRET` from the environment.
- Keep the documented health, payment, failure simulation, fallback, reset, and telemetry routes working.
- Do not put secrets in source, responses, or logs.
