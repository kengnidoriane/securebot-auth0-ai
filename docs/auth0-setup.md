# Auth0 Configuration Guide for SecureBot

This guide walks through setting up Auth0 for AI Agents with SecureBot, including custom claims for roles and Token Vault configuration.

## 1. Create Auth0 Tenant

1. Sign up for Auth0 at https://auth0.com
2. Create a new tenant (e.g., `securebot-demo`)
3. Note your domain: `securebot-demo.auth0.com`

## 2. Create Applications

### Frontend Application (SPA)
1. Go to Applications > Create Application
2. Name: "SecureBot Frontend"
3. Type: Single Page Application
4. Settings:
   - Allowed Callback URLs: `http://localhost:3000/callback`
   - Allowed Logout URLs: `http://localhost:3000`
   - Allowed Web Origins: `http://localhost:3000`
   - Allowed Origins (CORS): `http://localhost:3000`

### Backend API
1. Go to Applications > APIs > Create API
2. Name: "SecureBot API"
3. Identifier: `https://securebot-api`
4. Signing Algorithm: RS256

### Machine-to-Machine Applications
1. Create M2M app for backend: "SecureBot Backend"
2. Create M2M app for AI service: "SecureBot AI Service"
3. Authorize both for the SecureBot API with required scopes

## 3. Configure Custom Claims for Roles

### Create Action for Login Flow
1. Go to Actions > Flows > Login
2. Create new Action: "Add User Roles"
3. Code:
```javascript
exports.onExecutePostLogin = async (event, api) => {
  const namespace = 'https://securebot.app/';
  
  // Define user roles based on email domain or user metadata
  let userRole = 'security_analyst'; // default role
  
  if (event.user.email.includes('manager@')) {
    userRole = 'incident_manager';
  } else if (event.user.email.includes('admin@')) {
    userRole = 'security_admin';
  }
  
  // Add custom claims to tokens
  api.idToken.setCustomClaim(`${namespace}role`, userRole);
  api.accessToken.setCustomClaim(`${namespace}role`, userRole);
  
  // Add permissions based on role
  const permissions = getRolePermissions(userRole);
  api.accessToken.setCustomClaim(`${namespace}permissions`, permissions);
};

function getRolePermissions(role) {
  const rolePermissions = {
    'security_analyst': [
      'read:incidents',
      'create:incidents',
      'use:basic_tools',
      'access:public_knowledge'
    ],
    'incident_manager': [
      'read:incidents',
      'create:incidents',
      'update:incidents',
      'assign:tasks',
      'use:advanced_tools',
      'access:restricted_knowledge'
    ],
    'security_admin': [
      'read:incidents',
      'create:incidents',
      'update:incidents',
      'delete:incidents',
      'manage:users',
      'use:all_tools',
      'access:all_knowledge',
      'view:audit_logs'
    ]
  };
  
  return rolePermissions[role] || rolePermissions['security_analyst'];
}
```

4. Deploy the Action and add it to the Login flow

## 4. Configure Token Vault

### Enable Token Vault
1. Go to Extensions > Browse All
2. Install "Auth0 Token Vault"
3. Configure with your tenant settings

### Create Token Vault Entries
1. Go to Token Vault > Create Entry
2. Create entries for external tools:

#### SIEM API Token
- Name: `siem_api_token`
- Description: "SIEM system API access"
- Token Type: Bearer
- Roles: `incident_manager`, `security_admin`

#### Ticketing System Token
- Name: `ticketing_api_token`
- Description: "Ticketing system API access"
- Token Type: Bearer
- Roles: `security_analyst`, `incident_manager`, `security_admin`

#### Threat Intelligence Token
- Name: `threat_intel_token`
- Description: "Threat intelligence API access"
- Token Type: Bearer
- Roles: `incident_manager`, `security_admin`

## 5. Configure Rules and Hooks

### Database Connection (Optional)
If using a custom user database:
1. Go to Authentication > Database
2. Create connection with custom database
3. Configure login/signup scripts

### Hooks for User Management
1. Go to Auth0 Dashboard > Hooks
2. Create Post-Registration hook to initialize user profile
3. Create Pre-User Registration hook for email domain validation

## 6. Test Configuration

### Test Users
Create test users with different roles:
1. `analyst@securebot.demo` - Security Analyst
2. `manager@securebot.demo` - Incident Manager  
3. `admin@securebot.demo` - Security Admin

### Verify Custom Claims
1. Use Auth0's test feature to generate tokens
2. Decode JWT tokens to verify custom claims are present
3. Test Token Vault access with different user roles

## 7. Environment Variables

Update your `.env` files with the Auth0 configuration:

```bash
# From Auth0 Dashboard
AUTH0_DOMAIN=securebot-demo.auth0.com
AUTH0_CLIENT_ID=your-frontend-client-id
AUTH0_CLIENT_SECRET=your-client-secret
AUTH0_AUDIENCE=https://securebot-api
AUTH0_TOKEN_VAULT_URL=https://securebot-demo.auth0.com/api/v2/token-vault
```

## 8. Security Considerations

1. **Token Rotation**: Configure automatic token rotation in Token Vault
2. **Rate Limiting**: Set up rate limiting for API calls
3. **Audit Logging**: Enable Auth0 audit logs
4. **MFA**: Consider enabling MFA for admin users
5. **Session Management**: Configure appropriate session timeouts

## 9. Monitoring and Analytics

1. Enable Auth0 Analytics
2. Set up alerts for failed logins
3. Monitor Token Vault usage
4. Track custom claim usage in logs

This configuration provides the foundation for secure AI agent interactions with proper role-based access control and external tool management through Auth0's Token Vault.
</content>