# loyalty-card-identity

Member accounts: Cognito user pool (members choose a username and can sign in with it or their email) with the `organizers` group. A service of its own so people's accounts outlive any redeploy of the loyalty card and other services can reuse the same login.

*Service of [ug-platform](../../README.md). Author: Fer ([makinaone](https://github.com/makinaone)).*

| | |
| --- | --- |
| Needs | nothing |
| Publishes (SSM) | `user-pool-id`, `user-pool-arn`, `web-client-id` |
| Events | none |
| Stack | `UgPlatform-<group>-LoyaltyCardIdentity` |

```bash
UG_GROUP=<folder> npm run deploy -w services/loyalty-card-identity
npm test -w services/loyalty-card-identity
```

How the services fit together: [docs/architecture.md](../../docs/architecture.md).
