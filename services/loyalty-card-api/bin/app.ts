#!/usr/bin/env node
import { serviceApp } from '@ug-platform/cdk-common';
import { LoyaltyCardApiStack } from '../lib/loyalty-card-api-stack.js';

const { app, group, env, stackId, tag } = serviceApp('loyalty-card-api');
tag(new LoyaltyCardApiStack(app, stackId, { group, env, description: `Loyalty Card API for ${group.name} (ug-platform)` }));
