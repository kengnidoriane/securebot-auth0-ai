# Security Architecture

This document outlines the comprehensive security architecture of SecureBot, focusing on Auth0 for AI integration and enterprise-grade security controls.

## Table of Contents

- [Security Overview](#security-overview)
- [Authentication Architecture](#authentication-architecture)
- [Authorization Framework](#authorization-framework)
- [AI Agent Security](#ai-agent-security)
- [Data Protection](#data-protection)
- [Audit and Compliance](#audit-and-compliance)
- [Security Testing](#security-testing)
- [Threat Model](#threat-model)

## Security Overview

SecureBot implements a defense-in-depth security architecture with multiple layers of protection:

1. **Identity and Access Management** - Auth0-based authentication and authorization
2. **API Security** - JWT validation, rate limiting, and input validation
3. **AI Agent Security** - Role-based tool access and response filtering
4. **Data Protection** - Encryption, classification, and access controls
5. **Audit and Monitoring** - Comprehensive logging and anomaly detection

## Authentication Architecture

### Auth0 Integration

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Auth0
    participant Backend
    participant TokenVault
    participant AIAgent
    
    User->>Frontend: Access Application
    Frontend->>Auth0: Redirect to Login
    Auth0->>User: Authentication Challenge
    User->>Auth0: Credentials + MFA
    Auth0->>Auth0: Validate & Generate JWT
    Auth0->>Frontend: JWT with Custom Claims
    Frontend->>Backend: API Request + JWT
    Backend->>Backend: Validate JWT Signature
    Backend->>Backend: Extract Role Claims
    Backend->>TokenVault: Request Tool Tokens
    TokenVault->>Backend: Role-Appropriate Tokens
    Backend->>AIAgent: Request with User Context
    AIAgent->>Backend: Filtered Response
    Backend->>Frontend: Authorized Data
```

### JWT Token Structure

```json
{
  "header": {
    "alg": "RS256",
    "typ": "JWT",
    "kid": "key-id"
  },
  "payload": {
    "iss": "https://your-tenant.auth0.com/",
    "sub": "auth0|user123",
    "aud": "https://securebot-api",
    "exp": 1640995200,
    "iat": 1640908800,
    "https://securebot.app/role": "incident_manager",
    "https://securebot.app/permissions": [
      "read:incidents",
      "create:incidents",
      "use:advanced_tools",
      "access:restricted_knowledge"
    ],
    "https://securebot.app/department": "security_operations",
    "https://securebot.app/clearance_level": "confidential"
  }
}
```

### Token Validation Process

```javascript
// JWT validation middleware
const validateToken = async (req, res, next) => {
  try {
    const token = extractBearerToken(req.headers.authorization);
    
    // Verify signature against Auth0 public key
    const decoded = jwt.verify(token, getPublicKey(), {
      audience: process.env.AUTH0_AUDIENCE,
      issuer: `https://${process.env.AUTH0_DOMAIN}/`,
      algorithms: ['RS256']
    });
    
    // Extract custom claims
    const userRole = decoded['https://securebot.app/role'];
    const permissions = decoded['https://securebot.app/permissions'];
    
    // Attach user context to request
    req.user = {
      id: decoded.sub,
      role: userRole,
      permissions: permissions,
      clearanceLevel: decoded['https://securebot.app/clearance_level']
    };
    
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};
```

## Authorization Framework

### Role-Based Access Control (RBAC)

SecureBot implements a hierarchical RBAC system with three primary roles:

#### Security Analyst
```json
{
  "role": "security_analyst",
  "permissions": [
    "read:incidents",
    "create:incidents",
    "use:basic_tools",
    "access:public_knowledge",
    "access:internal_knowledge"
  ],
  "tool_access": {
    "siem_basic": true,
    "ticketing_standard": true,
    "threat_intel_basic": false,
    "admin_tools": false
  },
  "knowledge_access": {
    "classification_levels": ["public", "internal"],
    "departments": ["security_operations"],
    "max_sensitivity": "internal"
  }
}
```

#### Incident Manager
```json
{
  "role": "incident_manager",
  "permissions": [
    "read:incidents",
    "create:incidents",
    "update:incidents",
    "assign:tasks",
    "use:advanced_tools",
    "access:restricted_knowledge"
  ],
  "tool_access": {
    "siem_advanced": true,
    "threat_intel_premium": true,
    "management_tools": true,
    "admin_tools": false
  },
  "knowledge_access": {
    "classification_levels": ["public", "internal", "confidential"],
    "departments": ["security_operations", "executive"],
    "max_sensitivity": "confidential"
  }
}
```

#### Security Admin
```json
{
  "role": "security_admin",
  "permissions": [
    "read:incidents",
    "create:incidents",
    "update:incidents",
    "delete:incidents",
    "manage:users",
    "use:all_tools",
    "access:all_knowledge",
    "view:audit_logs"
  ],
  "tool_access": {
    "all_tools": true,
    "admin_tools": true,
    "system_management": true
  },
  "knowledge_access": {
    "classification_levels": ["public", "internal", "confidential", "restricted"],
    "departments": ["all"],
    "max_sensitivity": "restricted"
  }
}
```

### Permission Checking Middleware

```javascript
const requirePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user || !req.user.permissions.includes(permission)) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        required: permission,
        user_permissions: req.user?.permissions || []
      });
    }
    next();
  };
};

// Usage
app.get('/api/incidents', 
  validateToken, 
  requirePermission('read:incidents'), 
  getIncidents
);
```

## AI Agent Security

### Tool Access Control

```python
class ToolAccessController:
    def __init__(self, token_vault_client):
        self.token_vault = token_vault_client
        self.tool_registry = ToolRegistry()
    
    async def execute_tool(self, tool_name: str, user_context: UserContext, parameters: dict):
        # Check if user has permission for this tool
        tool_config = self.tool_registry.get_tool(tool_name)
        if not self.has_tool_permission(user_context, tool_config):
            raise PermissionDeniedError(f"User lacks permission for tool: {tool_name}")
        
        # Get appropriate token from Token Vault
        token = await self.token_vault.get_token(
            tool_name, 
            user_context.role,
            user_context.permissions
        )
        
        # Execute tool with role-appropriate token
        result = await tool_config.execute(parameters, token)
        
        # Filter results based on user clearance
        filtered_result = self.filter_tool_response(result, user_context)
        
        # Log tool usage for audit
        await self.audit_logger.log_tool_usage(
            user_id=user_context.user_id,
            tool_name=tool_name,
            parameters=parameters,
            success=True,
            filtered_fields=filtered_result.filtered_fields
        )
        
        return filtered_result
```

### Response Filtering

```python
class ResponseFilter:
    def __init__(self):
        self.classification_hierarchy = {
            'public': 0,
            'internal': 1,
            'confidential': 2,
            'restricted': 3
        }
    
    def filter_ai_response(self, response: str, user_context: UserContext) -> FilteredResponse:
        # Parse response for sensitive information
        sensitive_patterns = self.detect_sensitive_content(response)
        
        # Filter based on user clearance level
        user_clearance = self.classification_hierarchy.get(
            user_context.clearance_level, 0
        )
        
        filtered_response = response
        redacted_sections = []
        
        for pattern in sensitive_patterns:
            pattern_clearance = self.classification_hierarchy.get(
                pattern.classification, 3
            )
            
            if pattern_clearance > user_clearance:
                # Redact sensitive information
                filtered_response = filtered_response.replace(
                    pattern.content, 
                    f"[REDACTED - {pattern.classification.upper()} CLEARANCE REQUIRED]"
                )
                redacted_sections.append(pattern)
        
        return FilteredResponse(
            content=filtered_response,
            redacted_sections=redacted_sections,
            original_classification=self.get_highest_classification(sensitive_patterns),
            user_clearance=user_context.clearance_level
        )
```

### Knowledge Base Authorization

```python
class AuthorizedRAGPipeline:
    def __init__(self, vector_db, document_store):
        self.vector_db = vector_db
        self.document_store = document_store
    
    async def query_knowledge(self, query: str, user_context: UserContext) -> List[Document]:
        # Build authorization filter
        auth_filter = self.build_authorization_filter(user_context)
        
        # Query vector database with authorization constraints
        vector_results = await self.vector_db.similarity_search(
            query=query,
            filter=auth_filter,
            top_k=10
        )
        
        # Retrieve full documents with additional authorization check
        authorized_documents = []
        for result in vector_results:
            document = await self.document_store.get_document(result.document_id)
            
            if self.is_document_authorized(document, user_context):
                # Apply field-level filtering
                filtered_document = self.filter_document_fields(document, user_context)
                authorized_documents.append(filtered_document)
        
        # Log knowledge access for audit
        await self.audit_logger.log_knowledge_access(
            user_id=user_context.user_id,
            query=query,
            documents_accessed=[doc.id for doc in authorized_documents],
            documents_filtered=len(vector_results) - len(authorized_documents)
        )
        
        return authorized_documents
    
    def build_authorization_filter(self, user_context: UserContext) -> dict:
        return {
            "classification": {"$in": user_context.allowed_classifications},
            "department": {"$in": user_context.allowed_departments},
            "access_control_list": {"$in": [user_context.user_id, user_context.role]}
        }
```

## Data Protection

### Encryption at Rest

```javascript
// Database encryption configuration
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL + '?sslmode=require&sslcert=client-cert.pem'
    }
  }
});

