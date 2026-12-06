import { aws_ssm as ssm } from 'aws-cdk-lib';
import type { Construct } from 'constructs';

/** Publishes a value for other services. */
export function publishParam(scope: Construct, id: string, name: string, value: string, description?: string) {
  return new ssm.StringParameter(scope, id, { parameterName: name, stringValue: value, description });
}

/**
 * Reads a value another service published. Resolved by CloudFormation at deploy
 * time, so the other service must be deployed first (see docs/architecture.md).
 */
export function readParam(scope: Construct, name: string): string {
  return ssm.StringParameter.valueForStringParameter(scope, name);
}
