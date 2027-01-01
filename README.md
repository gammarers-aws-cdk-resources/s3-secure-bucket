# S3 Secure Bucket (CDK v2)

[![npm version](https://img.shields.io/npm/v/s3-secure-bucket?style=flat-square)](https://www.npmjs.com/package/s3-secure-bucket)
[![license](https://img.shields.io/npm/l/s3-secure-bucket?style=flat-square)](https://www.npmjs.com/package/s3-secure-bucket)
[![Node.js](https://img.shields.io/node/v/s3-secure-bucket?style=flat-square)](https://www.npmjs.com/package/s3-secure-bucket)
[![build](https://img.shields.io/github/actions/workflow/status/gammarers-aws-cdk-resources/s3-secure-bucket/build.yml?label=build&style=flat-square)](https://github.com/gammarers-aws-cdk-resources/s3-secure-bucket/actions/workflows/build.yml)

[![View on Construct Hub](https://constructs.dev/badge?package=s3-secure-bucket)](https://constructs.dev/packages/s3-secure-bucket)

AWS CDK v2 construct for an Amazon S3 bucket with private access, encryption, and `bucketType` presets for pipeline artifacts, CloudFront origins, access logs, CloudWatch Logs exports, VPC Flow Logs, AWS WAF logs, Athena query results, AWS Config delivery, S3 Inventory destinations, and Object Lock archives. Most types also require HTTPS with TLS 1.2 or higher, and enable versioning. `CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` keeps the bucket policy in another stack.

## Features

- Private access and block public access. The bucket policy denies requests that are not HTTPS and denies TLS below 1.2, except `CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` (those denies are added by `addOriginPolicy` on a policy you create)
- `allowInsecureOverrides` (off by default) applies `removalPolicy`, `publicReadAccess`, `blockPublicAccess`, `enforceSSL`, and `minimumTLSVersion` from props. Omitted fields keep the secure defaults. `CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` rejects `enforceSSL` and `minimumTLSVersion` when the flag is on. `publicReadAccess: true` adds an `s3:GetObject` allow for everyone and needs `blockPublicAccess` with public bucket policies allowed
- **Explicit encryption header** (`denyUnencryptedObjectUploads`, off by default): denies `s3:PutObject` when `x-amz-server-side-encryption` is missing or names an algorithm other than this bucket's (`AES256`, `aws:kms`, or `aws:kms:dsse`). Leave it off for log delivery, Athena query result, and inventory destination buckets; those writers omit the header and use bucket default encryption
- **Default bucket**: KMS-managed encryption (`aws:kms`) unless overridden
- **Log / origin / archive types**: S3-managed encryption (`AES256`) for `ACCESS_LOG_BUCKET`, `CLOUDFRONT_LEGACY_ACCESS_LOG_BUCKET`, `CLOUDFRONT_ORIGIN_BUCKET`, `CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET`, `CLOUD_WATCH_LOG_ARCHIVE_BUCKET`, `VPC_FLOW_LOG_BUCKET`, `WAF_LOG_BUCKET`, `ATHENA_QUERY_RESULTS_BUCKET`, `AWS_CONFIG_DELIVERY_BUCKET`, and `S3_INVENTORY_DESTINATION_BUCKET`
- Versioning on by default (`CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` is unversioned and rejects `versioned: true`); object ownership `BucketOwnerEnforced` by default (`ObjectWriter` for CloudFront legacy access logs)
- `RemovalPolicy.RETAIN` on the bucket (`CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` uses `removalPolicy` from props when you set it; other types do so when `allowInsecureOverrides` is true)
- Optional EventBridge notifications via `eventBridgeEnabled`
- **`bucketType` presets**
  - **`DEFAULT_BUCKET`**: general-purpose secure bucket (KMS-managed encryption by default)
  - **`DEPLOYMENT_PIPELINE_ARTIFACT_BUCKET`**: when the bootstrap qualifier is not the default, grants the CDK deploy role `s3:ListBucket`, `s3:GetBucketVersioning`, and `s3:GetBucketLocation` on the bucket, and `s3:GetObject`, `s3:GetObjectVersion`, `s3:PutObject`, `s3:DeleteObject`, and `s3:AbortMultipartUpload` on objects
  - **`CLOUDFRONT_ORIGIN_BUCKET`**: S3-managed encryption for a CloudFront origin. `S3BucketOrigin.withOriginAccessControl` adds `s3:GetObject` for that distribution. Call `grantCloudFrontRead` only when the distribution cannot update the bucket policy (`cloudfront.amazonaws.com`, conditioned on the distribution ARN)
  - **`CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET`**: S3-managed CloudFront origin that does not create a bucket policy. Create one `AWS::S3::BucketPolicy` in the stack that can see both the bucket and the distribution, then call `addOriginPolicy` with that policy and the distribution ARN string
  - **`ACCESS_LOG_BUCKET`**: `s3:PutObject` for ALB/NLB (`logdelivery.elasticloadbalancing.amazonaws.com` + regional **ELBv2 account** from `aws-cdk-lib/region-info` when known), CloudFront standard logging **v2** (`delivery.logs.amazonaws.com`), and S3 server access logging (`logging.s3.amazonaws.com`). Writers default to `AWSLogs/<stack account>/*`; override with `accessLogDelivery` (`allowedSourceAccountIds` or `organizationId`). Not for legacy `Distribution.logBucket`
  - **`CLOUDFRONT_LEGACY_ACCESS_LOG_BUCKET`**: S3-managed encryption, `LogDeliveryWrite` ACL, and `ObjectWriter` ownership for CloudFront standard logging (**legacy**) via `Distribution.logBucket` / `logFilePrefix`. Delivery uses ACL, not an `AWSLogs/...` bucket policy
  - **`CLOUD_WATCH_LOG_ARCHIVE_BUCKET`**: `s3:GetBucketAcl` and `s3:PutObject` (`bucket-owner-full-control`) for CloudWatch Logs export tasks (`logs.<region>.amazonaws.com`, same-account log groups in the stack Region)
  - **`VPC_FLOW_LOG_BUCKET`**: `delivery.logs.amazonaws.com` `s3:GetBucketAcl` and `s3:PutObject` on `AWSLogs/<stack account>/*`, conditioned on `aws:SourceAccount` and `aws:SourceArn`. Default lifecycle moves objects to infrequent access after 90 days when `lifecycleRules` is omitted
  - **`WAF_LOG_BUCKET`**: same delivery policy as `VPC_FLOW_LOG_BUCKET`. Requires `bucketName` starting with `aws-waf-logs-`
  - **`ATHENA_QUERY_RESULTS_BUCKET`**: S3-managed encryption and no service principal. Default lifecycle expires objects after 30 days when `lifecycleRules` is omitted
  - **`AWS_CONFIG_DELIVERY_BUCKET`**: `config.amazonaws.com` `s3:GetBucketAcl`, `s3:ListBucket`, and `s3:PutObject` on `AWSLogs/<stack account>/Config/*`. Same default lifecycle as `VPC_FLOW_LOG_BUCKET`
  - **`S3_INVENTORY_DESTINATION_BUCKET`**: `s3.amazonaws.com` `s3:PutObject` from `inventorySourceBucketArns`. Default lifecycle expires objects after 90 days when `lifecycleRules` is omitted
  - **`COMPLIANCE_ARCHIVE_BUCKET`**: KMS-managed encryption and Object Lock. Requires `objectLockDefaultRetention`. Rejects `versioned: false` and `objectLockEnabled: false`. MFA Delete cannot be set through CloudFormation; enable it outside the stack if required
- **`accessLogBucketPolicyDependable`** (access-log buckets only): use with `loadBalancer.node.addDependency(...)` so ALB/NLB access-log enablement runs after the bucket policy exists (avoids validation `PutObject` failures)

## How it works

Creating an `S3SecureBucket` applies private access and block public access. Except for `CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET`, it also requires HTTPS at TLS 1.2 or higher, enables versioning, sets `RemovalPolicy.RETAIN`, and keeps any bucket policy as a child of the bucket. `bucketType` selects the encryption default and, for some types, a bucket policy: artifact read and write for the CDK deploy role when the bootstrap qualifier is not the default, CloudFront `s3:GetObject` when you call `grantCloudFrontRead`, log delivery for access logs, CloudWatch Logs export, VPC Flow Logs, AWS WAF logs, AWS Config delivery, or S3 Inventory. Athena query result buckets add no service principal. When `lifecycleRules` is omitted, VPC Flow Logs, AWS WAF logs, and AWS Config delivery transition to infrequent access after 90 days; Athena query results expire after 30 days; S3 Inventory reports expire after 90 days. `COMPLIANCE_ARCHIVE_BUCKET` enables Object Lock and versioning, and requires `objectLockDefaultRetention`. It does not add a default expiration lifecycle. MFA Delete is not available on the CloudFormation bucket resource, so this construct does not enable it. CloudFront legacy access-log buckets rely on ACL (`LogDeliveryWrite`) instead of those resource policies. Load balancers that write access logs should depend on `accessLogBucketPolicyDependable` so the policy exists before AWS validates the log destination.

Set `allowInsecureOverrides` to apply `removalPolicy`, `publicReadAccess`, `blockPublicAccess`, `enforceSSL`, and `minimumTLSVersion` from props. Fields you omit keep the secure defaults. `minimumTLSVersion` is applied only when `enforceSSL` is enabled. `CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` still omits the TLS bucket policy, so `enforceSSL` and `minimumTLSVersion` cannot be set with that flag. `publicReadAccess: true` adds an `s3:GetObject` allow for everyone, including on that type, and requires a `blockPublicAccess` value that allows a public bucket policy.

Set `denyUnencryptedObjectUploads` when uploaders must send `x-amz-server-side-encryption`. Bucket default encryption still encrypts a request that omits the header, so this option is off unless you turn it on. `ACCESS_LOG_BUCKET`, `CLOUDFRONT_LEGACY_ACCESS_LOG_BUCKET`, `CLOUD_WATCH_LOG_ARCHIVE_BUCKET`, `VPC_FLOW_LOG_BUCKET`, `WAF_LOG_BUCKET`, `ATHENA_QUERY_RESULTS_BUCKET`, `AWS_CONFIG_DELIVERY_BUCKET`, and `S3_INVENTORY_DESTINATION_BUCKET` reject it because those writers omit that header.

`CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` leaves the bucket policy out of the bucket stack. A bucket has one policy document, and `AWS::S3::BucketPolicy` replaces that document rather than merging with another policy resource. Create the bucket in the storage stack, the distribution in the ingress stack, and the single bucket policy in an associate stack that references both. Call `addOriginPolicy` with that policy and the distribution ARN string. The construct appends the TLS denies and the CloudFront `s3:GetObject` allow onto that document. When `denyUnencryptedObjectUploads` is set, it also appends the encryption-header denies. It does not take an `IDistribution`, so the storage stack does not reference the distribution.

## Installation

### npm

```bash
npm install s3-secure-bucket
```

### yarn

```bash
yarn add s3-secure-bucket
```

### pnpm

```bash
pnpm add s3-secure-bucket
```

## Usage

### Minimal deployable app

Put this in your CDK app entry, for example `bin/app.ts`. The stack class exists only in this example. This package does not export a stack.

```typescript
import { App, Stack, type StackProps } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { S3SecureBucket } from 's3-secure-bucket';

class S3SecureBucketStack extends Stack {
  constructor(scope: Construct, id: string, props: StackProps) {
    super(scope, id, props);

    new S3SecureBucket(this, 'S3SecureBucket');
  }
}

const app = new App();

new S3SecureBucketStack(app, 'S3SecureBucketStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
});

app.synth();
```

Deploy checklist:

1. Install this package and its peers (`aws-cdk-lib`, `constructs`) in your CDK app.
2. Bootstrap the target account and Region (`npx cdk bootstrap`). The default bucket needs no secret or pre-created resource.
3. From the CDK app: `npx cdk deploy S3SecureBucketStack`

### Default secure bucket

```typescript
import { Stack } from 'aws-cdk-lib';
import { S3SecureBucket } from 's3-secure-bucket';

declare const stack: Stack;

const bucket = new S3SecureBucket(stack, 'S3SecureBucket');
```

### CDK deployment pipeline artifact bucket

When the stack uses a **non-default** CDK bootstrap qualifier, the construct grants the regional `cdk-<qualifier>-deploy-role` `s3:ListBucket`, `s3:GetBucketVersioning`, and `s3:GetBucketLocation` on the bucket, and `s3:GetObject`, `s3:GetObjectVersion`, `s3:PutObject`, `s3:DeleteObject`, and `s3:AbortMultipartUpload` on its objects.

```typescript
import { Stack } from 'aws-cdk-lib';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;

const artifactBucket = new S3SecureBucket(stack, 'ArtifactBucket', {
  bucketType: S3SecureBucketType.DEPLOYMENT_PIPELINE_ARTIFACT_BUCKET,
});
```

### CloudFront origin bucket

The bucket stays private. CloudFront reads objects through origin access control. The bucket policy allows `s3:GetObject` for `cloudfront.amazonaws.com` only when `AWS:SourceArn` is that distribution. Put the origin access control on the distribution origin. The access control ID is not part of the bucket policy.

`origins.S3BucketOrigin.withOriginAccessControl` adds that statement. Do not also call `grantCloudFrontRead` for that distribution.

Call `grantCloudFrontRead` only when the distribution cannot update this bucket policy, for example when the bucket is referenced from another stack. It adds the same `s3:GetObject` statement.

```typescript
import { Stack } from 'aws-cdk-lib';
import { type IDistribution } from 'aws-cdk-lib/aws-cloudfront';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;
declare const distribution: IDistribution;

const originBucket = new S3SecureBucket(stack, 'OriginBucket', {
  bucketType: S3SecureBucketType.CLOUDFRONT_ORIGIN_BUCKET,
});

originBucket.grantCloudFrontRead(distribution);
```

### CloudFront origin with the bucket policy in another stack

Use `CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` when the distribution and the bucket policy cannot live in the bucket's stack. The bucket is private, S3-managed (`AES256`), unversioned, and has no `AWS::S3::BucketPolicy` and no `AccessControl`. `removalPolicy` follows props and defaults to `RemovalPolicy.RETAIN`. `versioned: true`, an encryption value other than `S3_MANAGED`, an `objectOwnership` value other than `BUCKET_OWNER_ENFORCED`, or any `accessControl` value fails at construction. Other `BucketProps`, such as `lifecycleRules`, are passed through. With `allowInsecureOverrides`, `publicReadAccess` and `blockPublicAccess` follow props. `publicReadAccess: true` creates a bucket policy. `enforceSSL` and `minimumTLSVersion` still cannot be set.

Create the `BucketPolicy` yourself and pass the distribution ARN as a string. Assemble that ARN in your stacks (for example from an exported distribution ID). Do not pass the distribution object into this construct.

```typescript
import { Stack } from 'aws-cdk-lib';
import { BucketPolicy } from 'aws-cdk-lib/aws-s3';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const storageStack: Stack;
declare const associateStack: Stack;
declare const distributionArn: string;

const originBucket = new S3SecureBucket(storageStack, 'OriginBucket', {
  bucketType: S3SecureBucketType.CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET,
});

const originPolicy = new BucketPolicy(associateStack, 'OriginBucketPolicy', {
  bucket: originBucket,
});

originBucket.addOriginPolicy(originPolicy, distributionArn);
```

`addOriginPolicy` appends three statements to that policy only: deny `s3:*` when `aws:SecureTransport` is false, deny `s3:*` when `s3:TlsVersion` is below 1.2, and allow `s3:GetObject` for `cloudfront.amazonaws.com` when `AWS:SourceArn` is `distributionArn`.

### Centralized access log bucket (ALB / NLB / CloudFront standard logging v2 / S3)

Use `ACCESS_LOG_BUCKET` for ALB/NLB access logs, CloudFront **standard logging v2**, and S3 server access logging (`AWSLogs/<account>/*`). Do **not** pass this bucket to CloudFront `Distribution.logBucket` (legacy standard logging); use `CLOUDFRONT_LEGACY_ACCESS_LOG_BUCKET` instead.

For `ACCESS_LOG_BUCKET`, the stack **`env.region` must be a concrete region** at synthesis time (not a token) so the regional ELBv2 log-delivery account ID can be resolved when the region is known.

```typescript
import { Stack } from 'aws-cdk-lib';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;

const accessLogBucket = new S3SecureBucket(stack, 'AccessLogBucket', {
  bucketType: S3SecureBucketType.ACCESS_LOG_BUCKET,
});

// After creating your load balancer (e.g. elbv2.ApplicationLoadBalancer), depend on the bucket policy
// so ELB's validation PutObject runs after the policy exists:
// loadBalancer.node.addDependency(accessLogBucket.accessLogBucketPolicyDependable!);
```

To accept logs from other accounts, set **exactly one** of the following on `accessLogDelivery` (the stack account is **not** added automatically):

```typescript
const multiAccountLogBucket = new S3SecureBucket(stack, 'MultiAccountAccessLogBucket', {
  bucketType: S3SecureBucketType.ACCESS_LOG_BUCKET,
  accessLogDelivery: {
    allowedSourceAccountIds: ['111111111111', '222222222222'],
  },
});

const organizationLogBucket = new S3SecureBucket(stack, 'OrganizationAccessLogBucket', {
  bucketType: S3SecureBucketType.ACCESS_LOG_BUCKET,
  accessLogDelivery: {
    organizationId: 'o-xxxxxxxxxx',
  },
});
```

Organization scope uses resource `AWSLogs/*` and `aws:SourceOrgID` on the log-delivery **service** principals. The regional ELBv2 account statement is not organization-conditioned (that principal is not an organization member).

Wire logging on the load balancer using your normal approach (for example L1 attributes or another construct). This library only configures the **bucket** and its **resource policy**.

### CloudFront standard logging (legacy) bucket

Pass the bucket to `Distribution` as `logBucket`, and set `logFilePrefix` to your own prefix (for example `hostname/original-log/`). Keys are **not** under `AWSLogs/<account>/*`. Delivery uses the `LogDeliveryWrite` ACL; this type does not add the `ACCESS_LOG_BUCKET` resource policy.

```typescript
import { Stack } from 'aws-cdk-lib';
import { Distribution, type IOrigin } from 'aws-cdk-lib/aws-cloudfront';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;
declare const origin: IOrigin;

const cloudFrontLegacyLogBucket = new S3SecureBucket(stack, 'CloudFrontLegacyLogBucket', {
  bucketType: S3SecureBucketType.CLOUDFRONT_LEGACY_ACCESS_LOG_BUCKET,
});

new Distribution(stack, 'Distribution', {
  defaultBehavior: { origin },
  logBucket: cloudFrontLegacyLogBucket,
  logFilePrefix: 'hostname/original-log/',
});
```

### CloudWatch Logs export archive bucket

Store log data exported from CloudWatch Logs via [export tasks](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/S3Export.html). The bucket must be in the **same Region** as the log groups you export. Create export tasks with your usual workflow (console, CLI, or API); this library configures the **bucket** and **resource policy** for same-account exports.

```typescript
import { Stack } from 'aws-cdk-lib';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;

const logArchiveBucket = new S3SecureBucket(stack, 'LogArchiveBucket', {
  bucketType: S3SecureBucketType.CLOUD_WATCH_LOG_ARCHIVE_BUCKET,
});
```

For cross-account export, extend the bucket policy with additional `aws:SourceAccount` and `aws:SourceArn` entries per [AWS documentation](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/S3ExportTasks.html).

### VPC Flow Logs bucket

Use `VPC_FLOW_LOG_BUCKET` as the S3 destination for VPC Flow Logs. The construct grants `delivery.logs.amazonaws.com` and scopes writes to `AWSLogs/<stack account>/*`. Create the flow log with your usual workflow; this library configures the **bucket** and **resource policy**.

```typescript
import { Stack } from 'aws-cdk-lib';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;

const vpcFlowLogBucket = new S3SecureBucket(stack, 'VpcFlowLogBucket', {
  bucketType: S3SecureBucketType.VPC_FLOW_LOG_BUCKET,
});
```

### AWS WAF log bucket

AWS WAF requires the destination bucket name to start with `aws-waf-logs-`. Pass that name in `bucketName`. Omitting it, or using another prefix, fails at construction.

```typescript
import { Stack } from 'aws-cdk-lib';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;

const wafLogBucket = new S3SecureBucket(stack, 'WafLogBucket', {
  bucketType: S3SecureBucketType.WAF_LOG_BUCKET,
  bucketName: 'aws-waf-logs-example',
});
```

### Athena query results bucket

Athena writes query results with the caller identity, so this type adds no service principal. Point the workgroup `outputLocation` at this bucket.

```typescript
import { Stack } from 'aws-cdk-lib';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;

const athenaResultsBucket = new S3SecureBucket(stack, 'AthenaResultsBucket', {
  bucketType: S3SecureBucketType.ATHENA_QUERY_RESULTS_BUCKET,
});
```

### AWS Config delivery bucket

Use `AWS_CONFIG_DELIVERY_BUCKET` as the S3 destination for the AWS Config delivery channel in the stack account. Cross-account delivery still needs the configuration recorder role on the bucket policy.

```typescript
import { Stack } from 'aws-cdk-lib';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;

const configDeliveryBucket = new S3SecureBucket(stack, 'ConfigDeliveryBucket', {
  bucketType: S3SecureBucketType.AWS_CONFIG_DELIVERY_BUCKET,
});
```

### S3 Inventory destination bucket

Pass every source bucket ARN in `inventorySourceBucketArns`. The destination and each source bucket must be in the same Region.

```typescript
import { Stack } from 'aws-cdk-lib';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;

const inventoryDestinationBucket = new S3SecureBucket(stack, 'InventoryDestinationBucket', {
  bucketType: S3SecureBucketType.S3_INVENTORY_DESTINATION_BUCKET,
  inventorySourceBucketArns: ['arn:aws:s3:::inventory-source-bucket'],
});
```

### Compliance archive bucket

Use `COMPLIANCE_ARCHIVE_BUCKET` when objects must stay under S3 Object Lock. Pass `objectLockDefaultRetention` with the mode and duration you need. Other bucket types can still set `objectLockEnabled` through inherited `BucketProps`. MFA Delete requires the root user and MFA, and CloudFormation cannot set it; enable it outside this stack if your controls require it.

```typescript
import { Duration, Stack } from 'aws-cdk-lib';
import { ObjectLockRetention } from 'aws-cdk-lib/aws-s3';
import { S3SecureBucket, S3SecureBucketType } from 's3-secure-bucket';

declare const stack: Stack;

const complianceArchiveBucket = new S3SecureBucket(stack, 'ComplianceArchiveBucket', {
  bucketType: S3SecureBucketType.COMPLIANCE_ARCHIVE_BUCKET,
  objectLockDefaultRetention: ObjectLockRetention.compliance(Duration.days(365)),
});
```

## Options

`S3SecureBucket` accepts `S3SecureBucketProps`, which extends [`s3.BucketProps`](https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_s3.BucketProps.html). Standard options such as `bucketName`, `versioned`, `encryption`, `lifecycleRules`, and `eventBridgeEnabled` work alongside the secure defaults. `removalPolicy`, `publicReadAccess`, `blockPublicAccess`, `enforceSSL`, and `minimumTLSVersion` stay at the secure defaults unless `allowInsecureOverrides` is true. `CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` keeps S3-managed encryption, `BUCKET_OWNER_ENFORCED`, and versioning off. It omits `accessControl` and honors `removalPolicy`. `publicReadAccess` and `blockPublicAccess` stay private unless `allowInsecureOverrides` is true. `enforceSSL` and `minimumTLSVersion` stay unset for that type. When `eventBridgeEnabled` is `true`, EventBridge notification is enabled on the bucket.

### Construct props (`S3SecureBucketProps`)

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `bucketType` | `S3SecureBucketType` | `DEFAULT_BUCKET` | Selects encryption defaults and optional resource-policy, ACL, or lifecycle settings. |
| `accessLogDelivery` | `AccessLogDeliveryScope` | stack account only | `ACCESS_LOG_BUCKET` only. Exactly one of `allowedSourceAccountIds` or `organizationId`. |
| `inventorySourceBucketArns` | `string[]` | — | `S3_INVENTORY_DESTINATION_BUCKET` only. At least one source bucket ARN. |
| `denyUnencryptedObjectUploads` | `boolean` | `false` | Requires `x-amz-server-side-encryption` on `s3:PutObject`. Rejected for access-log, legacy CloudFront log, CloudWatch Logs archive, VPC Flow Logs, WAF log, Athena query result, AWS Config delivery, and S3 Inventory destination buckets. On `CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET`, `addOriginPolicy` appends the denies. |
| `allowInsecureOverrides` | `boolean` | `false` | Applies `removalPolicy`, `publicReadAccess`, `blockPublicAccess`, `enforceSSL`, and `minimumTLSVersion` from props. Omitted fields keep the secure defaults. `CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` rejects `enforceSSL` and `minimumTLSVersion` when this is true. `publicReadAccess: true` adds a public `s3:GetObject` allow. |
| *(inherited)* | `s3.BucketProps` | — | Other `Bucket` properties are passed through. The five fields above stay at the secure defaults unless `allowInsecureOverrides` is true. |

### `S3SecureBucketType` values

| Constant | Use case |
| --- | --- |
| `S3SecureBucketType.DEFAULT_BUCKET` | General-purpose secure bucket |
| `S3SecureBucketType.DEPLOYMENT_PIPELINE_ARTIFACT_BUCKET` | CDK pipeline artifact bucket. A non-default bootstrap qualifier grants the deploy role bucket list, location, and versioning, plus object read, write, delete, and multipart abort |
| `S3SecureBucketType.CLOUDFRONT_ORIGIN_BUCKET` | CloudFront origin bucket. `grantCloudFrontRead` adds `s3:GetObject` only when the distribution cannot update the bucket policy. `S3BucketOrigin.withOriginAccessControl` adds that statement itself |
| `S3SecureBucketType.CLOUDFRONT_ORIGIN_EXTERNAL_POLICY_BUCKET` | CloudFront origin with no bucket policy in the bucket stack. `addOriginPolicy` appends TLS and `s3:GetObject` statements to a `BucketPolicy` you create. Pass the distribution ARN as a string |
| `S3SecureBucketType.ACCESS_LOG_BUCKET` | Centralized access logs for ALB/NLB, CloudFront standard logging v2, and S3 server access logging (`AWSLogs/<account>/*` by default; widen with `accessLogDelivery`). Not for legacy `Distribution.logBucket` |
| `S3SecureBucketType.CLOUDFRONT_LEGACY_ACCESS_LOG_BUCKET` | CloudFront standard logging (legacy) destination for `Distribution.logBucket` / `logFilePrefix` (`LogDeliveryWrite` ACL, `ObjectWriter`) |
| `S3SecureBucketType.CLOUD_WATCH_LOG_ARCHIVE_BUCKET` | CloudWatch Logs export archive |
| `S3SecureBucketType.VPC_FLOW_LOG_BUCKET` | VPC Flow Logs destination (`delivery.logs.amazonaws.com`, `AWSLogs/<account>/*`) |
| `S3SecureBucketType.WAF_LOG_BUCKET` | AWS WAF log destination. `bucketName` must start with `aws-waf-logs-` |
| `S3SecureBucketType.ATHENA_QUERY_RESULTS_BUCKET` | Athena query results. No service principal; default expiration 30 days |
| `S3SecureBucketType.AWS_CONFIG_DELIVERY_BUCKET` | AWS Config delivery channel destination (`AWSLogs/<account>/Config/*`) |
| `S3SecureBucketType.S3_INVENTORY_DESTINATION_BUCKET` | S3 Inventory destination. Requires `inventorySourceBucketArns` |
| `S3SecureBucketType.COMPLIANCE_ARCHIVE_BUCKET` | Object Lock archive. Requires `objectLockDefaultRetention`. MFA Delete is not set by this construct |

### Read-only: `accessLogBucketPolicyDependable`

| Property | Type | When set | Description |
| --- | --- | --- | --- |
| `accessLogBucketPolicyDependable` | `IDependable \| undefined` | `bucketType === ACCESS_LOG_BUCKET` | Depend on this from ALB/NLB so access-log configuration waits for the bucket policy resource. |

## API

See [API.md](./API.md).

## Requirements

- Node.js >= 20
- Peer dependencies: `aws-cdk-lib` ^2.232.0, `constructs` ^10.5.1

## License

This project is licensed under the Apache-2.0 License.
