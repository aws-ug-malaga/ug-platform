# passport-app

The member PWA (React + Vite): join a passport with its QR, claim stamps with NFC, see every passport on a 3D shelf. The app is in `src/`; its hosting (S3 + CloudFront, `/config.json`, the group's art at `/group-assets/`) in `infra/`. Without AWS: `UG_GROUP=malaga npm run dev -w services/passport-app`, then open http://localhost:5173/demo.

*Service of [ug-platform](../../README.md). Author: Fer ([makinaone](https://github.com/makinaone)).*

| | |
| --- | --- |
| Needs | passport-identity, passport-api (deploy time) |
| Publishes (SSM) | `url` |
| Events | none |
| Stack | `UgPlatform-<group>-PassportApp` |

```bash
UG_GROUP=<folder> npm run deploy -w services/passport-app
npm test -w services/passport-app
```

How the services fit together: [docs/architecture.md](../../docs/architecture.md).
