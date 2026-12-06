# passport-identity

Member accounts: Cognito user pool (email sign-in) with the `organizers` group. A service of its own so people's accounts outlive any redeploy of the passport and other services can reuse the same login.

*Service of [ug-platform](../../README.md). Author: Fer ([makinaone](https://github.com/makinaone)).*

| | |
| --- | --- |
| Needs | nothing |
| Publishes (SSM) | `user-pool-id`, `user-pool-arn`, `web-client-id` |
| Events | none |
| Stack | `UgPlatform-<group>-PassportIdentity` |

```bash
UG_GROUP=<folder> npm run deploy -w services/passport-identity
npm test -w services/passport-identity
```

How the services fit together: [docs/architecture.md](../../docs/architecture.md).
