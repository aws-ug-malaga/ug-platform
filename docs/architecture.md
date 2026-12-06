# Platform architecture

ug-platform is one repository with several **independent services**. Each one
lives in `services/<name>/`, has its own CDK app and stack, its own data, its
own tests and its own deploy workflow (`.github/workflows/deploy-<name>.yml`,
triggered only when its files change). A service can be deployed, rolled back
or destroyed without touching the others.

```
                         ┌─────────────── platform-core ───────────────┐
                         │  EventBridge bus ug-platform-<group>, budget │
                         └───────▲──────────────────────────────────────┘
                                 │ events (Passport Joined, Stamp Claimed, Prize Earned, Prize Delivered)
 passport-app ──┐                │
 (member PWA)   ├── HTTPS ──▶ passport-api ──▶ DynamoDB, Secrets Manager
 passport-admin ┘    JWT          │
 (organisers)        ▲            │ JWT authorizer
                     └──────── passport-identity (Cognito)

 website (static site, Meetup sync, contact form) ──▶ attendee-api (awsugm CLI)
```

| Service | What | Stack | Region |
| --- | --- | --- | --- |
| `platform-core` | Event bus and cost alarm for a group; GitHub OIDC deploy role (once per account) | `UgPlatform-<group>-PlatformCore`, `UgPlatformGithubDeploy` | group's |
| `passport-identity` | Member accounts (Cognito user pool, `organizers` group) | `UgPlatform-<group>-PassportIdentity` | group's |
| `passport-api` | Passports, events, stamps, prizes (HTTP API, 2 Lambdas, DynamoDB) | `UgPlatform-<group>-PassportApi` | group's |
| `passport-app` | Member PWA with the 3D passport (S3 + CloudFront) | `UgPlatform-<group>-PassportApp` | group's |
| `passport-admin` | Organisers panel (S3 + CloudFront) | `UgPlatform-<group>-PassportAdmin` | group's |
| `website` | Public website of AWS UG Málaga (static page, Meetup sync, contact form) | `AwsUgMalagaSite` | us-east-1 |
| `attendee-api` | API for the `awsugm` CLI: meetups, live Q&A, raffles, talk proposals | `AwsUgMalagaApi` | us-east-1 |

`<group>` is the `id` in `groups/<folder>/group.json` (Málaga: `awsug-malaga`),
chosen with `UG_GROUP=<folder>`. `website` and `attendee-api` are Málaga's own and
keep the stack names they had in their original repository.

## Rules between services

1. **No shared code at run time except `packages/contracts`.** Services don't
   import each other. `packages/cdk-common` (infrastructure helpers) and
   `packages/web-common` (browser code for the two passport apps) are libraries,
   not services.
2. **Find each other through SSM Parameter Store**, never through
   CloudFormation exports (exports lock stacks together and block updates).
   Names: `/ug-platform/<group>/<service>/<key>`, defined in
   `packages/contracts`. A service writes its own parameters and reads others'
   with `readParam()` at deploy time.
3. **Tell others what happened through the event bus.** Publishing is best
   effort and never fails a member's request. Nobody has to listen: a new
   service subscribes with an EventBridge rule on the bus, without changes to
   the publisher. Events never carry emails or prize names.
4. **Calls between services go over HTTPS** to the URL published in SSM, like
   any other client. Avoid synchronous chains: prefer events.
5. **Each service owns its data.** No service reads another's table.

## Deploy order (first time)

Parameters must exist before a stack that reads them is deployed:

1. `platform-core`
2. `passport-identity`
3. `passport-api`
4. `passport-app` and `passport-admin` (any order)

`passport-api` reads `passport-app`'s URL at **run time** (for join and NFC
links), so there is no cycle. After the first time, deploy any service alone.
`website` and `attendee-api` don't depend on the passport services.

## Adding a service

1. `services/<name>/` with `package.json` (`typecheck`, `test`, `deploy`),
   `cdk.json`, `bin/app.ts` using `serviceApp('<name>')` from
   `@ug-platform/cdk-common`, and tests.
2. Add the name to `ServiceName` and its parameters to `PARAMS` in
   `packages/contracts`. New events go in `PassportEvents` (or a new map with
   its own `EVENT_SOURCE`).
3. Copy a `.github/workflows/deploy-<service>.yml` and change the name and paths.
4. Add it to the synth step of `.github/workflows/ci.yml` and to the table above.

Ideas that fit: a Meetup → passport bridge (open the activation window when a
meetup starts), an email service listening to `Prize Earned`, an MCP server on
top of `attendee-api`.
