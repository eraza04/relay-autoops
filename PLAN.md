# Relay AutoOps: Agent Execution Plan

A hand-off plan for an AI coding agent (for example Claude Code with the Azure CLI logged in) to build, test and document the whole Task 3 project: Azure Monitor alerting plus automated incident management for a bank's payment app.

## 0. Kickoff prompt (paste this first)

> You are the build agent for "Relay AutoOps", a university Cloud Computing project (Azure Monitor and alerts). Read this whole plan before acting. Work phase by phase. Do not skip the guardrails in section 3. After each phase, write a short entry in RUNLOG.md (what you did, commands run, evidence captured, open issues) and stop at every point marked HUMAN CHECKPOINT to ask me. Never guess credentials or subscription details; ask.

## 1. Mission and grading targets

**Baseline (marked out of 15):**

- Azure Monitor and Application Insights enabled on the web app.
- At least 2 alert rules (HTTP 5xx and response time) that send email through an action group.
- Metrics and Logs (Log Analytics, KQL) used to analyse performance.
- At least one alert deliberately triggered and received in the inbox, with screenshots.

**Over and above (up to 35 in total):** the instructor does not care about technical depth. He rewards a convincing real-world use case. So every feature must serve the story below, and the final report must lead with business value, not Azure features.

## 2. The business story

**Company:** a fictional Pakistani retail bank using the existing Relay payment app (fake data only).

**Event:** salary day or the days before Eid. Everyone sends money at once.

**Failure:** the payment or transfer gateway starts timing out. Servers look healthy, but payments fail. In the old way of working, the bank learns about it from angry customers 30 to 45 minutes later.

**What the system does:** detects within minutes, opens an incident ticket with severity and the estimated rupees at risk, attempts automatic recovery, verifies health, and updates and closes the ticket with the outcome and timings.

**Pitch line:** "Before, we find out from customers. After, we know in under 2 minutes, and the system often fixes itself."

**Assumptions to state on a slide (editable, clearly labelled as assumptions):** 500 payments per minute at peak, average payment Rs 15,000, so a failed minute puts roughly Rs 7.5M of payments at risk. Show the formula in the dashboard.

**Real-world motivation (verify dates before using):** recent outages at Pakistani banks and wallets (for example Allied Bank app disruptions in Aug, Oct and Nov 2026, Easypaisa in June 2026) and the Microsoft 365 outage of 12 to 13 Nov 2026.

## 3. Guardrails (the agent must follow these)

1. **One resource group only:** `rg-relay-autoops`. Never read, change or delete anything outside it.
2. **Cost first:** create a budget alert on the resource group before anything else. Use free or basic tiers (App Service B1 or F1 if it works, Logic Apps Consumption, Log Analytics pay-as-you-go with a daily cap of 1 GB). Ask before creating anything that is not on that list.
3. **Everything as code:** use Azure CLI scripts or Bicep in `/infra`, idempotent and re-runnable. No manual portal-only steps unless the plan says so (record those as numbered instructions for the human).
4. **Secrets:** never commit tokens, keys or connection strings. Use app settings, a `.env` that is git-ignored, or Key Vault. Provide `.env.example`.
5. **Fake data only:** no real account numbers, names or emails in the app, logs or screenshots.
6. **Failure switch is safe:** the simulate-failure endpoint requires a secret header and only affects the mock gateway.
7. **No destructive actions without asking:** deleting resources, force pushes, rotating keys.
8. **Tag every resource:** `project=relay-autoops`, `owner=<student>`, `purpose=course-task3`.
9. **Log everything** to RUNLOG.md, and save evidence (screenshots, KQL outputs, alert emails) to `/evidence` with descriptive filenames.
10. **Teardown script** must exist and be tested in a dry-run mode before the end.

## 4. Architecture

```
Customer / traffic script
        |
   Relay web app (Azure App Service)
        |  telemetry: requests, dependencies, custom events
   Application Insights  --->  Log Analytics workspace
        |
   Azure Monitor alert rules (metric + KQL log alerts)
        |
   Action group ---> Email (baseline)
        |
        +---> Logic App "incident-opener" ---> GitHub Issue (severity, impact, link to dashboard)
                     |
                     +---> Logic App "auto-recover" ---> restart / switch to fallback ---> health check
                                   |
                                   +---> update and close GitHub Issue with outcome, MTTD, MTTR
   Azure Workbook dashboard (manager view)
   Optional: Azure Copilot Observability Agent (investigation)
```

