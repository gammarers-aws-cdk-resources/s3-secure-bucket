import { ProjenCdkConstructLibrary } from '@gammarers/projen-projects';
const project = new ProjenCdkConstructLibrary({
  cdkVersion: '2.232.0',
  name: 's3-secure-bucket',
  repositoryUrl: 'https://github.com/gammarers-aws-cdk-resources/s3-secure-bucket.git',
  description: 'AWS CDK construct for a secure Amazon S3 bucket with private access, encryption, versioning, and bucketType presets for logs, origins, query results, and Object Lock archives.',
  keywords: [
    'cdk',
    'aws-cdk',
    's3',
    's3-bucket',
    'encryption',
    'access-logs',
    'cloudfront',
    'vpc-flow-logs',
    'waf',
    'athena',
    'aws-config',
    's3-inventory',
    'object-lock',
  ],
  devDeps: [
    '@gammarers/projen-projects@^0.8.0',
  ],
  releaseToNpm: true,
  npmTrustedPublishing: true,
});
project.synth();