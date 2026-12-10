targetScope = 'resourceGroup'

@description('Only the approved incident action group resource ID is accepted by the guarded deployment script.')
param incidentActionGroupId string
@description('Existing workspace resource ID in rg-relay-autoops.')
param workspaceResourceId string
@description('Project owner tag.')
param owner string
param location string = resourceGroup().location

var tags = { project: 'relay-autoops', owner: owner, purpose: 'course-task3' }
var incidentActions = [ incidentActionGroupId ]

resource paymentSuccess 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = {
  name: 'alert-payment-success-rate'
  location: location
  kind: 'LogAlert'
  tags: tags
  properties: {
    displayName: 'Relay payment success rate below 95%'
    description: 'Payment success rate fell below the 95% business threshold.'
    enabled: true
    severity: 1
    evaluationFrequency: 'PT5M'
    windowSize: 'PT5M'
    scopes: [ workspaceResourceId ]
    criteria: {
      allOf: [
        {
          query: 'AppEvents | where TimeGenerated > ago(5m) | where Name in ("payment_success","payment_failed") | summarize settled=countif(Name=="payment_success" and tostring(Properties.reason)!="queued_fallback"), failed=countif(Name=="payment_failed") | extend attempts=settled+failed | extend successRate=iff(attempts==0,100.0,100.0*settled/attempts) | where successRate < 95'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: { actionGroups: incidentActions, customProperties: { cause: 'payment-success-rate' } }
  }
}

resource noPayments 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = {
  name: 'alert-no-payments'
  location: location
  kind: 'LogAlert'
  tags: tags
  properties: {
    displayName: 'Relay has no payment activity'
    description: 'No payment_attempt events appeared in the last 5 minutes; the scalar count is materialized as a row even when input is empty.'
    enabled: true
    severity: 1
    evaluationFrequency: 'PT5M'
    windowSize: 'PT5M'
    scopes: [ workspaceResourceId ]
    criteria: {
      allOf: [
        {
          query: 'print attempts=toscalar(AppEvents | where TimeGenerated > ago(5m) and Name == "payment_attempt" | count) | where attempts == 0'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: { actionGroups: incidentActions, customProperties: { cause: 'no-payments' } }
  }
}

resource gatewayFailures 'Microsoft.Insights/scheduledQueryRules@2023-12-01' = {
  name: 'alert-gateway-failures'
  location: location
  kind: 'LogAlert'
  tags: tags
  properties: {
    displayName: 'Relay payment gateway failure rate above 20%'
    description: 'Gateway errors exceed 20%; identify app errors separately from dependency errors.'
    enabled: true
    severity: 2
    evaluationFrequency: 'PT5M'
    windowSize: 'PT5M'
    scopes: [ workspaceResourceId ]
    criteria: {
      allOf: [
        {
          query: 'AppEvents | where TimeGenerated > ago(5m) | where tostring(Properties.dependency) == "mock-gateway" | where Name == "payment_failed" or (Name == "payment_success" and tostring(Properties.reason) != "queued_fallback") | summarize calls=count(), failures=countif(Name=="payment_failed") | extend failureRate=iff(calls==0,0.0,100.0*failures/calls) | where failureRate > 20'
          timeAggregation: 'Count'
          operator: 'GreaterThan'
          threshold: 0
          failingPeriods: { numberOfEvaluationPeriods: 1, minFailingPeriodsToAlert: 1 }
        }
      ]
    }
    actions: { actionGroups: incidentActions, customProperties: { cause: 'gateway-failure-rate' } }
  }
}
