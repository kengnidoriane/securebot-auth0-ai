# Auth0 Configuration for SecureBot Demo

This guide walks through setting up Auth0 for the SecureBot demo, showcasing Auth0 for AI capabilities.

## Prerequisites

- Auth0 tenant (free tier is sufficient for demo)
- Auth0 Management API access
- Basic understanding of Auth0 concepts

## Step 1: Create Auth0 Application

1. **Create Single Page Application**:
   - Go to Auth0 Dashboard > Applications
   - Click "Create Application"
   - Name: "SecureBot Frontend"
   - Type: "Single Page Web Applications"
   - Technology: "React"

2. **Configure Application Settings**:
   ```
   Allowed Callback URLs: http://localhost:3000/callback
   Allowed Logout URLs: http://localhost:3000
   Allowed Web Origins: http://localhost:3000
   Allowed Origins (CORS): http://localhost:3000
   ```

3. **Create API Application**:
   - Go to Auth0 Dashboard > Applications
   - Click "Create Application"
   - Name: "SecureBot Backend"
   - Type: "Machine to Machine Applications"
   - Authorize for Management API with scopes:
     - `read:users`
     - `create:users`
     - `update:users`
     - `read:roles`
     - `create:roles`
     - `update:roles`

## Step 2: Create API Resource

1. **Create API**:
   - Go to Auth0 Dashboard > APIs
   - Click "Create API"
   - Name: "SecureBot API"
   - Identifier: `https://securebot-api`
   - Signing Algorithm: RS256

2. **Configure Scopes**:
   ```
   siem:basic_query - Basic SIEM query access
   siem:advanced_query - Advanced SIEM query access
   siem:admin_query - Administrative SIEM access
   threat_intel:query - Threat intelligence access
   threat_intel:admin - Administrative threat intel access
   documents:read:public - Read public documents
   documents:read:internal - Read internal documents
   documents:read:confidential - Read confidential documents
   documents:read:restricted - Read restricted documents
   documents:write:all - Write all documents
   incidents:read - Read incidents
   incidents:create - Create incidents
   incidents:update - Update incidents
   incidents:assign_tasks - Assign incident tasks
   incidents:admin - Administrative incident access
   audit:read - Read audit logs
   system:admin - System administration
   ```

## Step 3: Create User Roles

1. **Create Roles**:
   - Go to Auth0 Dashboard > User Management > Roles
   - Create the following roles:

   **Security Analyst**:
   - Name: `security_analyst`
   - Description: "Security analyst with basic tool access"
   - Permissions:
     - `siem:basic_query`
     - `documents:read:public`
     - `documents:read:internal`
     - `incidents:read`
     - `incidents:update:assigned`

   **Incident Manager**:
   - Name: `incident_manager`
   - Description: "Incident manager with advanced tool access"
   - Permissions:
     - `siem:advanced_query`
     - `threat_intel:query`
     - `documents:read:public`
     - `documents:read:internal`
     - `documents:read:confidential`
     - `incidents:read`
     - `incidents:create`
     - `incidents:update`
     - `incidents:assign_tasks`

   **Security Admin**:
   - Name: `security_admin`
   - Description: "Security administrator with full access"
   - Permissions: All scopes listed above

## Step 4: Configure Custom Claims

Create an Auth0 Action to add custom claims to tokens:

1. **Create Action**:
   - Go to Auth0 Dashboard > Actions > Flows
   - Select "Login" flow
   - Click "+" to add action
   - Choose "Build Custom"

2. **Action Code**:
   ```javascript
   exports.onExecutePostLogin = async (event, api) => {
     const namespace = 'https://securebot.app/';
     
     // Add user roles to token
     if (event.authorization) {
       api.idToken.setCustomClaim(`${namespace}roles`, event.authorization.roles);
       api.accessToken.setCustomClaim(`${namespace}roles`, event.authorization.roles);
     }
     
     // Add user metadata
     if (event.user.user_metadata) {
       api.idToken.setCustomClaim(`${namespace}role`, event.user.user_metadata.role);
       api.accessToken.setCustomClaim(`${namespace}role`, event.user.user_metadata.role);
       api.idToken.setCustomClaim(`${namespace}department`, event.user.user_metadata.department);
     }
     
     // Add permissions
     const permissions = event.authorization?.permissions || [];
     api.accessToken.setCustomClaim(`${namespace}permissions`, permissions);
   };
   ```

