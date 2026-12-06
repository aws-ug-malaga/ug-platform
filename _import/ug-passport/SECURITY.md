# Security policy / Política de seguridad

## Reporting a vulnerability

**Please do not open a public issue.** Report it privately with GitHub's
[private vulnerability reporting](../../security/advisories/new)
("Security" tab → "Report a vulnerability").

Include what you found, how to reproduce it and the impact you expect. We are
volunteers: we aim to reply within 7 days and to fix confirmed issues as soon
as we can. We will credit you in the release notes unless you prefer not.

**Por favor, no abras un issue público.** Avísanos en privado desde la pestaña
"Security" → "Report a vulnerability" de GitHub.

## Scope

In scope: the code in this repository (API, Lambdas, CDK stack, apps).
Especially interesting: forging or replaying QR/NFC tokens, claiming stamps
outside the activation window, reading other members' data, seeing prize
names as a member, and privilege escalation to the `organizers` group.

Out of scope: deployments run by other user groups (contact them), AWS
services themselves (report to [AWS](https://aws.amazon.com/security/vulnerability-reporting/)),
and denial of service.

## Supported versions

Only the latest commit on `main`.
