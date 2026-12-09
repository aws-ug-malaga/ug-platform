import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { param, type ServiceName } from '@ug-platform/contracts';
import { StaticSite, groupDir, publicGroupConfig, publishParam, readParam, type GroupConfig } from '@ug-platform/cdk-common';

export interface WebAppStackProps extends StackProps {
  group: GroupConfig;
  groupFolder: string;
  /** loyalty-card-app or loyalty-card-admin */
  service: Extract<ServiceName, 'loyalty-card-app' | 'loyalty-card-admin'>;
  distDir: string;
}

/**
 * Hosting for a loyalty card web app (the member PWA or the organisers' panel).
 * Needs (SSM, deploy time): loyalty-card-identity, loyalty-card-api. Publishes: its URL.
 * The app gets them in /config.json, so one build works for any group.
 */
export class WebAppStack extends Stack {
  constructor(scope: Construct, id: string, props: WebAppStackProps) {
    super(scope, id, props);
    const { group } = props;

    const site = new StaticSite(this, 'Site', {
      distDir: props.distDir,
      groupAssetsDir: `${groupDir(props.groupFolder)}/assets`,
      runtimeConfig: {
        region: this.region,
        apiUrl: readParam(this, param(group.id, 'loyalty-card-api', 'url')),
        userPoolId: readParam(this, param(group.id, 'loyalty-card-identity', 'userPoolId')),
        userPoolClientId: readParam(this, param(group.id, 'loyalty-card-identity', 'webClientId')),
        group: publicGroupConfig(group),
      },
    });

    publishParam(this, 'UrlParam', param(group.id, props.service, 'url'), site.url);
    new CfnOutput(this, 'Url', { value: site.url });
  }
}