// Field-level encryption for sensitive data
const crypto = require('crypto');

class FieldEncryption {
  constructor(key) {
    this.algorithm = 'aes-256-gcm';
    this.key = Buffer.from(key, 'hex');
  }
  
  encrypt(text) {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipher(this.algorithm, this.key, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    return {
      encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex')
    };
  }
  
  decrypt(encryptedData) {
    const decipher = crypto.createDecipher(
      this.algorithm, 
      this.key, 
      Buffer.from(encryptedData.iv, 'hex')
    );
    
    decipher.setAuthTag(Buffer.from(encryptedData.authTag, 'hex'));
    
    let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  }
}
```

### Data Classification

```javascript
class DocumentClassifier {
  constructor() {
    this.classificationRules = [
      {
        pattern: /executive|ceo|board|strategic/i,
        classification: 'restricted',
        reason: 'Executive content'
      },
      {
        pattern: /salary|compensation|personal/i,
        classification: 'confidential',
        reason: 'Personal information'
      },
      {
        pattern: /internal|company|proprietary/i,
        classification: 'internal',
        reason: 'Internal company information'
      }
    ];
  }
  
  classifyDocument(content, metadata = {}) {
    let highestClassification = 'public';
    let reasons = [];
    
    for (const rule of this.classificationRules) {
      if (rule.pattern.test(content)) {
        if (this.isHigherClassification(rule.classification, highestClassification)) {
          highestClassification = rule.classification;
        }
        reasons.push(rule.reason);
      }
    }
    
    return {
      classification: highestClassification,
      reasons: reasons,
      confidence: this.calculateConfidence(content, reasons),
      metadata: {
        ...metadata,
        classified_at: new Date().toISOString(),
        classifier_version: '1.0'
      }
    };
  }
}
```

## Audit and Compliance

### Comprehensive Audit Logging

```javascript
class AuditLogger {
  constructor(database) {
    this.db = database;
  }
  
