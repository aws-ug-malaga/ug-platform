import { App, Tags, type Environment } from 'aws-cdk-lib';
import type { ServiceName } from '@ug-platform/contracts';
import { loadGroupConfig, type GroupConfig } from './group-config.js';

export interface ServiceApp {
  app: App;
  group: GroupConfig;
  /** Folder inside groups/ (UG_GROUP). */
  groupFolder: string;
  env: Environment;
  /** Stack id: UgPlatform-<group>-<Service>, e.g. UgPlatform-malaga-LoyaltyCardApi */
  stackId: string;
  tag: (scope: import('constructs').IConstruct) => void;
}

/** Common setup for a group-scoped service's CDK app (bin/app.ts). */
export function serviceApp(service: ServiceName): ServiceApp {
  const groupFolder = process.env.UG_GROUP ?? 'example';
  const group = loadGroupConfig(groupFolder);
  const app = new App();
  const env = {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: group.aws?.region ?? process.env.CDK_DEFAULT_REGION ?? 'eu-west-1',
  };
  const pascal = service.replace(/(^|-)([a-z])/g, (_m, _d, c: string) => c.toUpperCase());
  const stackId = `UgPlatform-${group.id}-${pascal}`;
  const tag = (scope: import('constructs').IConstruct) => {
    Tags.of(scope).add('project', 'ug-platform');
    Tags.of(scope).add('service', service);
    Tags.of(scope).add('user-group', group.id);
  };
  return { app, group, groupFolder, env, stackId, tag };
}
