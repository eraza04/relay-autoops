# First live Relay incident

- Synthetic gateway timeout started at 21:00:29 UTC on December 10, 2026.
- Azure Monitor triggered the payment success alert. The opener created GitHub issue [#1](https://github.com/eraza04/relay-autoops/issues/1) at 21:03:01 UTC, about 2 minutes 32 seconds after the mock failure was enabled.
- The recovery workflow recorded the recovery start and successfully enabled fallback. The live health endpoint reported a degraded mock gateway and fallback payment mode.
- Verification queries failed because KQL could not refer to a newly defined column in the same calculation. The issue stayed open. No verified settlement time or MTTR was measured in this run.
- A direct Log Analytics query using the corrected calculation confirmed that queued and settled counts are reported separately.
- The escalation email relay had already passed its independent delivery check. Inbox delivery was confirmed by the project owner.
The test recorded 30 failed attempts and 140 queued payments, then restored normal health. A separate post-restore batch verified 20 settled synthetic payments.