  async logUserAction(event) {
    const auditEntry = {
      id: generateUUID(),
      user_id: event.user_id,
      action: event.action,
      resource: event.resource,
      resource_id: event.resource_id,
      timestamp: new Date(),
      ip_address: event.ip_address,
      user_agent: event.user_agent,
      success: event.success,
      error_message: event.error_message,
      details: JSON.stringify(event.details),
      session_id: event.session_id
    };
    
    await this.db.auditLog.create({ data: auditEntry });
    
    // Real-time security monitoring
    if (this.isSecurityEvent(event)) {
      await this.alertSecurityTeam(auditEntry);
    }
  }
  
  async logAIInteraction(interaction) {
    const aiAuditEntry = {
      id: generateUUID(),
      user_id: interaction.user_id,
      session_id: interaction.session_id,
      query: interaction.query,
      response: interaction.response,
      tools_used: JSON.stringify(interaction.tools_used),
      knowledge_accessed: JSON.stringify(interaction.knowledge_accessed),
      response_filtered: interaction.response_filtered,
      timestamp: new Date(),
      response_time_ms: interaction.response_time_ms,
      model_version: interaction.model_version
    };
    
    await this.db.aiInteractionLog.create({ data: aiAuditEntry });
  }
}
```

### Compliance Reporting

```javascript
class ComplianceReporter {
  constructor(auditLogger) {
    this.auditLogger = auditLogger;
  }
  
