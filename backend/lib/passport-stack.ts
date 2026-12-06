import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  Annotations,
  CfnOutput,
  Duration,
  RemovalPolicy,
  Stack,
  type StackProps,
  aws_apigatewayv2 as apigw,
  aws_apigatewayv2_authorizers as authorizers,
  aws_apigatewayv2_integrations as integrations,
  aws_budgets as budgets,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_cognito as cognito,
  aws_dynamodb as dynamodb,
  aws_lambda as lambda,
  aws_lambda_nodejs as nodejs,
  aws_logs as logs,
  aws_s3 as s3,
  aws_s3_deployment as s3deploy,
  aws_secretsmanager as secretsmanager,
} from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { REPO_ROOT, groupDir, publicGroupConfig, type GroupConfig } from './group-config.js';

export interface PassportStackProps extends StackProps {
  group: GroupConfig;
  groupFolder: string;
}

/**
 * Everything one user group needs, in one stack:
 *   Cognito (members + "organizers" group), DynamoDB (single table),
 *   HTTP API + 2 Lambdas, Secrets Manager (token key),
 *   S3 + CloudFront (member app at /, admin panel at /admin, group art at /group-assets).
 */
export class PassportStack extends Stack {
  constructor(scope: Construct, id: string, props: PassportStackProps) {
    super(scope, id, props);
    const { group } = props;
    const retain = group.aws?.retainDataOnDestroy ?? true;
    const dataPolicy = retain ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    // ---------- Data ----------
    const table = new dynamodb.TableV2(this, 'Table', {
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      globalSecondaryIndexes: [
        {
          indexName: 'GSI1',
          partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
        },
      ],
      removalPolicy: dataPolicy,
    });

    // HMAC key for QR and NFC tokens. Generated at deploy time, never in git.
    const tokenSecret = new secretsmanager.Secret(this, 'TokenKey', {
      description: `HMAC key for ${group.name} passport QR/NFC tokens`,
      generateSecretString: { passwordLength: 64, excludePunctuation: true },
      removalPolicy: dataPolicy,
    });

    // ---------- Identity ----------
    const userPool = new cognito.UserPool(this, 'Users', {
      userPoolName: `${group.id}-passport`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: { email: { required: true, mutable: true } },
      passwordPolicy: { minLength: 10, requireSymbols: false },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: dataPolicy,
    });
    new cognito.CfnUserPoolGroup(this, 'Organizers', {
      userPoolId: userPool.userPoolId,
      groupName: 'organizers',
      description: 'Can manage passports, events, activation windows and prizes',
    });
    const client = userPool.addClient('WebClient', {
      authFlows: { userSrp: true },
      preventUserExistenceErrors: true,
    });
    if (group.auth?.google) {
      Annotations.of(this).addWarning(
        'auth.google is true but Google sign-in is not wired yet. See docs/customization.md (good first issue).',
      );
    }

    // ---------- Hosting ----------
    const siteBucket = new s3.Bucket(this, 'Site', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // SPA routing: /admin/* -> /admin/index.html, anything else without a file extension -> /index.html
    const spaRouter = new cloudfront.Function(this, 'SpaRouter', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var r = event.request;
  if (r.uri.indexOf('.') === -1) {
    r.uri = r.uri.indexOf('/admin') === 0 ? '/admin/index.html' : '/index.html';
  }
  return r;
}`),
    });

    const distribution = new cloudfront.Distribution(this, 'Cdn', {
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        functionAssociations: [{ function: spaRouter, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
    });
    // TODO(custom domain): if group.aws.domainName is set, add an ACM certificate (us-east-1) and a Route 53 alias.
    const siteUrl = `https://${distribution.distributionDomainName}`;

    // ---------- API ----------
    const lambdaDefaults: nodejs.NodejsFunctionProps = {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(10),
      logRetention: logs.RetentionDays.ONE_MONTH,
      bundling: { format: nodejs.OutputFormat.ESM, minify: true, sourceMap: true },
      environment: {
        TABLE_NAME: table.tableName,
        TOKEN_SECRET_ARN: tokenSecret.secretArn,
        SITE_URL: siteUrl,
        JOIN_LINK_DAYS: String(group.passport.joinLinkDays ?? 1),
        DEFAULT_SLOTS: String(group.passport.slots),
        DEFAULT_PRIZE_SLOTS: group.passport.prizeSlots.join(','),
        NODE_OPTIONS: '--enable-source-maps',
      },
    };
    const srcDir = join(REPO_ROOT, 'backend', 'src', 'handlers');
    const memberFn = new nodejs.NodejsFunction(this, 'MemberFn', {
      ...lambdaDefaults,
      entry: join(srcDir, 'member.ts'),
    });
    const adminFn = new nodejs.NodejsFunction(this, 'AdminFn', {
      ...lambdaDefaults,
      entry: join(srcDir, 'admin.ts'),
    });
    table.grantReadWriteData(memberFn);
    table.grantReadWriteData(adminFn);
    tokenSecret.grantRead(memberFn);
    tokenSecret.grantRead(adminFn);

    const api = new apigw.HttpApi(this, 'Api', {
      corsPreflight: {
        allowOrigins: [siteUrl, 'http://localhost:5173', 'http://localhost:5174'],
        allowMethods: [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST, apigw.CorsHttpMethod.DELETE],
        allowHeaders: ['authorization', 'content-type'],
        maxAge: Duration.hours(1),
      },
    });
    // Rate limit: enough for an event, too low for a script that spams the API.
    const stage = api.defaultStage?.node.defaultChild as apigw.CfnStage;
    stage.defaultRouteSettings = { throttlingBurstLimit: 50, throttlingRateLimit: 20 };

    const authorizer = new authorizers.HttpUserPoolAuthorizer('Cognito', userPool, {
      userPoolClients: [client],
    });
    const member = new integrations.HttpLambdaIntegration('Member', memberFn);
    const admin = new integrations.HttpLambdaIntegration('Admin', adminFn);
    const route = (method: apigw.HttpMethod, path: string, integration: apigw.HttpRouteIntegration) =>
      api.addRoutes({ path, methods: [method], integration, authorizer });

    route(apigw.HttpMethod.GET, '/me', member);
    route(apigw.HttpMethod.DELETE, '/me', member);
    route(apigw.HttpMethod.POST, '/passports/{id}/join', member);
    route(apigw.HttpMethod.POST, '/stamps/claim', member);

    route(apigw.HttpMethod.GET, '/admin/passports', admin);
    route(apigw.HttpMethod.POST, '/admin/passports', admin);
    route(apigw.HttpMethod.GET, '/admin/passports/{id}/events', admin);
    route(apigw.HttpMethod.POST, '/admin/passports/{id}/events', admin);
    route(apigw.HttpMethod.POST, '/admin/events/{id}/window', admin);
    route(apigw.HttpMethod.GET, '/admin/passports/{id}/join-link', admin);
    route(apigw.HttpMethod.GET, '/admin/events/{id}/tag-link', admin);
    route(apigw.HttpMethod.GET, '/admin/passports/{id}/prizes', admin);
    route(apigw.HttpMethod.POST, '/admin/prizes/deliver', admin);

    // ---------- Upload the apps, the group art and the runtime config ----------
    const runtimeConfig = {
      region: this.region,
      apiUrl: api.apiEndpoint,
      userPoolId: userPool.userPoolId,
      userPoolClientId: client.userPoolClientId,
      group: publicGroupConfig(group),
    };
    const appSource = (name: 'app' | 'admin') => {
      const dist = join(REPO_ROOT, name, 'dist');
      if (existsSync(dist)) return s3deploy.Source.asset(dist);
      Annotations.of(this).addWarning(`${name}/dist not found. Run "npm run build -w ${name}" before deploying.`);
      return s3deploy.Source.data('index.html', `<p>${name} not built yet</p>`);
    };

    new s3deploy.BucketDeployment(this, 'DeployApp', {
      destinationBucket: siteBucket,
      sources: [appSource('app'), s3deploy.Source.jsonData('config.json', runtimeConfig)],
      exclude: ['admin/*', 'group-assets/*'],
      distribution,
      distributionPaths: ['/index.html', '/config.json'],
    });
    new s3deploy.BucketDeployment(this, 'DeployAdmin', {
      destinationBucket: siteBucket,
      destinationKeyPrefix: 'admin/',
      sources: [appSource('admin'), s3deploy.Source.jsonData('config.json', runtimeConfig)],
      distribution,
      distributionPaths: ['/admin/*'],
    });
    const assetsDir = join(groupDir(props.groupFolder), 'assets');
    if (existsSync(assetsDir)) {
      new s3deploy.BucketDeployment(this, 'DeployGroupAssets', {
        destinationBucket: siteBucket,
        destinationKeyPrefix: 'group-assets/',
        sources: [s3deploy.Source.asset(assetsDir, { exclude: ['fuente/**', '*.py'] })],
      });
    }

    // ---------- Cost guard (whole AWS account; use a dedicated account per group) ----------
    if (group.aws?.budgetUsdPerMonth && group.aws.budgetAlertEmail) {
      new budgets.CfnBudget(this, 'Budget', {
        budget: {
          budgetType: 'COST',
          timeUnit: 'MONTHLY',
          budgetLimit: { amount: group.aws.budgetUsdPerMonth, unit: 'USD' },
        },
        notificationsWithSubscribers: [80, 100].map((threshold) => ({
          notification: { notificationType: 'ACTUAL', comparisonOperator: 'GREATER_THAN', threshold },
          subscribers: [{ subscriptionType: 'EMAIL', address: group.aws!.budgetAlertEmail! }],
        })),
      });
    }

    new CfnOutput(this, 'SiteUrl', { value: siteUrl });
    new CfnOutput(this, 'AdminUrl', { value: `${siteUrl}/admin/` });
    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
    new CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: client.userPoolClientId });
    new CfnOutput(this, 'TableName', { value: table.tableName });
  }
}
