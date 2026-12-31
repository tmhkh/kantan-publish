#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { KantanPublishStack } from '../lib/kantanPublishStack';

const app = new cdk.App();

/** 環境に固有の値。リポジトリは公開なので、ソースには書かず、毎回外から渡す */
function required(name: string, env: string): string {
  const value: unknown = app.node.tryGetContext(name) ?? process.env[env];
  if (typeof value !== 'string' || value === '') {
    throw new Error(`${name} を CDK コンテキストまたは ${env} で指定してください`);
  }
  return value;
}

const stack = new KantanPublishStack(app, 'KantanPublishStack', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'ap-northeast-1' },
  domainName: required('domainName', 'DOMAIN_NAME'),
  alertEmail: required('alertEmail', 'ALERT_EMAIL'),
});
cdk.Tags.of(stack).add('name', 'kantan-publish');
