#!/usr/bin/env node
import { serviceApp } from '@ug-platform/cdk-common';
import { CoreStack } from '../lib/core-stack.js';
import { GithubDeployStack } from '../lib/github-deploy-stack.js';

const { app, group, env, stackId, tag } = serviceApp('platform-core');

const core = new CoreStack(app, stackId, { group, env, description: `ug-platform core for ${group.name}: event bus, budget` });
tag(core);

// Once per AWS account, not per group: lets GitHub Actions deploy this repo with OIDC.
// npx cdk deploy UgPlatformGithubDeploy   (see docs/deploy.md)
const deploy = new GithubDeployStack(app, 'UgPlatformGithubDeploy', {
  env,
  repo: app.node.tryGetContext('githubRepo') ?? 'aws-ug-malaga/ug-platform',
  branch: 'main',
  subjectPrefix: app.node.tryGetContext('githubSubjectPrefix') || undefined,
  existingProviderArn: app.node.tryGetContext('existingOidcProviderArn') || undefined,
});
tag(deploy);