3. **Deploy Action**:
   - Save and deploy the action
   - Add it to the Login flow

## Step 5: Set Up Token Vault (Auth0 for AI)

1. **Enable Token Vault**:
   - Contact Auth0 support to enable Token Vault for your tenant
   - Or use the Management API if available in your plan

2. **Configure Demo API Tokens**:
   ```javascript
   // Example Token Vault configuration
   const tokenVaultConfig = {
     "siem_api": {
       "token": "demo-siem-api-token",
       "roles": ["security_analyst", "incident_manager", "security_admin"],
       "scopes": ["siem:basic_query", "siem:advanced_query", "siem:admin_query"]
     },
     "threat_intel_api": {
       "token": "demo-threat-intel-token",
       "roles": ["incident_manager", "security_admin"],
       "scopes": ["threat_intel:query", "threat_intel:admin"]
     },
     "ticketing_api": {
       "token": "demo-ticketing-token",
       "roles": ["incident_manager", "security_admin"],
       "scopes": ["incidents:create", "incidents:update"]
     }
   };
   ```

## Step 6: Environment Configuration

Update your `.env` file with Auth0 configuration:

```bash
# Auth0 Configuration
AUTH0_DOMAIN=your-tenant.auth0.com
AUTH0_CLIENT_ID=your-spa-client-id
AUTH0_CLIENT_SECRET=your-spa-client-secret
AUTH0_AUDIENCE=https://securebot-api

# Auth0 Management API (for demo user creation)
AUTH0_MANAGEMENT_CLIENT_ID=your-m2m-client-id
AUTH0_MANAGEMENT_CLIENT_SECRET=your-m2m-client-secret

# Token Vault Configuration
TOKEN_VAULT_URL=https://your-tenant.auth0.com/api/v2/token-vault
```

## Step 7: Create Demo Users

Run the demo user creation script:

```bash
node scripts/create-demo-users.js
```

This creates three demo users:
- `sarah.analyst@securebot-demo.com` (Security Analyst)
- `mike.manager@securebot-demo.com` (Incident Manager)
- `admin@securebot-demo.com` (Security Admin)

## Step 8: Test Configuration

1. **Test Authentication**:
   - Start the demo environment: `./scripts/setup-demo.sh`
   - Navigate to `http://localhost:3000`
   - Login with demo users

2. **Verify Token Claims**:
   - Check JWT tokens contain custom claims
   - Verify role-based permissions work

3. **Test Token Vault**:
   - Ensure AI agent can access appropriate tools
   - Verify role-based tool restrictions

## Demo Validation Checklist

- [ ] Auth0 applications created and configured
- [ ] API resource with scopes defined
- [ ] User roles created with appropriate permissions
- [ ] Custom claims action deployed
- [ ] Token Vault configured (if available)
- [ ] Demo users created successfully
- [ ] Environment variables configured
- [ ] Authentication flow works
- [ ] Role-based access control functions
- [ ] AI agent tool access works

## Troubleshooting

### Common Issues

1. **CORS Errors**:
   - Verify allowed origins in Auth0 application settings
   - Check frontend environment variables

2. **Token Validation Errors**:
   - Ensure API audience matches configuration
   - Verify JWT signing algorithm (RS256)

3. **Missing Custom Claims**:
   - Check Action is deployed and added to Login flow
   - Verify namespace format in custom claims

4. **Role Assignment Issues**:
   - Ensure roles exist before assigning to users
   - Check Management API permissions

### Support Resources

- [Auth0 Documentation](https://auth0.com/docs)
- [Auth0 for AI Documentation](https://auth0.com/docs/ai)
- [Token Vault Guide](https://auth0.com/docs/secure/tokens/token-vault)
- [Custom Claims Documentation](https://auth0.com/docs/secure/tokens/json-web-tokens/create-custom-claims)

## Production Considerations

When moving to production:

1. **Security**:
   - Use production Auth0 tenant
   - Implement proper secret management
   - Enable MFA for admin users

2. **Scalability**:
   - Configure rate limiting
   - Set up monitoring and alerting
   - Implement proper logging

3. **Compliance**:
   - Enable audit logs
   - Configure data retention policies
   - Implement backup procedures

This configuration showcases the full power of Auth0 for AI in a realistic security operations scenario.