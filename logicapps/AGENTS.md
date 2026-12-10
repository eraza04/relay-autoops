# Logic App workflow rules

- Keep definitions free of tokens, connection strings, and personal payment data.
- The baseline email action group must work without GitHub or Logic Apps.
- Use only `rg-relay-autoops`; workflow identities must be least-privilege.
- Treat workflow files as templates until deployed and tested with an approved repository token.
