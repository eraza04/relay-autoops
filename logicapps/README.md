# Incident automation templates

The baseline alerts and email action group do not depend on these workflows. These files define the intended incident issue and recovery contract but are not deployed because GitHub access and a repo-scoped token have not been configured.

Create a fine-grained GitHub token for `eraza04/relay-autoops` with **Issues: read and write only**. Store it as a Logic App secret/secure parameter, never in this repository. Keep workflow identity permissions limited to `rg-relay-autoops`.

Before enabling automatic recovery, the first complete end-to-end failure test requires the user's checkpoint approval in `PLAN.md`.
