# loyalty-card-admin

The organisers panel (React + Vite): loyalty cards, events, activation windows, join QR and NFC links, pending prizes. Only users in the `organizers` group can use it. Its hosting is in `infra/`, on its own CloudFront distribution. Locally: `UG_GROUP=malaga npm run dev -w services/loyalty-card-admin` (port 5174).

*Service of [ug-platform](../../README.md). Author: Fer ([makinaone](https://github.com/makinaone)).*

| | |
| --- | --- |
| Needs | loyalty-card-identity, loyalty-card-api (deploy time) |
| Publishes (SSM) | `url` |
| Events | none |
| Stack | `UgPlatform-<group>-LoyaltyCardAdmin` |

```bash
UG_GROUP=<folder> npm run deploy -w services/loyalty-card-admin
npm test -w services/loyalty-card-admin
```

How the services fit together: [docs/architecture.md](../../docs/architecture.md).
