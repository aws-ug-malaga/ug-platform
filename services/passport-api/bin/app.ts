#!/usr/bin/env node
import { serviceApp } from '@ug-platform/cdk-common';
import { PassportApiStack } from '../lib/passport-api-stack.js';

const { app, group, env, stackId, tag } = serviceApp('passport-api');
tag(new PassportApiStack(app, stackId, { group, env, description: `Passport API for ${group.name} (ug-platform)` }));