## 5. Phases

### Phase 0: Discovery (read-only)

- Inspect the Relay repository: stack, how it is run and deployed, existing endpoints, how payments are processed, whether a mock gateway exists, existing telemetry.
- Confirm `az account show`: subscription, tenant, signed-in user, and which region to use. Check quotas for App Service and Logic Apps.
- Check whether the Azure Copilot Observability Agent (preview) is available for this tenant and region. Record yes or no. Do not build around it.
- Check whether Relay is already deployed and in whose subscription.

**Deliverable:** `DISCOVERY.md` with findings and a list of decisions needed.

**HUMAN CHECKPOINT 1:** confirm the subscription, region, the GitHub repository to use for incidents, and the email address for alerts.

### Phase 1: Foundation

- Create resource group, budget alert (set at 80% of a small limit the human chooses), Log Analytics workspace (daily cap 1 GB), workspace-based Application Insights.
- Deploy Relay to App Service (or connect the existing deployment) with the Application Insights connection string as an app setting.
- Add a `/health` endpoint returning 200 only when the app and mock gateway are healthy.

**Acceptance:** the app is reachable, telemetry for requests appears in Application Insights within 5 minutes, the budget alert exists.

### Phase 2: Instrumentation and the failure switch

- Emit custom events for `payment_attempt`, `payment_success` and `payment_failed`, each with `amount`, `reason` and `dependency` properties.
- Track the mock payment gateway as a dependency so Application Insights records its calls and failures separately from the app's own errors (this gives the "us or them" signal).
- Add a protected `/admin/simulate-failure` endpoint with modes: `gateway_timeout`, `gateway_errors` (a failure rate such as 60%), `app_errors`, and `off`. Add a fallback mode flag that recovery can switch on (for example `PAYMENTS_MODE=fallback`, which queues payments and shows a "payments delayed" banner).
- Write `scripts/traffic.py` (or Node) that simulates customers sending payments at a configurable rate, with fake data.

**Acceptance:** with traffic running, KQL shows success and failure counts, and flipping the switch visibly raises failures.

### Phase 3: Baseline monitoring (the 15 marks)

- Create one action group with the human's email.
- **Alert 1:** HTTP 5xx count above 5 in 5 minutes.
- **Alert 2:** average server response time above 2 seconds over 5 minutes.
- Save at least five KQL queries in the workspace and in `/queries`: failed requests by endpoint, slowest operations, error rate per minute, payment success rate per minute, failed value per minute.
- Use Metrics Explorer to chart request count, failed requests and response time. Capture screenshots.
- Trigger at least one alert and capture the received email.

**Acceptance:** screenshots of both rules, the action group, the KQL results, the fired alert in the portal and the email in the inbox.

### Phase 4: Business alerts

- **Payment success rate** below 95% over 5 minutes (scheduled query alert, severity 1).
- **No payments** for 5 minutes during the "business window" (severity 1; use a configurable window so the demo works at any time).
- **Gateway dependency failure rate** above 20% (severity 2), with the alert text stating whether the app's own servers are healthy.
- Slow responses stay as severity 3 (email only).
- Route severity 1 and 2 to the Logic App webhook as well as email.

**Acceptance:** each rule fires in a test and the common alert schema payload is saved to `/evidence/payloads`.

### Phase 5: AutoOps pipeline (the core of the project)

**Logic App "incident-opener"** (HTTP trigger from the action group, common alert schema):

1. Parse the alert and compute severity, start time and affected metric.
2. Query Log Analytics for failed payment count and total failed amount in the alert window to compute "Rs at risk".
3. De-duplicate: if an open GitHub issue already exists for this alert rule, comment on it instead of creating a new one.
4. Create a GitHub issue using the template below, with labels `incident`, `sev1` (or `sev2`), `auto-opened`.

**Issue template:**

- Title: `[SEV1] Payment success rate 62% (gateway timeouts)`
- Body: detected at (UTC and PKT), alert rule, symptom, suspected cause (app vs dependency), estimated Rs at risk, dashboard link, runbook link, and a checklist: Detected, Diagnosed, Recovery attempted, Health verified, Closed.

**Logic App "auto-recover":**

