# Project rules

- **Production with real users:** no. This is a pre-production course demo.
- Follow `PLAN.md`: use fake payment data, keep Azure work inside `rg-relay-autoops`, create the resource group budget alert before other resources, and never modify existing Azure resources.
- Keep secrets in environment variables or an ignored local `.env`; never commit credentials or connection strings.
- Build the smallest local Relay demo that supports payment traffic, mock gateway failures, health checks, and telemetry. Do not add speculative features.
- Record each phase and its verification in `RUNLOG.md`. Do not provision cloud resources until budget eligibility and required checkpoint details are confirmed.
