#!/usr/bin/env node
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serviceApp } from '@ug-platform/cdk-common';
import { WebAppStack } from '../lib/app-stack.js';

const { app, group, groupFolder, env, stackId, tag } = serviceApp('loyalty-card-admin');
const distDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
tag(
  new WebAppStack(app, stackId, {
    group,
    groupFolder,
    env,
    service: 'loyalty-card-admin',
    distDir,
    description: `Organisers panel for ${group.name} (ug-platform)`,
  }),
);
