targetScope = 'resourceGroup'

@description('Student/owner label applied to every project resource.')
param owner string

@description('Globally unique App Service site name.')
param siteName string

@secure()
@description('Secret required by the mock failure-control endpoints.')
param simulateFailureSecret string

@description('Application Insights and App Service region.')
param location string = resourceGroup().location
param appLocation string = location
@allowed([
  'F1'
  'B1'
])
param appSku string = 'F1'

param appInsightsName string = '${siteName}-ai'
param appServicePlanName string = '${siteName}-plan'

var commonTags = {
  project: 'relay-autoops'
  owner: owner
  purpose: 'course-task3'
}

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${siteName}-law'
  location: location
  tags: commonTags
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
    workspaceCapping: { dailyQuotaGb: 1 }
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: appInsightsName
  location: location
  kind: 'web'
  tags: commonTags
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: workspace.id
    IngestionMode: 'LogAnalytics'
  }
}

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: appServicePlanName
  location: appLocation
  kind: 'linux'
  tags: commonTags
  sku: {
    name: appSku
    tier: appSku == 'B1' ? 'Basic' : 'Free'
    size: appSku
    capacity: 1
  }
  properties: {
    reserved: true
  }
}

resource site 'Microsoft.Web/sites@2023-12-01' = {
  name: siteName
  location: appLocation
  kind: 'app,linux'
  tags: commonTags
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'NODE|24-lts'
      appCommandLine: 'npm start'
      alwaysOn: false
      http20Enabled: true
      appSettings: [
        { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsights.properties.ConnectionString }
        { name: 'SIMULATE_FAILURE_SECRET', value: simulateFailureSecret }
        { name: 'HOST', value: '0.0.0.0' }
        { name: 'SCM_DO_BUILD_DURING_DEPLOYMENT', value: 'true' }
      ]
    }
  }
}

output siteUrl string = 'https://${site.properties.defaultHostName}'
