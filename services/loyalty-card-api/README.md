# loyalty-card-api

Loyalty cards, events, activation windows, stamps and prizes: API Gateway HTTP API with a Cognito JWT authorizer, two Lambdas (member, admin), a DynamoDB single table and the HMAC key for QR and NFC tokens in Secrets Manager. Code in `src/`, stack in `lib/`. Details: [docs/loyalty-card/architecture.md](../../docs/loyalty-card/architecture.md).

*Service of [ug-platform](../../README.md). Author: Fer ([makinaone](https://github.com/makinaone)).*

| | |
| --- | --- |
| Needs | loyalty-card-identity, platform-core (deploy time); loyalty-card-app `url` (run time, for join and NFC links) |
| Publishes (SSM) | `url` |
| Events | publishes `Loyalty Card Joined`, `Stamp Claimed`, `Prize Earned`, `Prize Delivered` (source `ug-platform.loyalty-card`) |
| Stack | `UgPlatform-<group>-LoyaltyCardApi` |

```bash
UG_GROUP=<folder> npm run deploy -w services/loyalty-card-api
npm test -w services/loyalty-card-api
```

How the services fit together: [docs/architecture.md](../../docs/architecture.md).
