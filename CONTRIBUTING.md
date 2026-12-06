# Contributing / Cómo contribuir

¡Gracias! Thanks for helping. You can write issues and pull requests in
**English or Spanish**.

## Getting started

```bash
npm install
npm test            # backend unit tests + CDK assertions
npm run typecheck
npm run dev -w app  # needs app/public/config.json (copy config.example.json and fill it from a deployed stack)
```

## Where to start

- Issues labelled **good first issue** are small and well described.
- Issues labelled **help wanted** are bigger.
- At our meetups we run contribution workshops: merge a PR and you get an espeto 🐟.

## Rules of the road

- One topic per pull request. Small PRs get merged faster.
- Add or update tests for backend changes (`backend/test/`).
- Code, identifiers and code comments in English, so any group can read them.
  User-facing text goes through `packages/web-common/src/i18n.ts`.
- Nothing specific to one user group in the code: it belongs in
  `groups/<name>/group.json`. If you need a new option, add it to
  `groups/schema.json`, `backend/lib/group-config.ts` and `groups/example`.
- Never commit secrets, AWS account ids or real member data.
- Commits: short imperative subject (`Add QR code to admin panel`).
  [Conventional Commits](https://www.conventionalcommits.org/) welcome, not required.

## Art

Art in `groups/malaga/` is CC BY-NC-SA 4.0, not Apache 2.0. Don't copy it into
code or other groups. By contributing art to a group folder you agree to
release it under that folder's licence.

## Licence of contributions

By submitting a pull request you agree that your contribution is licensed
under the Apache License 2.0 (see section 5 of [LICENSE](LICENSE)).

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).
