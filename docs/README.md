# SecureBot Documentation

Welcome to the comprehensive documentation for SecureBot, an AI-powered incident response agent demonstrating Auth0 for AI capabilities.

## 📖 Documentation Index

### 🚀 Getting Started
- **[Setup Guide](setup.md)** - Complete installation and configuration instructions
- **[Auth0 Setup](auth0-setup.md)** - Detailed Auth0 tenant and Token Vault configuration
- **[Project Structure](project-structure.md)** - Comprehensive codebase organization guide

### 🔧 Technical Documentation
- **[API Documentation](api.md)** - Complete API reference with authorization examples
- **[Auth0 for AI Integration](auth0-integration.md)** - Deep dive into Auth0 for AI implementation
- **[AI Agent Architecture](ai-architecture.md)** - Comprehensive AI service design and security
- **[Security Architecture](security.md)** - Enterprise security design and threat model

### 🌐 Deployment and Operations
- **[Deployment Guide](deployment.md)** - Production deployment on Railway, Render, and Vercel
- **[Docker Configuration](../docker-compose.yml)** - Local development environment
- **[Production Configuration](../docker-compose.prod.yml)** - Production deployment setup

### 🎬 Demo and Testing
- **[Demo Scenarios](../demo/scenarios.md)** - Detailed walkthrough scripts for all features
- **[Video Demo Script](video-demo-script.md)** - Complete demo presentation guide
- **[Postman Collection](postman/SecureBot_API.json)** - Ready-to-use API testing collection

## 🏆 Auth0 for AI Capabilities Demonstrated

SecureBot showcases all three core Auth0 for AI capabilities:

### 1. 🔐 User Authentication
- **Implementation**: Frontend Auth0 integration + Backend JWT validation
- **Files**: `frontend/src/config/auth0.ts`, `backend/src/middleware/auth.ts`
- **Features**: Universal Login, custom claims, role-based access control

### 2. 🛠️ Tool Control  
- **Implementation**: Token Vault integration for external API access
- **Files**: `ai-service/src/services/token_vault_client.py`, `backend/src/services/tokenVaultService.ts`
- **Features**: Role-based token access, automatic rotation, audit logging

### 3. 📚 Knowledge Limiting
- **Implementation**: Authorization-aware RAG pipeline
- **Files**: `ai-service/src/services/rag_service.py`, `ai-service/src/services/vector_db.py`
- **Features**: Document classification, clearance-based filtering, fine-grained permissions

## 🔍 Key Integration Points

### JWT Token with Custom Claims
```json
{
  "https://securebot.app/role": "incident_manager",
  "https://securebot.app/permissions": ["read:incidents", "use:advanced_tools"],
  "https://securebot.app/clearance_level": "confidential",
  "https://securebot.app/tools": ["siem_advanced", "threat_intel_premium"]
}
```

### Token Vault Configuration
```json
{
  "siem_api_advanced": {
    "roles": ["incident_manager", "security_admin"],
    "scopes": ["read:alerts", "create:queries"],
    "rotation_policy": "30_days"
  }
}
```

### RAG Pipeline Authorization
```python
auth_filter = {
    "classification": {"$in": user_allowed_classifications},
    "department": {"$in": [user_department, "all"]},
    "access_list": {"$in": [user_id, user_role]}
}
```

## 📊 Architecture Overview

```mermaid
graph TB
    subgraph "Frontend Layer"
        React[React App]
        Auth0SDK[Auth0 React SDK]
    end
    
    subgraph "Backend Layer"
        API[Express API]
        JWT[JWT Validation]
        TokenVault[Token Vault Client]
    end
    
    subgraph "AI Layer"
        Agent[AI Agent]
        RAG[RAG Pipeline]
        Tools[Tool Registry]
    end
    
    subgraph "Auth0 Services"
        Auth0[Auth0 Tenant]
        Vault[Token Vault]
        Claims[Custom Claims]
    end
    
    React --> Auth0SDK
    Auth0SDK --> Auth0
    Auth0 --> Claims
    
    React --> API
    API --> JWT
    JWT --> Auth0
    
    API --> Agent
    Agent --> RAG
    Agent --> Tools
    
    Tools --> TokenVault
    TokenVault --> Vault
    
    RAG --> JWT
```

## 🎯 Demo Scenarios

### Scenario 1: Role-Based Tool Access
- **Security Analyst**: Basic SIEM queries only
- **Incident Manager**: Advanced threat intelligence access
- **Security Admin**: Complete system access

### Scenario 2: Knowledge Authorization
- Same query, different responses based on user clearance level
- Document classification filtering in real-time
- Audit trail of all knowledge access

### Scenario 3: Multi-User Collaboration
- Real-time incident collaboration with role-based information sharing
- Task assignment based on user capabilities
- Secure information flow during critical incidents

## 🔒 Security Features

- **Multi-Layer Authorization**: JWT validation, permission checking, response filtering
- **Comprehensive Auditing**: Complete trail of AI interactions and tool usage
- **Data Classification**: Automatic document classification with access controls
- **Token Security**: Secure external API access through Token Vault
- **Session Management**: Encrypted session storage with proper expiration

## 🚀 Quick Start

1. **Clone Repository**
   ```bash
   git clone <repository-url>
   cd securebot-incident-response
   ```

2. **Configure Auth0**
   - Follow [Auth0 Setup Guide](auth0-setup.md)
   - Set up Token Vault with demo tokens

3. **Install Dependencies**
   ```bash
   npm run install:all
   ```

4. **Start Development**
   ```bash
   docker-compose up postgres redis -d
   npm run dev
   ```

5. **Test Authentication**
   - Visit http://localhost:3000
   - Login with demo users
   - Test different role capabilities

## 📞 Support

- **Documentation Issues**: Check existing docs or create GitHub issue
- **Setup Problems**: Review [Troubleshooting](setup.md#troubleshooting) section
- **Auth0 Configuration**: Refer to [Auth0 Setup Guide](auth0-setup.md)
- **API Questions**: See [API Documentation](api.md) and [Postman Collection](postman/SecureBot_API.json)

## 🤝 Contributing

1. Review [Project Structure](project-structure.md)
2. Follow security best practices outlined in [Security Architecture](security.md)
3. Test Auth0 integration points thoroughly
4. Update documentation for any new features

This documentation provides everything needed to understand, deploy, and extend SecureBot's Auth0 for AI capabilities.