# API Documentation

This document provides comprehensive documentation for the SecureBot API endpoints, including authentication requirements and authorization examples.

## Table of Contents

- [Authentication](#authentication)
- [Authorization](#authorization)
- [Error Handling](#error-handling)
- [Rate Limiting](#rate-limiting)
- [API Endpoints](#api-endpoints)
  - [Authentication Endpoints](#authentication-endpoints)
  - [AI Agent Endpoints](#ai-agent-endpoints)
  - [Incident Management](#incident-management)
  - [Document Management](#document-management)
  - [Audit Endpoints](#audit-endpoints)
  - [Notification Endpoints](#notification-endpoints)

## Authentication

All API requests must include a valid JWT token in the Authorization header:

```http
Authorization: Bearer <jwt_token>
```

### Token Requirements
- **Issuer**: Your Auth0 domain
- **Audience**: `https://securebot-api`
- **Algorithm**: RS256
- **Custom Claims**: Must include role and permissions

### Example Token Payload
```json
{
  "iss": "https://your-tenant.auth0.com/",
  "sub": "auth0|user123",
  "aud": "https://securebot-api",
  "exp": 1640995200,
  "iat": 1640908800,
  "https://securebot.app/role": "incident_manager",
  "https://securebot.app/permissions": [
    "read:incidents",
    "create:incidents",
    "use:advanced_tools"
  ]
}
```

## Authorization

SecureBot implements role-based access control (RBAC) with three primary roles:

### Security Analyst
- **Permissions**: `read:incidents`, `create:incidents`, `use:basic_tools`, `access:public_knowledge`
- **Tool Access**: Basic SIEM queries, standard ticketing
- **Knowledge Access**: Public and internal documents

### Incident Manager
- **Permissions**: All analyst permissions plus `update:incidents`, `assign:tasks`, `use:advanced_tools`, `access:restricted_knowledge`
- **Tool Access**: Advanced SIEM, threat intelligence, management tools
- **Knowledge Access**: Confidential documents and reports

### Security Admin
- **Permissions**: All permissions including `delete:incidents`, `manage:users`, `use:all_tools`, `access:all_knowledge`, `view:audit_logs`
- **Tool Access**: All security tools and administrative functions
- **Knowledge Access**: All documents including restricted executive briefings

## Error Handling

### Standard Error Response
```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Insufficient permissions for this operation",
    "details": {
      "required_permission": "use:advanced_tools",
      "user_permissions": ["read:incidents", "create:incidents"]
    }
  },
  "timestamp": "2024-01-01T12:00:00Z",
  "request_id": "req_123456"
}
```

### HTTP Status Codes
- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized (invalid or missing token)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found
- `429` - Too Many Requests
- `500` - Internal Server Error

## Rate Limiting

API endpoints are rate-limited based on user role:

- **Security Analyst**: 100 requests/minute
- **Incident Manager**: 200 requests/minute
- **Security Admin**: 500 requests/minute

Rate limit headers are included in responses:
```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640908860
```

## API Endpoints

### Authentication Endpoints

#### Get Current User
```http
GET /api/auth/me
Authorization: Bearer <token>
```

**Response:**
```json
{
  "user": {
    "id": "user123",
    "email": "sarah@securebot.demo",
    "name": "Sarah Chen",
    "role": "security_analyst",
    "permissions": ["read:incidents", "create:incidents"],
    "last_login": "2024-01-01T12:00:00Z"
  }
}
```

#### Refresh Token
```http
POST /api/auth/refresh
Content-Type: application/json

{
  "refresh_token": "refresh_token_here"
}
```

### AI Agent Endpoints

#### Chat with AI Agent
```http
POST /api/ai/chat
Authorization: Bearer <token>
Content-Type: application/json

{
  "message": "Check SIEM for suspicious login activity",
  "session_id": "session123",
  "context": {
    "incident_id": "inc_456"
  }
}
```

**Response:**
```json
{
  "response": "I've queried the SIEM for login-related alerts...",
  "tools_used": [
    {
      "tool": "siem_query",
      "action": "search_alerts",
      "success": true,
      "filtered": false
    }
  ],
  "knowledge_accessed": [
    {
      "document": "incident_response_playbook.pdf",
      "classification": "internal",
      "access_granted": true
    }
  ],
  "session_id": "session123",
  "timestamp": "2024-01-01T12:00:00Z"
}
```

#### Query Knowledge Base
```http
POST /api/ai/query
Authorization: Bearer <token>
Content-Type: application/json

{
  "query": "APT incident response procedures",
  "filters": {
    "classification": ["public", "internal"],
    "document_type": "playbook"
  }
}
```

**Response:**
```json
{
  "results": [
    {
      "content": "Standard APT response procedures include...",
      "source": "incident_response_playbook.pdf",
      "classification": "internal",
      "relevance_score": 0.95
    }
  ],
  "filtered_count": 2,
  "total_available": 5
}
```

### Incident Management

#### List Incidents
```http
GET /api/incidents?status=open&severity=high&page=1&limit=20
Authorization: Bearer <token>
```

**Response:**
```json
{
  "incidents": [
    {
      "id": "inc_123",
      "title": "Suspicious Login Activity",
      "description": "Multiple failed login attempts detected",
      "severity": "high",
      "status": "investigating",
      "assigned_to": ["user123", "user456"],
      "created_by": "user789",
      "created_at": "2024-01-01T10:00:00Z",
      "updated_at": "2024-01-01T11:30:00Z",
      "access_level": "internal"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "pages": 3
  }
}
```

#### Create Incident
```http
POST /api/incidents
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Malware Detection",
  "description": "Malware detected on executive workstation",
  "severity": "critical",
  "access_level": "confidential",
  "assigned_to": ["user123"]
}
```

**Required Permission**: `create:incidents`

#### Update Incident
```http
PUT /api/incidents/inc_123
Authorization: Bearer <token>
Content-Type: application/json

{
  "status": "resolved",
  "resolution_notes": "Malware removed and system hardened"
}
```

**Required Permission**: `update:incidents`

#### Create Incident Task
```http
POST /api/incidents/inc_123/tasks
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Forensic Analysis",
  "description": "Perform forensic analysis on affected system",
  "assigned_to": "user456",
  "priority": 1,
  "due_date": "2024-01-02T17:00:00Z"
}
```

**Required Permission**: `assign:tasks`

### Document Management

#### Upload Document
```http
POST /api/documents
Authorization: Bearer <token>
Content-Type: multipart/form-data

file: <binary_data>
classification: confidential
tags: ["malware", "analysis"]
```

**Response:**
```json
{
  "document": {
    "id": "doc_123",
    "filename": "malware_analysis.pdf",
    "size": 2048576,
    "classification": "confidential",
    "tags": ["malware", "analysis"],
    "uploaded_by": "user123",
    "uploaded_at": "2024-01-01T12:00:00Z"
  }
}
```

#### Search Documents
```http
GET /api/documents/search?q=malware&classification=internal,confidential
Authorization: Bearer <token>
```

**Response:**
```json
{
  "documents": [
    {
      "id": "doc_123",
      "filename": "malware_analysis.pdf",
      "classification": "confidential",
      "relevance_score": 0.92,
      "snippet": "Analysis of malware sample shows..."
    }
  ],
  "filtered_results": 3,
  "total_matches": 8
}
```

#### Analyze Document
```http
POST /api/documents/doc_123/analyze
Authorization: Bearer <token>
```

**Response:**
```json
{
  "analysis": {
    "summary": "Document contains technical analysis of APT malware...",
    "key_findings": [
      "Malware uses advanced evasion techniques",
      "Attribution points to known threat actor"
    ],
    "classification_recommendation": "confidential",
    "tags_suggested": ["apt", "malware", "threat-intel"]
  }
}
```

### Audit Endpoints

#### Get Audit Logs
```http
GET /api/audit/logs?user_id=user123&action=ai_interaction&start_date=2024-01-01
Authorization: Bearer <token>
```

**Required Permission**: `view:audit_logs`

**Response:**
```json
{
  "logs": [
    {
      "id": "audit_123",
      "user_id": "user123",
      "action": "ai_interaction",
      "resource": "chat_session",
      "details": {
        "query": "Check SIEM alerts",
        "tools_used": ["siem_api"],
        "response_filtered": false
      },
      "timestamp": "2024-01-01T12:00:00Z",
      "ip_address": "192.168.1.100",
      "success": true
    }
  ]
}
```

#### Get User Activity Analytics
```http
GET /api/audit/analytics/user/user123?period=7d
Authorization: Bearer <token>
```

**Required Permission**: `view:audit_logs`

### Notification Endpoints

#### Get User Notifications
```http
GET /api/notifications?unread=true
Authorization: Bearer <token>
```

**Response:**
```json
{
  "notifications": [
    {
      "id": "notif_123",
      "type": "incident_assigned",
      "title": "New incident assigned",
      "message": "You have been assigned to incident INC-456",
      "read": false,
      "created_at": "2024-01-01T12:00:00Z",
      "data": {
        "incident_id": "inc_456"
      }
    }
  ]
}
```

#### Mark Notification as Read
```http
PUT /api/notifications/notif_123/read
Authorization: Bearer <token>
```

## WebSocket Events

SecureBot uses WebSocket connections for real-time updates:

### Connection
```javascript
const socket = io('ws://localhost:3001', {
  auth: {
    token: 'your_jwt_token'
  }
});
```

### Events

#### Join Incident Room
```javascript
socket.emit('join_incident', { incident_id: 'inc_123' });
```

#### Incident Updates
```javascript
socket.on('incident_updated', (data) => {
  console.log('Incident updated:', data);
});
```

#### AI Response Streaming
```javascript
socket.on('ai_response_chunk', (data) => {
  console.log('AI response chunk:', data.chunk);
});
```

## Auth0 for AI Integration Examples

### JWT Token Validation
```javascript
// Backend JWT validation with Auth0 custom claims
const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');

const validateAuth0Token = async (req, res, next) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  
  const decoded = jwt.verify(token, getPublicKey(), {
    audience: process.env.AUTH0_AUDIENCE,
    issuer: `https://${process.env.AUTH0_DOMAIN}/`,
    algorithms: ['RS256']
  });

  // Extract Auth0 custom claims
  const namespace = 'https://securebot.app/';
  req.user = {
    id: decoded.sub,
    role: decoded[`${namespace}role`],
    permissions: decoded[`${namespace}permissions`],
    clearance_level: decoded[`${namespace}clearance_level`]
  };
  
  next();
};
```

### Token Vault Integration
```python
# Python Token Vault client for secure API access
class TokenVaultClient:
    async def get_token(self, tool_name: str, user_role: str) -> str:
        response = await httpx.post(
            f"https://{self.auth0_domain}/api/v2/token-vault/tokens/{tool_name}",
            headers={"Authorization": f"Bearer {self.management_token}"},
            json={"user_role": user_role}
        )
        return response.json()["access_token"]

# Usage in AI agent
async def execute_siem_query(user_context, query_params):
    token = await token_vault.get_token("siem_api", user_context["role"])
    
    # Use role-appropriate token for external API
    siem_response = await httpx.post(
        "https://siem-api.company.com/query",
        headers={"Authorization": f"Bearer {token}"},
        json=query_params
    )
    
    return siem_response.json()
```

### RAG Pipeline Authorization
```python
# Authorized knowledge retrieval with filtering
async def query_knowledge(query: str, user_context: dict) -> list:
    # Build authorization filter
    auth_filter = {
        "classification": {"$in": get_allowed_classifications(user_context)},
        "department": {"$in": [user_context["department"], "all"]},
        "access_list": {"$in": [user_context["user_id"], user_context["role"]]}
    }
    
    # Query vector database with authorization
    results = await vector_db.similarity_search(
        query=query,
        filter=auth_filter,
        k=10
    )
    
    # Apply additional content filtering
    filtered_results = []
    for result in results:
        if is_authorized(result, user_context):
            filtered_content = filter_content(result, user_context)
            filtered_results.append(filtered_content)
    
    return filtered_results
```

## Code Examples

### JavaScript/Node.js
```javascript
const axios = require('axios');

const api = axios.create({
  baseURL: 'http://localhost:3001/api',
  headers: {
    'Authorization': `Bearer ${token}`
  }
});

// Chat with AI (role-based response)
const response = await api.post('/ai/chat', {
  message: 'Check for security alerts',
  session_id: 'session123'
});

// Response includes role-based filtering info
console.log(response.data.response); // Filtered AI response
console.log(response.data.tools_used); // Tools accessed via Token Vault
console.log(response.data.knowledge_accessed); // Documents user could access
console.log(response.data.response_filtered); // Whether content was redacted
```

### Python
```python
import requests

headers = {
    'Authorization': f'Bearer {token}',
    'Content-Type': 'application/json'
}

# Query incidents with role-based filtering
response = requests.get(
    'http://localhost:3001/api/incidents',
    headers=headers,
    params={'status': 'open', 'severity': 'high'}
)

# Response automatically filtered by user's role and clearance
incidents = response.json()['incidents']
print(f"User can see {len(incidents)} incidents")
```

### cURL Examples with Auth0 Integration
```bash
# Get current user with Auth0 custom claims
curl -H "Authorization: Bearer $TOKEN" \
     http://localhost:3001/api/auth/me

# Response shows Auth0 custom claims:
# {
#   "user": {
#     "role": "incident_manager",
#     "permissions": ["read:incidents", "use:advanced_tools"],
#     "clearance_level": "confidential"
#   }
# }

# Create incident (permission checked)
curl -X POST \
     -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"title":"Security Alert","severity":"high"}' \
     http://localhost:3001/api/incidents

# AI chat with role-based tool access
curl -X POST \
     -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"message":"Run advanced SIEM query","session_id":"demo"}' \
     http://localhost:3001/api/ai/chat
```

## Testing

### Postman Collection
A Postman collection is available at `docs/postman/SecureBot_API.json` with pre-configured requests and environment variables.

### API Testing
```bash
# Run API tests
npm run test:api

# Test specific endpoint
npm run test:api -- --grep "auth endpoints"
```

This API documentation provides comprehensive coverage of SecureBot's endpoints with proper authorization examples and role-based access control demonstrations.