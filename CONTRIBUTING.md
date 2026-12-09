# Contributing / Cómo contribuir

¡Gracias! Thanks for helping. You can write issues and pull requests in
**English or Spanish**.

## Getting started

```bash
npm install
npm test            # unit tests + CDK assertions of every service
npm run typecheck
npm run dev -w services/loyalty-card-app  # needs services/loyalty-card-app/public/config.json (copy config.example.json and fill it from a deployed stack)
```

## Services

Each folder in `services/` is a microservice: its own CDK app, its own deploy
workflow, its own data. Services never import each other's code or
CloudFormation exports. They find each other through SSM parameters and talk
through the event bus, both defined in `packages/contracts`. See
[docs/architecture.md](docs/architecture.md), including how to add a service.

## Where to start

- Issues labelled **good first issue** are small and well described.
- Issues labelled **help wanted** are bigger.
- At our meetups we run contribution workshops: merge a PR and you get an espeto 🐟.

## Rules of the road

- One topic per pull request. Small PRs get merged faster.
- Add or update tests for backend changes (`services/*/test/`).
- Code, identifiers and code comments in English, so any group can read them.
  User-facing text goes through `packages/web-common/src/i18n.ts`.
- Nothing specific to one user group in the code: it belongs in
  `groups/<name>/group.json`. If you need a new option, add it to
  `groups/schema.json`, `packages/cdk-common/src/group-config.ts` and `groups/example`.
- Never commit secrets, AWS account ids or real member data.
- Commits: short imperative subject (`Add QR code to admin panel`).
  [Conventional Commits](https://www.conventionalcommits.org/) welcome, not required.

## Art

Art in `groups/malaga/` is CC BY-NC-SA 4.0, not Apache 2.0. Don't copy it into
code or other groups. By contributing art to a group folder you agree to
release it under that folder's licence.

## Licence of contributions

By submitting a pull request you agree that your contribution is licensed
under the licence of the folder you change: MIT for `services/website/` and
`services/attendee-api/` (see their `LICENSE`), Apache License 2.0 for
everything else (see section 5 of [LICENSE](LICENSE)).

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).
