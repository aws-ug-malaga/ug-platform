# passport-api

Passports, events, activation windows, stamps and prizes: API Gateway HTTP API with a Cognito JWT authorizer, two Lambdas (member, admin), a DynamoDB single table and the HMAC key for QR and NFC tokens in Secrets Manager. Code in `src/`, stack in `lib/`. Details: [docs/passport/architecture.md](../../docs/passport/architecture.md).

*Service of [ug-platform](../../README.md). Author: Fer ([makinaone](https://github.com/makinaone)).*

| | |
| --- | --- |
| Needs | passport-identity, platform-core (deploy time); passport-app `url` (run time, for join and NFC links) |
| Publishes (SSM) | `url` |
| Events | publishes `Passport Joined`, `Stamp Claimed`, `Prize Earned`, `Prize Delivered` (source `ug-platform.passport`) |
| Stack | `UgPlatform-<group>-PassportApi` |

```bash
UG_GROUP=<folder> npm run deploy -w services/passport-api
npm test -w services/passport-api
```

How the services fit together: [docs/architecture.md](../../docs/architecture.md).
