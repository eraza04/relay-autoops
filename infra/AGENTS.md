# Infrastructure rules

- All Azure deployment must target only `rg-relay-autoops` and East Asia.
- The first resource-group resource must be the approved $20 budget alert.
- Do not execute create/update commands until budget support is confirmed and the owner value is set.
- Use tags `project=relay-autoops`, `owner=<student>`, and `purpose=course-task3` on every resource.
- Never output or commit secrets. Keep deployment scripts idempotent and reviewable.
