targetScope = 'resourceGroup'

param workspaceResourceId string
param owner string
param workbookName string = guid(resourceGroup().id, 'relay-autoops-manager-dashboard')

var tags = {
  project: 'relay-autoops'
  owner: owner
  purpose: 'course-task3'
}

resource managerWorkbook 'Microsoft.Insights/workbooks@2022-04-01' = {
  name: workbookName
  location: resourceGroup().location
  kind: 'shared'
  tags: tags
  properties: {
    displayName: 'Relay payment operations'
    category: 'workbook'
    sourceId: workspaceResourceId
    serializedData: loadTextContent('../workbook/manager-dashboard.json')
    version: '1.0'
  }
}
