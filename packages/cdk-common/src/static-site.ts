import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  Annotations,
  RemovalPolicy,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_s3 as s3,
  aws_s3_deployment as s3deploy,
} from 'aws-cdk-lib';
import { Construct } from 'constructs';

export interface StaticSiteProps {
  /** Built single-page app (vite build output). */
  distDir: string;
  /** Written as /config.json. May contain deploy-time values (SSM, other resources). */
  runtimeConfig: Record<string, unknown>;
  /** groups/<g>/assets, published at /group-assets/. */
  groupAssetsDir?: string;
}

/**
 * A single-page app on S3 + CloudFront: private bucket (Origin Access Control),
 * HTTPS only, SPA routing, /config.json for runtime config and the group's art.
 */
export class StaticSite extends Construct {
  readonly url: string;
  readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: StaticSiteProps) {
    super(scope, id);

    const bucket = new s3.Bucket(this, 'Bucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // SPA routing: anything without a file extension -> /index.html
    const spaRouter = new cloudfront.Function(this, 'SpaRouter', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var r = event.request;
  if (r.uri.indexOf('.') === -1) r.uri = '/index.html';
  return r;
}`),
    });

    this.distribution = new cloudfront.Distribution(this, 'Cdn', {
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
        functionAssociations: [{ function: spaRouter, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
    });
    // TODO(custom domain): ACM certificate (us-east-1) + Route 53 alias.
    this.url = `https://${this.distribution.distributionDomainName}`;

    const app = existsSync(props.distDir)
      ? s3deploy.Source.asset(props.distDir)
      : (Annotations.of(this).addWarning(`${props.distDir} not found. Build the app before deploying.`),
        s3deploy.Source.data('index.html', '<p>Not built yet</p>'));

    new s3deploy.BucketDeployment(this, 'DeployApp', {
      destinationBucket: bucket,
      sources: [app, s3deploy.Source.jsonData('config.json', props.runtimeConfig)],
      exclude: ['group-assets/*'],
      distribution: this.distribution,
      distributionPaths: ['/index.html', '/config.json'],
    });

    if (props.groupAssetsDir && existsSync(props.groupAssetsDir)) {
      new s3deploy.BucketDeployment(this, 'DeployGroupAssets', {
        destinationBucket: bucket,
        destinationKeyPrefix: 'group-assets/',
        sources: [s3deploy.Source.asset(props.groupAssetsDir, { exclude: ['*_layout.json'] })],
      });
    }
  }
}

export function groupAssetsDir(groupFolderPath: string): string {
  return join(groupFolderPath, 'assets');
}
