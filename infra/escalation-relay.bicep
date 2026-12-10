targetScope = 'resourceGroup'

param sender string
param recipient string
var location = 'eastasia'

resource comms 'Microsoft.Communication/communicationServices@2023-03-31' existing = {
  name: 'relay-autoops-comms-20261210'
}

var api = subscriptionResourceId('Microsoft.Web/locations/managedApis', location, 'acsemail')

resource connection 'Microsoft.Web/connections@2016-06-01' = {
  name: 'relay-escalation-email'
  location: location
  properties: {
    displayName: 'Relay escalation email'
    api: { id: api }
    parameterValues: { api_key: comms.listKeys().primaryConnectionString }
  }
}

resource relay 'Microsoft.Logic/workflows@2019-05-01' = {
  name: 'relay-escalation-mailer'
  location: location
  properties: {
    definition: {
      '$schema': 'https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#'
      contentVersion: '1.0.0.0'
      parameters: {
        '$connections': { type: 'Object' }
      }
      triggers: {
        escalation: {
          type: 'Request'
          kind: 'Http'
          inputs: { schema: { type: 'object' } }
        }
      }
      actions: {
        Send_email: {
          type: 'ApiConnection'
          inputs: {
            method: 'post'
            path: '/emails:sendGAVersion'
            queries: { 'api-version': '2023-03-31' }
            host: { connection: { name: '@parameters(\'$connections\')[\'email\'][\'connectionId\']' } }
            body: {
              senderAddress: sender
              recipients: { to: [{ address: recipient }] }
              content: {
                subject: 'Relay AutoOps escalation'
                html: '<p>A Relay incident requires attention. Review the incident and workflow history.</p><p><a href="https://github.com/eraza04/relay-autoops/issues">Relay GitHub issues</a></p>'
              }
            }
          }
          runAfter: {}
        }
      }
      outputs: {}
    }
    parameters: {
      '$connections': {
        value: {
          email: {
            id: api
            connectionId: connection.id
            connectionName: connection.name
          }
        }
      }
    }
  }
}
