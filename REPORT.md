# Relay AutoOps report draft

## 1. Business case

On salary day or before Eid, a payment gateway outage can leave customers unsure whether transfers completed. This demo models earlier detection and a controlled fallback. The project assumption is 500 payments per minute at an average Rs 15,000, giving Rs 7.5M of payment value exposed per failed minute. This is an illustrative exposure estimate, not a measured loss or bank forecast.

## 2. Architecture

Pending cloud deployment. Intended flow: synthetic traffic → Relay demo app → Application Insights and Log Analytics → Azure Monitor alerts → email and optional Logic App/GitHub issue automation → fallback simulation → health verification.

## 3. Baseline evidence

Azure deployed the two required alert rules, their email action group, and five saved workspace queries. Evidence still requires running those queries against demo traffic, capturing Metrics Explorer charts, and recording a fired alert and the received email.

## 4. Business alerts

Pending cloud validation. Intended additional alerts cover payment success below 95%, no payment attempts during the configured demo window, and mock gateway failures above 20%.

## 5. Incident lifecycle and measurements

Pending end-to-end runs. Record three measured MTTD/MTTR runs before making performance claims.

## 6. Lessons and limits

The current app is a local synthetic demo with in-memory event storage. It has not been deployed to Azure, and no bank or payment data is involved. Azure consumption, alert evaluation delays, and automated recovery remain unverified.

## 7. Future work

Complete Azure deployment and baseline evidence; add GitHub incident automation after a repository-scoped token is configured; repeat the failure and recovery test three times; record a backup demo video.
