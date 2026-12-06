#!/usr/bin/env node
import { App, Tags } from 'aws-cdk-lib';
import { loadGroupConfig } from '../lib/group-config.js';
import { PassportStack } from '../lib/passport-stack.js';

// Which user group to deploy: a folder inside groups/. Default: the neutral example.
const groupFolder = process.env.UG_GROUP ?? 'example';
const group = loadGroupConfig(groupFolder);

const app = new App();
const stack = new PassportStack(app, `Pasaporte-${group.id}`, {
  group,
  groupFolder,
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: group.aws?.region ?? process.env.CDK_DEFAULT_REGION ?? 'eu-west-1',
  },
  description: `Digital stamp passport for ${group.name} (pasaporte-espetos)`,
});

Tags.of(stack).add('project', 'pasaporte-espetos');
Tags.of(stack).add('user-group', group.id);
