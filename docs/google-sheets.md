# Google Sheets payment register

Enable the Google Sheets API in the Google Cloud project, create a service account, and share only the demo spreadsheet with the account as Editor. Add a tab named `Payments` with these headers in A1:E1:

| Payment ID | Time (PKT) | Amount (PKR) | Status | Reason |
| --- | --- | --- | --- | --- |

Set these server environment variables locally or in the Relay App Service configuration:

- `RELAY_SHEETS_ID`: spreadsheet ID from the share URL.
- `RELAY_SHEETS_CLIENT_EMAIL`: service account email.
- `RELAY_SHEETS_PRIVATE_KEY`: private key from the service account credential. Keep the credential out of source control and chat.

Once configured, each new simulated transfer exports one row for its recorded outcome. Pending transfers remain pending. Earlier transactions are not backfilled. Exports run in memory and are best effort. Google errors are logged on the server, and an interruption or failed append can leave missing rows. The register is for the course demo.
