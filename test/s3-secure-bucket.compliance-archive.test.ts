import { App, Duration, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { Bucket, ObjectLockRetention } from 'aws-cdk-lib/aws-s3';
import { S3SecureBucket, S3SecureBucketType } from '../src';

const COMPLIANCE_RETENTION = ObjectLockRetention.compliance(Duration.days(365));

describe('S3SecureBucket bucketType=COMPLIANCE_ARCHIVE_BUCKET', () => {
  const app = new App();
  const stack = new Stack(app, 'TestingStack', {
    env: {
      account: '123456789012',
      region: 'us-east-1',
    },
  });

  const bucket = new S3SecureBucket(stack, 'S3SecureBucket', {
    bucketType: S3SecureBucketType.COMPLIANCE_ARCHIVE_BUCKET,
    objectLockDefaultRetention: COMPLIANCE_RETENTION,
  });

  it('Is Bucket', () => {
    expect(bucket).toBeInstanceOf(Bucket);
  });

  const template = Template.fromStack(stack);

  it('Should have encryption (KMS managed)', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      BucketEncryption: Match.objectEquals({
        ServerSideEncryptionConfiguration: [
          {
            ServerSideEncryptionByDefault: {
              SSEAlgorithm: 'aws:kms',
            },
          },
        ],
      }),
    });
  });

  it('Should enable versioning and Object Lock with the caller retention', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      VersioningConfiguration: {
        Status: 'Enabled',
      },
      ObjectLockEnabled: true,
      ObjectLockConfiguration: {
        ObjectLockEnabled: 'Enabled',
        Rule: {
          DefaultRetention: {
            Days: 365,
            Mode: 'COMPLIANCE',
          },
        },
      },
    });
  });

  it('Should not set a default expiration lifecycle', () => {
    const buckets = template.findResources('AWS::S3::Bucket');
    const bucketResource = Object.values(buckets)[0] as { Properties?: { LifecycleConfiguration?: unknown } };
    expect(bucketResource.Properties?.LifecycleConfiguration).toBeUndefined();
  });

  it('Should match snapshot', () => {
    expect(template.toJSON()).toMatchSnapshot();
  });
});

describe('S3SecureBucket bucketType=COMPLIANCE_ARCHIVE_BUCKET validation', () => {
  it('rejects a missing objectLockDefaultRetention', () => {
    const stack = new Stack(new App(), 'TestingStack');
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        bucketType: S3SecureBucketType.COMPLIANCE_ARCHIVE_BUCKET,
      });
    }).toThrow('COMPLIANCE_ARCHIVE_BUCKET requires objectLockDefaultRetention');
  });

  it('rejects versioned false', () => {
    const stack = new Stack(new App(), 'TestingStack');
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        bucketType: S3SecureBucketType.COMPLIANCE_ARCHIVE_BUCKET,
        objectLockDefaultRetention: COMPLIANCE_RETENTION,
        versioned: false,
      });
    }).toThrow('COMPLIANCE_ARCHIVE_BUCKET requires versioned true');
  });

  it('rejects objectLockEnabled false', () => {
    const stack = new Stack(new App(), 'TestingStack');
    expect(() => {
      new S3SecureBucket(stack, 'S3SecureBucket', {
        bucketType: S3SecureBucketType.COMPLIANCE_ARCHIVE_BUCKET,
        objectLockDefaultRetention: COMPLIANCE_RETENTION,
        objectLockEnabled: false,
      });
    }).toThrow('COMPLIANCE_ARCHIVE_BUCKET requires objectLockEnabled true');
  });

  it('accepts governance retention from the caller', () => {
    const stack = new Stack(new App(), 'TestingStack');
    new S3SecureBucket(stack, 'S3SecureBucket', {
      bucketType: S3SecureBucketType.COMPLIANCE_ARCHIVE_BUCKET,
      objectLockDefaultRetention: ObjectLockRetention.governance(Duration.days(30)),
    });

    Template.fromStack(stack).hasResourceProperties('AWS::S3::Bucket', {
      ObjectLockConfiguration: {
        Rule: {
          DefaultRetention: {
            Days: 30,
            Mode: 'GOVERNANCE',
          },
        },
      },
    });
  });
});
