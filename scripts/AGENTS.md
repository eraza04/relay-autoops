# Script rules

- Use Node.js built-ins only unless the project adds and documents a dependency.
- Generate synthetic data only and default traffic to localhost.
- Never print or store secrets; read the control secret from the environment.
- Never accept commands that can change resources outside the local mock app.
