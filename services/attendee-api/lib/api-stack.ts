import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { param } from "@ug-platform/contracts";
import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import * as apigw from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import * as sns from "aws-cdk-lib/aws-sns";


const HERE = path.dirname(fileURLToPath(import.meta.url));

export interface ApiStackProps extends StackProps {
  /** Public site that serves events.json (read by the API, never written). */
  siteUrl: string;
  /** Extra browser origins allowed by CORS (the custom domain). */
  extraOrigins?: string[];
  /** Group id for the parameters this service publishes (default "awsug-malaga", as in groups/malaga/group.json). */
  groupId?: string;
}

/**
 * Attendee API used by the `awsugm` CLI (and later the MCP server):
 * HTTP API -> one Lambda -> one DynamoDB table. Live data expires by TTL.
 */
export class ApiStack extends Stack {
  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const table = new dynamodb.Table(this, "Data", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "expiresAt",
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // Organiser token for `awsugm admin ...`. Read it with: aws secretsmanager get-secret-value
    const adminSecret = new secretsmanager.Secret(this, "AdminToken", {
      description: "Bearer token for AWS UG Málaga API admin routes",
      generateSecretString: { passwordLength: 40, excludePunctuation: true, includeSpace: false },
    });

    // Talk proposals land here; subscribe an email to it by hand (keeps addresses out of the repo).
    const proposals = new sns.Topic(this, "TalkProposals", { displayName: "AWS UG Malaga - propuestas de charla" });

    const fn = new lambda.Function(this, "Api", {
      description: "AWS UG Málaga attendee API",
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      handler: "index.handler",
      code: lambda.Code.fromAsset(path.join(HERE, "../lambda/api"), { exclude: ["test", "test/*", "dev-server.mjs"] }),
      memorySize: 256,
      timeout: Duration.seconds(10),
      logGroup: new logs.LogGroup(this, "ApiLogs", { retention: logs.RetentionDays.ONE_MONTH, removalPolicy: RemovalPolicy.DESTROY }),
      environment: {
        TABLE: table.tableName,
        SITE_URL: props.siteUrl,
        ADMIN_SECRET_ARN: adminSecret.secretArn,
        PROPOSALS_TOPIC_ARN: proposals.topicArn,
        NODE_OPTIONS: "--enable-source-maps",
      },
    });
    table.grantReadWriteData(fn);
    adminSecret.grantRead(fn);
    proposals.grantPublish(fn);

    const api = new apigw.HttpApi(this, "HttpApi", {
      description: "AWS UG Málaga attendee API",
      createDefaultStage: false,
      defaultIntegration: new HttpLambdaIntegration("ApiIntegration", fn),
      corsPreflight: {
        allowOrigins: [props.siteUrl.replace(/\/$/, ""), ...(props.extraOrigins ?? [])],
        allowMethods: [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST],
        allowHeaders: ["content-type", "authorization", "x-attendee-id"],
        maxAge: Duration.hours(1),
      },
    });
    const stage = api.addStage("PublicStage", {
      stageName: "$default",
      autoDeploy: true,
      throttle: { burstLimit: 50, rateLimit: 25 },
    });

    const apiUrl = `${stage.url.replace(/\/$/, "")}/v1`;
    // Published for the other ug-platform services (see packages/contracts).
    new ssm.StringParameter(this, "UrlParam", { parameterName: param(props.groupId ?? "awsug-malaga", "attendee-api", "url"), stringValue: apiUrl });
    new CfnOutput(this, "ApiUrl", { value: apiUrl });
    new CfnOutput(this, "AdminSecretArn", { value: adminSecret.secretArn });
    new CfnOutput(this, "ProposalsTopicArn", { value: proposals.topicArn });
    new CfnOutput(this, "TableName", { value: table.tableName });
  }
}
