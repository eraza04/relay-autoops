targetScope = 'resourceGroup'

param workspaceName string

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' existing = {
  name: workspaceName
}

var queries = [
  { name: 'Failed requests by endpoint', query: loadTextContent('../queries/failed-requests-by-endpoint.kql') }
  { name: 'Slowest operations', query: loadTextContent('../queries/slowest-operations.kql') }
  { name: 'Error rate per minute', query: loadTextContent('../queries/error-rate-per-minute.kql') }
  { name: 'Payment success rate per minute', query: loadTextContent('../queries/payment-success-rate-per-minute.kql') }
  { name: 'Failed payment value per minute', query: loadTextContent('../queries/failed-value-per-minute.kql') }
]

resource savedSearches 'Microsoft.OperationalInsights/workspaces/savedSearches@2020-08-01' = [for item in queries: {
  parent: workspace
  name: replace(toLower(item.name), ' ', '-')
  properties: {
    category: 'Relay AutoOps baseline'
    displayName: item.name
    query: item.query
    version: 2
  }
}]
