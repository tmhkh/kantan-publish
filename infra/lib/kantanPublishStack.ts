import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';

export interface KantanPublishStackProps extends cdk.StackProps {
  domainName: string;
  /** 費用の通知を受け取るメールアドレス */
  alertEmail: string;
  /** scripts/build-lambda.* の出力。テストで差し替える */
  lambdaPackagePath?: string;
}

const REPO = 'kantan-publish';

/** 親として使える人の sub（カンマ区切り）。値は管理者が登録する */
const ALLOWED_SUB_PARAMETER = `/${REPO}/allowed-sub`;
/** HMAC の鍵（SecureString）。値は管理者が登録する */
const HMAC_KEY_PARAMETER = `/${REPO}/hmac-key`;

/** design.md「費用の歯止め」。引き上げるときは人間が決める */
const API_LIMIT = { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 20 };
const PAIRING_LIMIT = { ThrottlingRateLimit: 1, ThrottlingBurstLimit: 5 };
const MONTHLY_BUDGET_USD = 3;
const BUDGET_ALERT_PERCENT = [50, 80, 100];

/**
 * サーバーの土台。API と、そのデータと、費用の通知。
 *
 *   API Gateway（回数の制限）→ Lambda kantan-publish-api → DynamoDB kantan-publish
 *   AWS Budgets → SNS → メール
 *
 * 公開用のバケットと、それに書ける唯一の Lambda（kantan-publish-release）は、
 * 公開を作るときに足す。kantan-publish-api には、その権限を与えない（P1）。
 */
export class KantanPublishStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: KantanPublishStackProps) {
    super(scope, id, props);

    const table = this.createTable();
    const api = this.createApiFunction(table, props);
    this.createHttpApi(api);
    this.createCostAlerts(props.alertEmail);
  }

  private createTable(): dynamodb.Table {
    return new dynamodb.Table(this, 'Table', {
      tableName: REPO,
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'expires_at',
      // 消した作品がバックアップに残る期間でもあるので、長くしない
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: true,
        recoveryPeriodInDays: 7,
      },
      deletionProtection: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
  }

  private createApiFunction(
    table: dynamodb.Table,
    props: KantanPublishStackProps,
  ): lambda.Function {
    const logGroup = new logs.LogGroup(this, 'ApiLogs', {
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    // 既定のロールは、すべてのロググループに書ける。このアプリのログだけに絞る
    const role = new iam.Role(this, 'ApiRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
    });
    logGroup.grantWrite(role);
    table.grant(
      role,
      'dynamodb:GetItem',
      'dynamodb:PutItem',
      'dynamodb:UpdateItem',
      'dynamodb:DeleteItem',
      'dynamodb:Query',
    );
    role.addToPrincipalPolicy(
      new iam.PolicyStatement({
        actions: ['ssm:GetParameter'],
        resources: [ALLOWED_SUB_PARAMETER, HMAC_KEY_PARAMETER].map((name) =>
          this.formatArn({ service: 'ssm', resource: 'parameter', resourceName: name.slice(1) }),
        ),
      }),
    );

    const parameter = (name: string): string =>
      ssm.StringParameter.valueForStringParameter(this, name);
    return new lambda.Function(this, 'ApiFunction', {
      functionName: `${REPO}-api`,
      runtime: lambda.Runtime.PYTHON_3_12,
      architecture: lambda.Architecture.ARM_64,
      handler: 'app.lambda_handler.handler',
      code: lambda.Code.fromAsset(
        props.lambdaPackagePath ?? path.join(__dirname, '../../backend/.lambda_package'),
      ),
      memorySize: 512,
      timeout: cdk.Duration.seconds(10),
      role,
      logGroup,
      environment: {
        APP_ORIGIN: `https://${REPO}.${props.domainName}`,
        TABLE_NAME: table.tableName,
        COGNITO_USER_POOL_ID: parameter('/auth-platform/user-pool-id'),
        COGNITO_CLIENT_ID: parameter(`/auth-platform/${REPO}-client-id`),
        COGNITO_REGION: this.region,
        ALLOWED_SUB_PARAMETER,
        HMAC_KEY_PARAMETER,
      },
    });
  }

  private createHttpApi(api: lambda.Function): void {
    // 画面と同じドメインから呼ぶので、CORS は許可しない
    const httpApi = new apigwv2.HttpApi(this, 'HttpApi', {
      apiName: `${REPO}-api`,
      createDefaultStage: false,
    });
    const integration = new HttpLambdaIntegration('ApiIntegration', api);
    const { GET, POST, DELETE } = apigwv2.HttpMethod;
    const routes = [
      ...httpApi.addRoutes({ path: '/api/pairings', methods: [POST], integration }),
      ...httpApi.addRoutes({
        path: '/api/{proxy+}',
        methods: [GET, POST, DELETE],
        integration,
      }),
    ];
    // アクセスログは取らない。制限で断った呼び出しは課金されないが、ログに書くと、その分の費用がかかる
    const stage = new apigwv2.CfnStage(this, 'Stage', {
      apiId: httpApi.apiId,
      stageName: '$default',
      autoDeploy: true,
      defaultRouteSettings: {
        throttlingRateLimit: API_LIMIT.ThrottlingRateLimit,
        throttlingBurstLimit: API_LIMIT.ThrottlingBurstLimit,
      },
      // だれでも呼べる入口なので、ほかより厳しくする
      routeSettings: { 'POST /api/pairings': PAIRING_LIMIT },
    });
    // 入口ごとの制限は、その入口ができてからでないと設定できない
    stage.node.addDependency(...routes);
  }

  private createCostAlerts(email: string): void {
    const topic = new sns.Topic(this, 'BudgetAlertTopic', {
      topicName: `${REPO}-budget-alert`,
      enforceSSL: true,
    });
    topic.addSubscription(new subscriptions.EmailSubscription(email));
    const allowBudgets = topic.addToResourcePolicy(
      new iam.PolicyStatement({
        principals: [new iam.ServicePrincipal('budgets.amazonaws.com')],
        actions: ['sns:Publish'],
        resources: [topic.topicArn],
        conditions: { StringEquals: { 'aws:SourceAccount': this.account } },
      }),
    );
    const budget = new budgets.CfnBudget(this, 'Budget', {
      budget: {
        budgetName: `${REPO}-monthly`,
        budgetType: 'COST',
        timeUnit: 'MONTHLY',
        budgetLimit: { amount: MONTHLY_BUDGET_USD, unit: 'USD' },
        costFilters: { TagKeyValue: [`user:name$${REPO}`] },
      },
      notificationsWithSubscribers: BUDGET_ALERT_PERCENT.map((threshold) => ({
        notification: {
          notificationType: 'ACTUAL',
          comparisonOperator: 'GREATER_THAN',
          thresholdType: 'PERCENTAGE',
          threshold,
        },
        subscribers: [{ subscriptionType: 'SNS', address: topic.topicArn }],
      })),
    });
    if (allowBudgets.policyDependable) budget.node.addDependency(allowBudgets.policyDependable);
  }
}
