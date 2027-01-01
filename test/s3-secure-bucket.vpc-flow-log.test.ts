import { App, Duration, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import { S3SecureBucket, S3SecureBucketType } from '../src';

describe('S3SecureBucket bucketType=VPC_FLOW_LOG_BUCKET', () => {
  const app = new App();
  const stack = new Stack(app, 'TestingStack', {
    env: {
      account: '123456789012',
      region: 'us-east-1',
    },
  });

  const bucket = new S3SecureBucket(stack, 'S3SecureBucket', {
    bucketType: S3SecureBucketType.VPC_FLOW_LOG_BUCKET,
  });

  it('Is Bucket', () => {
    expect(bucket).toBeInstanceOf(Bucket);
  });

  it('does not expose accessLogBucketPolicyDependable', () => {
    expect(bucket.accessLogBucketPolicyDependable).toBeUndefined();
  });

  const template = Template.fromStack(stack);

  it('Should have encryption (S3 managed / AES256)', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      BucketEncryption: Match.objectEquals({
        ServerSideEncryptionConfiguration: [
          {
            ServerSideEncryptionByDefault: {
              SSEAlgorithm: 'AES256',
            },
          },
        ],
      }),
    });
  });

  it('Should allow VPC Flow Logs delivery from the stack account and region', () => {
    template.hasResourceProperties('AWS::S3::BucketPolicy', {
      PolicyDocument: Match.objectLike({
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'AWSLogDeliveryAclCheck',
            Effect: 'Allow',
            Action: 's3:GetBucketAcl',
            Principal: { Service: 'delivery.logs.amazonaws.com' },
            Condition: {
              StringEquals: {
                'aws:SourceAccount': '123456789012',
              },
              ArnLike: {
                'aws:SourceArn': 'arn:aws:logs:us-east-1:123456789012:*',
              },
            },
          }),
          Match.objectLike({
            Sid: 'AWSLogDeliveryWrite',
            Effect: 'Allow',
            Action: 's3:PutObject',
            Principal: { Service: 'delivery.logs.amazonaws.com' },
            Condition: {
              StringEquals: {
                'aws:SourceAccount': '123456789012',
              },
              ArnLike: {
                'aws:SourceArn': 'arn:aws:logs:us-east-1:123456789012:*',
              },
            },
          }),
        ]),
      }),
    });
  });

  it('Should transition objects to infrequent access after 90 days', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      LifecycleConfiguration: {
        Rules: Match.arrayWith([
          Match.objectLike({
            Status: 'Enabled',
            Transitions: [
              {
                StorageClass: 'STANDARD_IA',
                TransitionInDays: 90,
              },
            ],
          }),
        ]),
      },
    });
  });

  it('Should match snapshot', () => {
    expect(template.toJSON()).toMatchSnapshot();
  });
});

describe('S3SecureBucket bucketType=VPC_FLOW_LOG_BUCKET overrides', () => {
  it('uses caller lifecycleRules when supplied', () => {
    const stack = new Stack(new App(), 'TestingStack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });
    new S3SecureBucket(stack, 'S3SecureBucket', {
      bucketType: S3SecureBucketType.VPC_FLOW_LOG_BUCKET,
      lifecycleRules: [{ expiration: Duration.days(7) }],
    });

    Template.fromStack(stack).hasResourceProperties('AWS::S3::Bucket', {
      LifecycleConfiguration: {
        Rules: [
          Match.objectLike({
            ExpirationInDays: 7,
            Status: 'Enabled',
          }),
        ],
      },
    });
  });
});
