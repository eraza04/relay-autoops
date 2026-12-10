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
