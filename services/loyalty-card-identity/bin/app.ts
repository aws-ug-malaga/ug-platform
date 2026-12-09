#!/usr/bin/env node
import { serviceApp } from '@ug-platform/cdk-common';
import { IdentityStack } from '../lib/identity-stack.js';

const { app, group, env, stackId, tag } = serviceApp('loyalty-card-identity');
tag(new IdentityStack(app, stackId, { group, env, description: `Member accounts for ${group.name} (ug-platform)` }));
