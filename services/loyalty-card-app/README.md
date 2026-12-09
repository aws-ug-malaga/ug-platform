# loyalty-card-app

The member PWA (React + Vite): join a loyalty card with its QR, claim stamps with NFC, see every loyalty card on a 3D shelf. The app is in `src/`; its hosting (S3 + CloudFront, `/config.json`, the group's art at `/group-assets/`) in `infra/`. Without AWS: `UG_GROUP=malaga npm run dev -w services/loyalty-card-app`, then open http://localhost:5173/demo.

*Service of [ug-platform](../../README.md). Author: Fer ([makinaone](https://github.com/makinaone)).*

| | |
| --- | --- |
| Needs | loyalty-card-identity, loyalty-card-api (deploy time) |
| Publishes (SSM) | `url` |
| Events | none |
| Stack | `UgPlatform-<group>-LoyaltyCardApp` |

```bash
UG_GROUP=<folder> npm run deploy -w services/loyalty-card-app
npm test -w services/loyalty-card-app
```

How the services fit together: [docs/architecture.md](../../docs/architecture.md).
