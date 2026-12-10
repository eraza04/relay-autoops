targetScope = 'resourceGroup'

@description('Project owner tag.')
param owner string
param appName string
param siteResourceId string
param siteRestartRoleDefinitionId string
param workspaceName string
param dashboardUrl string
@secure()
param recoveryCallbackUrl string
@secure()
param escalationCallbackUrl string
@secure()
param escalationEmailRecipient string
@secure()
param githubToken string
@secure()
param simulateFailureSecret string

var tags = { project: 'relay-autoops', owner: owner, purpose: 'course-task3' }
var openerTemplate = loadJsonContent('../logicapps/incident-opener.workflow.json')
var recoveryTemplate = loadJsonContent('../logicapps/auto-recover.workflow.json')
resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' existing = { name: workspaceName }
resource site 'Microsoft.Web/sites@2023-12-01' existing = { name: appName }

resource opener 'Microsoft.Logic/workflows@2019-05-01' = {
  name: 'relay-incident-opener'
  location: resourceGroup().location
  tags: tags
  identity: { type: 'SystemAssigned' }
  properties: {
    state: 'Disabled'
    definition: openerTemplate.definition
    parameters: {
      workspaceId: { value: workspace.properties.customerId }
      appUrl: { value: 'https://${site.properties.defaultHostName}' }
      simulateFailureSecret: { value: simulateFailureSecret }
      githubToken: { value: githubToken }
      escalationCallbackUrl: { value: escalationCallbackUrl }
      escalationEmailRecipient: { value: escalationEmailRecipient }
      autoRecoverUrl: { value: recoveryCallbackUrl }
      dashboardUrl: { value: dashboardUrl }
      runbookUrl: { value: 'https://github.com/eraza04/relay-autoops/blob/main/docs/runbook.md' }
    }
  }
}

resource recovery 'Microsoft.Logic/workflows@2019-05-01' = {
  name: 'relay-auto-recover'
  location: resourceGroup().location
  tags: tags
  identity: { type: 'SystemAssigned' }
  properties: {
    state: 'Disabled'
    definition: recoveryTemplate.definition
    parameters: {
      workspaceId: { value: workspace.properties.customerId }
      appName: { value: appName }
      siteResourceId: { value: siteResourceId }
      resourceGroup: { value: resourceGroup().name }
      appUrl: { value: 'https://${site.properties.defaultHostName}' }
      githubToken: { value: githubToken }
      simulateFailureSecret: { value: simulateFailureSecret }
      escalationCallbackUrl: { value: escalationCallbackUrl }
      escalationEmailRecipient: { value: escalationEmailRecipient }
    }
  }
}

// Log Analytics Reader is restricted to the project workspace.
resource logsReader 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(workspace.id, opener.id, 'logs-reader')
  scope: workspace
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '73c42c96-874c-492b-b04d-ab87d138a893')
    principalId: opener.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

resource recoveryLogsReader 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(workspace.id, recovery.id, 'logs-reader')
  scope: workspace
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '73c42c96-874c-492b-b04d-ab87d138a893')
    principalId: recovery.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

// The supplied custom role contains only site read and restart actions; assignment is scoped to this exact site.
resource siteRestartRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(siteResourceId, recovery.id, 'site-restart-only')
  scope: site
  properties: {
    roleDefinitionId: siteRestartRoleDefinitionId
    principalId: recovery.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

output openerName string = opener.name
output recoveryName string = recovery.name
output openerPrincipalId string = opener.identity.principalId
output recoveryPrincipalId string = recovery.identity.principalId
output note string = 'Both workflows are deployed Disabled. Set the recovery callback parameter, validate the configured token/URLs, then enable explicitly.'
