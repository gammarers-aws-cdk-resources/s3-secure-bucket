import { App, Duration, Fn, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import { S3SecureBucket, S3SecureBucketType } from '../src';

const WAF_BUCKET_NAME = 'aws-waf-logs-testing';

describe('S3SecureBucket bucketType=WAF_LOG_BUCKET', () => {
  const app = new App();
  const stack = new Stack(app, 'TestingStack', {
    env: {
      account: '123456789012',
      region: 'us-east-1',
    },
  });

  const bucket = new S3SecureBucket(stack, 'S3SecureBucket', {
    bucketType: S3SecureBucketType.WAF_LOG_BUCKET,
    bucketName: WAF_BUCKET_NAME,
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
      BucketName: WAF_BUCKET_NAME,
    });
  });

  it('Should allow AWS WAF log delivery from the stack account and region', () => {
    template.hasResourceProperties('AWS::S3::BucketPolicy', {
      PolicyDocument: Match.objectLike({
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'AWSLogDeliveryAclCheck',
            Effect: 'Allow',
            Action: 's3:GetBucketAcl',
            Principal: { Service: 'delivery.logs.amazonaws.com' },
          }),
          Match.objectLike({
            Sid: 'AWSLogDeliveryWrite',
            Effect: 'Allow',
            Action: 's3:PutObject',
            Principal: { Service: 'delivery.logs.amazonaws.com' },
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

describe('S3SecureBucket bucketType=WAF_LOG_BUCKET validation', () => {
  it('rejects a missing bucketName', () => {
    const stack = new Stack(new App(), 'TestingStack');
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        bucketType: S3SecureBucketType.WAF_LOG_BUCKET,
      });
    }).toThrow('WAF_LOG_BUCKET requires bucketName starting with aws-waf-logs-');
  });

  it('rejects a bucketName without the aws-waf-logs- prefix', () => {
    const stack = new Stack(new App(), 'TestingStack');
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        bucketType: S3SecureBucketType.WAF_LOG_BUCKET,
        bucketName: 'waf-logs-testing',
      });
    }).toThrow('WAF_LOG_BUCKET requires bucketName starting with aws-waf-logs-');
  });

  it('accepts an unresolved bucketName token', () => {
    const stack = new Stack(new App(), 'TestingStack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        bucketType: S3SecureBucketType.WAF_LOG_BUCKET,
        bucketName: Fn.importValue('WafLogBucketName'),
      });
    }).not.toThrow();
  });

  it('uses caller lifecycleRules when supplied', () => {
    const stack = new Stack(new App(), 'TestingStack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });
    new S3SecureBucket(stack, 'S3SecureBucket', {
      bucketType: S3SecureBucketType.WAF_LOG_BUCKET,
      bucketName: WAF_BUCKET_NAME,
      lifecycleRules: [{ expiration: Duration.days(14) }],
    });

    Template.fromStack(stack).hasResourceProperties('AWS::S3::Bucket', {
      LifecycleConfiguration: {
        Rules: [
          Match.objectLike({
            ExpirationInDays: 14,
          }),
        ],
      },
    });
  });
});
