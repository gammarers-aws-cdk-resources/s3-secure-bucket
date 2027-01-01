import { App, Duration, Fn, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { Bucket } from 'aws-cdk-lib/aws-s3';
import { S3SecureBucket, S3SecureBucketType } from '../src';

const SOURCE_BUCKET_ARN = 'arn:aws:s3:::inventory-source-bucket';

describe('S3SecureBucket bucketType=S3_INVENTORY_DESTINATION_BUCKET', () => {
  const app = new App();
  const stack = new Stack(app, 'TestingStack', {
    env: {
      account: '123456789012',
      region: 'us-east-1',
    },
  });

  const bucket = new S3SecureBucket(stack, 'S3SecureBucket', {
    bucketType: S3SecureBucketType.S3_INVENTORY_DESTINATION_BUCKET,
    inventorySourceBucketArns: [SOURCE_BUCKET_ARN, SOURCE_BUCKET_ARN],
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

  it('Should allow S3 Inventory writes from the listed source bucket', () => {
    template.hasResourceProperties('AWS::S3::BucketPolicy', {
      PolicyDocument: Match.objectLike({
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: 'S3InventoryDestinationWrite',
            Effect: 'Allow',
            Action: 's3:PutObject',
            Principal: { Service: 's3.amazonaws.com' },
            Condition: {
              StringEquals: {
                'aws:SourceAccount': '123456789012',
              },
              ArnLike: {
                'aws:SourceArn': [SOURCE_BUCKET_ARN],
              },
            },
          }),
        ]),
      }),
    });
  });

  it('Should expire inventory reports after 90 days', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      LifecycleConfiguration: {
        Rules: [
          Match.objectLike({
            ExpirationInDays: 90,
            Status: 'Enabled',
          }),
        ],
      },
    });
  });

  it('Should match snapshot', () => {
    expect(template.toJSON()).toMatchSnapshot();
  });
});

describe('S3SecureBucket bucketType=S3_INVENTORY_DESTINATION_BUCKET validation', () => {
  it('rejects a missing inventorySourceBucketArns list', () => {
    const stack = new Stack(new App(), 'TestingStack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        bucketType: S3SecureBucketType.S3_INVENTORY_DESTINATION_BUCKET,
      });
    }).toThrow('inventorySourceBucketArns must contain at least one source bucket ARN');
  });

  it('rejects an empty inventorySourceBucketArns list', () => {
    const stack = new Stack(new App(), 'TestingStack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        bucketType: S3SecureBucketType.S3_INVENTORY_DESTINATION_BUCKET,
        inventorySourceBucketArns: [],
      });
    }).toThrow('inventorySourceBucketArns must contain at least one source bucket ARN');
  });

  it('rejects an invalid source bucket ARN', () => {
    const stack = new Stack(new App(), 'TestingStack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        bucketType: S3SecureBucketType.S3_INVENTORY_DESTINATION_BUCKET,
        inventorySourceBucketArns: ['arn:aws:s3:::inventory-source-bucket/prefix'],
      });
    }).toThrow('inventorySourceBucketArns contains an invalid S3 bucket ARN');
  });

  it('accepts an unresolved source bucket ARN token', () => {
    const stack = new Stack(new App(), 'TestingStack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        bucketType: S3SecureBucketType.S3_INVENTORY_DESTINATION_BUCKET,
        inventorySourceBucketArns: [Fn.importValue('InventorySourceBucketArn')],
      });
    }).not.toThrow();
  });

  it('rejects inventorySourceBucketArns on another bucket type', () => {
    const stack = new Stack(new App(), 'TestingStack');
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        inventorySourceBucketArns: [SOURCE_BUCKET_ARN],
      });
    }).toThrow('inventorySourceBucketArns is only supported when bucketType is S3_INVENTORY_DESTINATION_BUCKET');
  });

  it('uses caller lifecycleRules when supplied', () => {
    const stack = new Stack(new App(), 'TestingStack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });
    new S3SecureBucket(stack, 'S3SecureBucket', {
      bucketType: S3SecureBucketType.S3_INVENTORY_DESTINATION_BUCKET,
      inventorySourceBucketArns: [SOURCE_BUCKET_ARN],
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