1. Decide the action by cause: dependency failing leads to switching on fallback mode; app errors lead to restarting the App Service.
2. Perform the action using a managed identity limited to this resource group (no admin keys).
3. Wait, then poll `/health` and re-run the success rate query (for example 3 checks, 30 seconds apart).
4. If healthy: comment on the issue with what was done and the timings, tick the checklist, close the issue, label `auto-resolved`, and compute MTTD (failure start to alert) and MTTR (failure start to healthy).
5. If not healthy after the retries: label `needs-human`, keep the issue open, and send an escalation email.
6. Also handle the alert's "resolved" notification by adding a closing comment.

**GitHub access:** use a fine-grained token limited to the one repository with Issues read and write permission only, stored as a Logic App connection or secret.

**Acceptance:** break the gateway and watch the full chain run unattended, ending in a closed issue with correct timings. Run it three times with consistent results.

### Phase 6: Manager dashboard

An Azure Workbook with tiles for: payments per minute, success rate with the 95% threshold line, failed value (Rs at risk), gateway versus app errors, open incidents, and latest MTTD and MTTR. Put plain-language titles on every tile (a bank manager should understand it).

**Acceptance:** the dashboard visibly changes during a simulated incident and recovers afterwards.

### Phase 7: Observability Agent (optional, time-boxed to 30 minutes)

If Phase 0 found it available, open a fired alert in the portal, use "Investigate", and capture the investigation summary. Note that the agent recommends actions but does not carry them out, so recovery stays in the Logic App. If unavailable, skip it and mention it as future work. Never make the demo depend on it.

### Phase 8: Demo, evidence and report

- **Demo script (about 5 minutes):** (1) healthy dashboard, (2) traffic on, (3) break the gateway, (4) alert email and GitHub issue appear, (5) auto-recovery runs, (6) issue closes with timings, (7) dashboard recovers. Write it as `DEMO.md` with exact commands and expected timings.
- **Pre-demo checklist:** budget check, all rules enabled, token valid, traffic script works, failure switch off, a clean issue list.
- **Backup:** record a full run on video in case the live demo fails.
- **Report outline:** 1) business case and cost of downtime (with assumptions), 2) architecture diagram, 3) baseline evidence, 4) business alerts and why each exists, 5) the incident lifecycle with before-and-after comparison, 6) MTTD and MTTR results from three runs, 7) lessons and limits (honest section), 8) future work.
- **One-page runbook** and a **postmortem template** filled in for the demo incident.

### Phase 9: Handover and teardown

- Final `README.md`: how to run, how to demo, how to tear down.
- Run the teardown script only after the human confirms grading is finished.

## 6. Human checkpoints (the agent must stop and ask)

1. After Phase 0: subscription, region, GitHub repository, alert email.
2. Before any billable resource outside the approved list.
3. When a GitHub token or other secret is needed (tell the human exactly how to create it with minimum permissions).
4. Before the first full end-to-end failure test.
5. Before teardown.

## 7. Repository layout

```
/infra          Bicep or az scripts (idempotent)
/app            Relay app changes (telemetry, /health, failure switch)
/scripts        traffic generator, trigger and reset helpers
/queries        saved KQL files
/logicapps      workflow definitions (JSON) with secrets removed
/workbook       dashboard definition
/evidence       screenshots, alert emails, payloads, run results
RUNLOG.md  DISCOVERY.md  DEMO.md  README.md  REPORT.md
```

## 8. Risks and fallbacks


| Risk                                           | Fallback                                                                                       |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Relay is deployed in a teammate's subscription | Redeploy a copy in the student's subscription, or get Contributor access on one resource group |
| Logic App cannot reach GitHub                  | Use the HTTP action with the REST API and a token, instead of the connector                    |
| Alert evaluation delay makes the demo slow     | Use 1-minute evaluation frequency and short windows during the demo only                       |
| Observability Agent unavailable                | Skip it; it is optional                                                                        |
| Live demo fails                                | Play the recorded backup run                                                                   |
| Costs creep up                                 | Budget alert, daily log cap, teardown script                                                   |


## 9. Definition of done

- Baseline evidence complete (2 rules, action group, KQL, fired alert, inbox email)
- Business alerts fire correctly in tests
- Full chain runs unattended three times: alert, issue, recovery, health check, closed issue
- Dashboard shows the incident and the recovery
- Assumptions for Rs at risk are stated and consistent everywhere
- Demo script rehearsed twice and a backup video recorded
- Report leads with the business case
- No secrets in the repository; teardown tested in dry-run mode