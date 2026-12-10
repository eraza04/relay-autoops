targetScope = 'resourceGroup'

@description('Project owner tag.')
param owner string
@description('List callback URL from relay-incident-opener alertWebhook trigger. Treat it as a secret.')
@secure()
param openerCallbackUrl string
@secure()
@description('Email receiver for Sev1/2 business incident alerts; supplied via ignored parameters.')
param incidentEmail string

resource incidentActionGroup 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: 'ag-relay-incidents'
  location: 'global'
  tags: { project: 'relay-autoops', owner: owner, purpose: 'course-task3' }
  properties: {
    groupShortName: 'relayinc'
    enabled: true
    emailReceivers: [
      { name: 'business-incident-email', emailAddress: incidentEmail, useCommonAlertSchema: true }
    ]
    webhookReceivers: [
      {
        name: 'incident-opener'
        serviceUri: openerCallbackUrl
        useCommonAlertSchema: true
        useAadAuth: false
      }
    ]
  }
}
output actionGroupId string = incidentActionGroup.id
