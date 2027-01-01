import { App, Duration, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import { S3SecureBucket, S3SecureBucketType } from '../src';

describe('S3SecureBucket bucketType=ATHENA_QUERY_RESULTS_BUCKET', () => {
  const app = new App();
  const stack = new Stack(app, 'TestingStack', {
    env: {
      account: '123456789012',
      region: 'us-east-1',
    },
  });

  const bucket = new S3SecureBucket(stack, 'S3SecureBucket', {
    bucketType: S3SecureBucketType.ATHENA_QUERY_RESULTS_BUCKET,
  });

  it('Is Bucket', () => {
    expect(bucket).toBeInstanceOf(Bucket);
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

  it('Should expire query results after 30 days', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      LifecycleConfiguration: {
        Rules: [
          Match.objectLike({
            ExpirationInDays: 30,
            Status: 'Enabled',
          }),
        ],
      },
    });
  });

  it('Should not grant a service principal for query result writes', () => {
    const policyJson = JSON.stringify(template.findResources('AWS::S3::BucketPolicy'));
    expect(policyJson).not.toContain('delivery.logs.amazonaws.com');
    expect(policyJson).not.toContain('athena.amazonaws.com');
  });

  it('Should match snapshot', () => {
    expect(template.toJSON()).toMatchSnapshot();
  });
});

describe('S3SecureBucket bucketType=ATHENA_QUERY_RESULTS_BUCKET overrides', () => {
  it('uses caller lifecycleRules when supplied', () => {
    const stack = new Stack(new App(), 'TestingStack');
    new S3SecureBucket(stack, 'S3SecureBucket', {
      bucketType: S3SecureBucketType.ATHENA_QUERY_RESULTS_BUCKET,
      lifecycleRules: [{ expiration: Duration.days(7) }],
    });

    Template.fromStack(stack).hasResourceProperties('AWS::S3::Bucket', {
      LifecycleConfiguration: {
        Rules: [
          Match.objectLike({
            ExpirationInDays: 7,
          }),
        ],
      },
    });
  });
});