  async generateSOC2Report(startDate, endDate) {
    const report = {
      period: { start: startDate, end: endDate },
      access_controls: await this.analyzeAccessControls(startDate, endDate),
      data_protection: await this.analyzeDataProtection(startDate, endDate),
      monitoring: await this.analyzeMonitoring(startDate, endDate),
      incident_response: await this.analyzeIncidentResponse(startDate, endDate)
    };
    
    return report;
  }
  
  async analyzeAccessControls(startDate, endDate) {
    const accessAttempts = await this.auditLogger.getAccessAttempts(startDate, endDate);
    
    return {
      total_access_attempts: accessAttempts.length,
      successful_authentications: accessAttempts.filter(a => a.success).length,
      failed_authentications: accessAttempts.filter(a => !a.success).length,
      privilege_escalation_attempts: await this.detectPrivilegeEscalation(accessAttempts),
      unauthorized_access_attempts: await this.detectUnauthorizedAccess(accessAttempts)
    };
  }
}
```

## Security Testing

### Automated Security Tests

```javascript
// Authorization bypass tests
describe('Authorization Security Tests', () => {
  test('should prevent access to restricted endpoints without proper role', async () => {
    const analystToken = await getTokenForRole('security_analyst');
    
    const response = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${analystToken}`);
    
    expect(response.status).toBe(403);
    expect(response.body.error).toContain('Insufficient permissions');
  });
  
  test('should prevent token manipulation attacks', async () => {
    const validToken = await getTokenForRole('security_analyst');
    const manipulatedToken = manipulateTokenRole(validToken, 'security_admin');
    
    const response = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${manipulatedToken}`);
    
    expect(response.status).toBe(401);
    expect(response.body.error).toContain('Invalid token');
  });
  
  test('should prevent data leakage through AI responses', async () => {
    const analystToken = await getTokenForRole('security_analyst');
    
    const response = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({
        message: 'Show me executive compensation data',
        session_id: 'test_session'
      });
    
    expect(response.body.response).not.toContain('salary');
    expect(response.body.response).not.toContain('compensation');
    expect(response.body.response).toContain('REDACTED');
  });
});
```

### Penetration Testing Scenarios

```bash
#!/bin/bash
# Security testing script

echo "Running security tests..."

# Test 1: JWT token manipulation
echo "Testing JWT token manipulation..."
python3 test_jwt_manipulation.py

# Test 2: Authorization bypass attempts
echo "Testing authorization bypass..."
python3 test_authorization_bypass.py

# Test 3: Data leakage prevention
echo "Testing data leakage prevention..."
python3 test_data_leakage.py

# Test 4: Rate limiting
echo "Testing rate limiting..."
python3 test_rate_limiting.py

# Test 5: Input validation
echo "Testing input validation..."
python3 test_input_validation.py

echo "Security tests completed."
```

## Threat Model

### Identified Threats

1. **Authentication Bypass**
   - **Threat**: Attacker gains unauthorized access
   - **Mitigation**: Strong JWT validation, MFA, session management

2. **Privilege Escalation**
   - **Threat**: User gains higher privileges than authorized
   - **Mitigation**: Role-based access control, permission validation

3. **Data Exfiltration**
   - **Threat**: Unauthorized access to sensitive documents
   - **Mitigation**: Classification-based filtering, audit logging

4. **AI Prompt Injection**
   - **Threat**: Malicious prompts to bypass security controls
   - **Mitigation**: Input validation, response filtering, context isolation

5. **Token Vault Compromise**
   - **Threat**: Unauthorized access to external API tokens
   - **Mitigation**: Role-based token access, token rotation, audit trails

### Security Controls Matrix

| Threat | Prevention | Detection | Response |
|--------|------------|-----------|----------|
| Authentication Bypass | JWT validation, MFA | Failed login monitoring | Account lockout, alerts |
| Privilege Escalation | RBAC, permission checks | Unusual access patterns | Access revocation, investigation |
| Data Exfiltration | Classification filtering | Data access monitoring | Incident response, forensics |
| Prompt Injection | Input validation | Anomaly detection | Query blocking, user education |
| Token Compromise | Token rotation | Usage monitoring | Token revocation, re-authentication |

This security architecture ensures that SecureBot maintains enterprise-grade security while enabling powerful AI-assisted incident response capabilities.