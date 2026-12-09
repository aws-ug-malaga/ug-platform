# Deploy

## Prerequisites

- Node.js 22+ and npm
- An AWS account. We recommend a **dedicated account** for the loyalty card (AWS
  Organizations makes it free and easy), so costs and permissions are isolated.
- AWS credentials in your terminal (`aws configure sso` or similar)

## First deploy of the loyalty card

```bash
npm install
npx cdk bootstrap aws://<account-id>/eu-west-1
UG_GROUP=<your-folder> npm run deploy:loyalty-card
```

`deploy:loyalty-card` deploys the five loyalty card services in order: `platform-core`,
`loyalty-card-identity`, `loyalty-card-api`, `loyalty-card-app`, `loyalty-card-admin` (see
[architecture.md](architecture.md#deploy-order-first-time)). Each one is also
deployable alone: `UG_GROUP=<folder> npm run deploy -w services/<name>`.
The URLs are printed as stack outputs (`Url` of loyalty-card-app and loyalty-card-admin)
and stored in SSM under `/ug-platform/<group-id>/`.

## First organiser

1. Open the loyalty-card-app `Url` and sign up with your email.
2. Add yourself to the organisers group:

   ```bash
   aws cognito-idp admin-add-user-to-group \
     --user-pool-id <UserPoolId output of loyalty-card-identity> --username <email> --group-name organizers
   ```

3. Sign out and in again, then open the loyalty-card-admin `Url`.

## Your first loyalty card and event

1. In the admin panel, create a loyalty card (e.g. `espetos-2027`) and name the prizes.
2. Create an event inside it.
3. Get the **NFC tag URL** and write it to your tags (see [nfc.md](loyalty-card/nfc.md)).
4. On the day: get the **join QR link**, print or show it, and press
   **Open window** when the event starts. **Close** it when it ends.

## Deploying from GitHub Actions (optional)

Each service has its own workflow, `.github/workflows/deploy-<service>.yml`,
that runs on pushes to `main` touching that service (or the packages it uses),
through the shared `_deploy-service.yml`. Credentials come from **OIDC**, so no
AWS access keys are stored in GitHub.

1. Create the deploy role once per AWS account:

   ```bash
   cd services/platform-core
   npx cdk deploy UgPlatformGithubDeploy -c githubRepo=<owner>/<repo>   # prints DeployRoleArn
   ```

   If the account already has a GitHub OIDC provider, add
   `-c existingOidcProviderArn=<arn>`. Repositories created from late 2026 use
   immutable OIDC subjects: read yours with
   `gh api repos/<owner>/<repo>/actions/oidc/customization/sub` and pass its
   `sub_claim_prefix` as `-c githubSubjectPrefix=...`. The role can only
   assume the CDK bootstrap roles, from the `main` branch.
2. In the GitHub repo, set the variables `AWS_DEPLOY_ROLE_ARN`, `UG_GROUP`,
   optionally `AWS_REGION` (default `eu-west-1`) and, for the website,
   `DOMAIN_NAME` (Settings → Secrets and variables → Actions → Variables).
3. Bootstrap every region you deploy to (`us-east-1` for website and
   attendee-api, the group's region for the loyalty card).
4. Workflows do nothing until `AWS_DEPLOY_ROLE_ARN` is set, so forks stay green.
   All services deploy to the account of that role.

## Removing it

```bash
UG_GROUP=<folder> npm run destroy:loyalty-card
```

Services are removed in reverse order. By default (`aws.retainDataOnDestroy:
true`) the DynamoDB table, the user pool and the token key are **kept**, so you
never lose members' stamps by accident. To delete them too, set
`retainDataOnDestroy` to `false`, deploy once, then destroy. CloudWatch log
groups and the `cdk bootstrap` stack are also left behind.
