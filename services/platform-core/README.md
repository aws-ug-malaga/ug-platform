# platform-core

Shared by every service of a group: the EventBridge bus `ug-platform-<group>` (with a 7-day archive) and the monthly AWS Budgets alarm. Also the GitHub OIDC deploy role, once per account (`npx cdk deploy UgPlatformGithubDeploy`, see [docs/deploy.md](../../docs/deploy.md)).

*Service of [ug-platform](../../README.md). Author: AWS User Group Málaga.*

| | |
| --- | --- |
| Needs | nothing |
| Publishes (SSM) | `event-bus-name`, `event-bus-arn` |
| Events | receives every service's events |
| Stack | `UgPlatform-<group>-PlatformCore` |

```bash
UG_GROUP=<folder> npm run deploy -w services/platform-core
npm test -w services/platform-core
```

How the services fit together: [docs/architecture.md](../../docs/architecture.md).
