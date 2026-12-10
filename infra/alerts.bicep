targetScope = 'resourceGroup'

@description('Workspace resource ID used by scheduled query alerts.')
param workspaceResourceId string

@description('Action group short name, maximum 12 characters.')
param actionGroupShortName string = 'relayops'

@description('Primary email contact.')
param alertEmailOne string

@description('Secondary email contact.')
param alertEmailTwo string

param location string = resourceGroup().location
param owner string
param includeBusinessAlerts bool = false
var tags = { project: 'relay-autoops', owner: owner, purpose: 'course-task3' }

resource actionGroup 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: 'ag-relay-autoops'
  location: 'global'
  tags: tags
  properties: {
    groupShortName: actionGroupShortName
    enabled: true
    emailReceivers: [
      { name: 'student-primary', emailAddress: alertEmailOne, useCommonAlertSchema: true }
      { name: 'student-secondary', emailAddress: alertEmailTwo, useCommonAlertSchema: true }
    ]
  }
}

resource serverErrors 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = {
  name: 'alert-http-5xx'
  location: location
  kind: 'LogAlert'
  tags: tags
  properties: {
    displayName: 'Relay HTTP 5xx errors'
    description: 'More than 5 server errors in 5 minutes.'
    enabled: true
    severity: 2
    evaluationFrequency: 'PT1M'
    windowSize: 'PT5M'
    scopes: [workspaceResourceId]
    criteria: {
      allOf: [
        {
          query: 'AppEvents | where TimeGenerated > ago(5m) and Name == "server_error" | where toint(Properties.statusCode) between (500 .. 599)'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 5
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: {
      actionGroups: [actionGroup.id]
      customProperties: {}
    }
  }
}

resource businessSuccess 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = if (includeBusinessAlerts) {
  name: 'alert-payment-success-rate'
  location: location
  kind: 'LogAlert'
  tags: tags
  properties: {
    displayName: 'Relay payment success rate below 95%'
    description: 'Payment success rate fell below the 95% business threshold.'
    enabled: true
    severity: 1
    evaluationFrequency: 'PT1M'
    windowSize: 'PT5M'
    scopes: [workspaceResourceId]
    criteria: {
      allOf: [
        {
          query: 'AppEvents | where TimeGenerated > ago(5m) | where Name in ("payment_success","payment_failed") | summarize successes=countif(Name=="payment_success"), attempts=count() | extend successRate=iff(attempts==0,100.0,100.0*successes/attempts) | where successRate < 95'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: {
      actionGroups: [actionGroup.id]
      customProperties: { cause: 'payment-success-rate' }
    }
  }
}

resource noPayments 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = if (includeBusinessAlerts) {
  name: 'alert-no-payments'
  location: location
  kind: 'LogAlert'
  tags: tags
  properties: {
    displayName: 'Relay has no payment activity'
    description: 'No payment attempts appeared in the last 5 minutes. Configure the demo business window in the query when needed.'
    enabled: true
    severity: 1
    evaluationFrequency: 'PT1M'
    windowSize: 'PT5M'
    scopes: [workspaceResourceId]
    criteria: {
      allOf: [
        {
          query: 'AppEvents | where TimeGenerated > ago(5m) | where Name == "payment_attempt" | summarize attempts=count() | where attempts == 0'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: {
      actionGroups: [actionGroup.id]
      customProperties: { cause: 'no-payments' }
    }
  }
}

resource gatewayFailures 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = if (includeBusinessAlerts) {
  name: 'alert-gateway-failures'
  location: location
  kind: 'LogAlert'
  tags: tags
  properties: {
    displayName: 'Relay payment gateway failure rate above 20%'
    description: 'Gateway errors exceed 20%; check app and mock gateway health separately.'
    enabled: true
    severity: 2
    evaluationFrequency: 'PT1M'
    windowSize: 'PT5M'
    scopes: [workspaceResourceId]
    criteria: {
      allOf: [
        {
          query: 'AppDependencies | where TimeGenerated > ago(5m) | where DependencyType == "mock-gateway" | summarize calls=count(), failures=countif(Success==false) | extend failureRate=iff(calls==0,0.0,100.0*failures/calls) | where failureRate > 20'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: {
      actionGroups: [actionGroup.id]
      customProperties: {
        cause: 'gateway-failure-rate'
        appHealth: 'Check the app health separately from the gateway dependency.'
      }
    }
  }
}

resource slowRequests 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = {
  name: 'alert-response-time'
  location: location
  kind: 'LogAlert'
  tags: tags
  properties: {
    displayName: 'Relay slow server responses'
    description: 'Average server response time exceeds 2 seconds over 5 minutes.'
    enabled: true
    severity: 3
    evaluationFrequency: 'PT1M'
    windowSize: 'PT5M'
    scopes: [workspaceResourceId]
    criteria: {
      allOf: [
        {
          query: 'AppRequests | where TimeGenerated > ago(5m) | summarize averageDurationMs=avg(DurationMs)'
          timeAggregation: 'Average'
          metricMeasureColumn: 'averageDurationMs'
          operator: 'GreaterThan'
          threshold: 2000
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: {
      actionGroups: [actionGroup.id]
      customProperties: {}
    }
  }
}
