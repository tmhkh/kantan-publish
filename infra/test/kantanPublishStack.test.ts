import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { KantanPublishStack } from '../lib/kantanPublishStack';

interface Statement {
  Effect: string;
  Action: string | string[];
  Resource: unknown;
}

function synth(): Template {
  const lambdaPackagePath = mkdtempSync(join(tmpdir(), 'kantan-publish-'));
  writeFileSync(join(lambdaPackagePath, 'x.py'), '');
  const stack = new KantanPublishStack(new cdk.App(), 'Test', {
    env: { account: '111111111111', region: 'ap-northeast-1' },
    domainName: 'example.com',
    alertEmail: 'alert@example.com',
    lambdaPackagePath,
  });
  cdk.Tags.of(stack).add('name', 'kantan-publish');
  return Template.fromStack(stack);
}

const template = synth();
const properties = (type: string): Record<string, unknown>[] =>
  Object.values(template.findResources(type)).map(
    (resource) => resource.Properties as Record<string, unknown>,
  );

test('API の権限は、自分のテーブル・設定・ログだけに限る', () => {
  const statements = properties('AWS::IAM::Policy').flatMap(
    (policy) => (policy.PolicyDocument as { Statement: Statement[] }).Statement,
  );
  const actions = statements.flatMap((s) => s.Action).sort();
  assert.deepEqual(actions, [
    'dynamodb:DeleteItem',
    'dynamodb:GetItem',
    'dynamodb:PutItem',
    'dynamodb:Query',
    'dynamodb:UpdateItem',
    'logs:CreateLogStream',
    'logs:PutLogEvents',
    'ssm:GetParameter',
  ]);
  for (const statement of statements) {
    assert.equal(statement.Effect, 'Allow');
    assert.ok(![statement.Resource].flat().includes('*'), JSON.stringify(statement));
  }
  for (const role of properties('AWS::IAM::Role')) {
    assert.equal(role.ManagedPolicyArns, undefined);
  }
});

test('API の回数を制限し、だれでも呼べる入口はさらに厳しくする', () => {
  template.resourceCountIs('AWS::ApiGatewayV2::Stage', 1);
  template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
    DefaultRouteSettings: { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 20 },
    RouteSettings: {
      'POST /api/pairings': { ThrottlingRateLimit: 1, ThrottlingBurstLimit: 5 },
    },
  });
  const keys = properties('AWS::ApiGatewayV2::Route').map((route) => route.RouteKey);
  assert.deepEqual(keys.sort(), [
    'DELETE /api/{proxy+}',
    'GET /api/{proxy+}',
    'POST /api/pairings',
    'POST /api/{proxy+}',
  ]);
});

test('断った呼び出しに費用がかからないよう、API のアクセスログは取らない', () => {
  template.hasResourceProperties('AWS::ApiGatewayV2::Stage', { AccessLogSettings: Match.absent() });
});

test('ほかのドメインからの呼び出し（CORS）を許可しない', () => {
  template.hasResourceProperties('AWS::ApiGatewayV2::Api', { CorsConfiguration: Match.absent() });
});

test('ログは 30 日で消す', () => {
  const groups = properties('AWS::Logs::LogGroup');
  assert.equal(groups.length, 1);
  for (const group of groups) assert.equal(group.RetentionInDays, 30);
});

test('データは誤って消えず、消したものは 7 日を超えて残らない', () => {
  template.hasResource('AWS::DynamoDB::Table', {
    DeletionPolicy: 'Retain',
    Properties: {
      TableName: 'kantan-publish',
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      DeletionProtectionEnabled: true,
      TimeToLiveSpecification: { AttributeName: 'expires_at', Enabled: true },
      PointInTimeRecoverySpecification: {
        PointInTimeRecoveryEnabled: true,
        RecoveryPeriodInDays: 7,
      },
    },
  });
});

test('費用が $3 に近づいたら 3 段階で知らせる', () => {
  template.hasResourceProperties('AWS::Budgets::Budget', {
    Budget: {
      BudgetLimit: { Amount: 3, Unit: 'USD' },
      TimeUnit: 'MONTHLY',
      CostFilters: { TagKeyValue: ['user:name$kantan-publish'] },
    },
    NotificationsWithSubscribers: [50, 80, 100].map((Threshold) =>
      Match.objectLike({ Notification: Match.objectLike({ Threshold }) }),
    ),
  });
  template.hasResourceProperties('AWS::SNS::Subscription', { Protocol: 'email' });
});

test('公開用のバケットへの権限も、公開用のバケットもまだない', () => {
  template.resourceCountIs('AWS::S3::Bucket', 0);
});

test('費用を分けるための name タグが付く', () => {
  template.hasResourceProperties('AWS::Lambda::Function', {
    FunctionName: 'kantan-publish-api',
    Tags: [{ Key: 'name', Value: 'kantan-publish' }],
  });
});
