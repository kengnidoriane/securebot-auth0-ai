# SecureBot Demo Scenarios

This document outlines compelling demo scenarios that showcase Auth0 for AI capabilities in SecureBot.

## Overview

SecureBot demonstrates three core Auth0 for AI capabilities:
1. **User Authentication**: Secure human authentication before AI agent interaction
2. **Tool Control**: Managed API access through Auth0 Token Vault
3. **Knowledge Limiting**: Fine-grained authorization for RAG pipeline data access

## Demo User Accounts

### Sarah Chen - Security Analyst
- **Email**: sarah.analyst@securebot-demo.com
- **Role**: `security_analyst`
- **Permissions**: 
  - Basic SIEM queries
  - Public and internal document access
  - Standard incident management
- **Demo Focus**: Shows role-based tool limitations and knowledge filtering

### Mike Rodriguez - Incident Manager
- **Email**: mike.manager@securebot-demo.com
- **Role**: `incident_manager`
- **Permissions**:
  - Advanced SIEM and threat intelligence tools
  - Confidential document access
  - Full incident management and task assignment
- **Demo Focus**: Demonstrates expanded tool access and management capabilities

### Alex Thompson - Security Admin
- **Email**: admin@securebot-demo.com
- **Role**: `security_admin`
- **Permissions**:
  - All security tools and APIs
  - Restricted document access
  - System administration and audit capabilities
- **Demo Focus**: Shows complete system access and administrative features

## Scenario 1: Role-Based Tool Access Control

**Duration**: 5 minutes  
**Focus**: Auth0 Token Vault integration for secure tool access

### Setup
1. Login as Sarah Chen (Security Analyst)
2. Navigate to the AI chat interface
3. Incident "Suspicious Login Activity" is already open

### Demo Script

**Narrator**: "Let's see how SecureBot ensures AI agents only access tools appropriate to each user's role."

1. **As Sarah (Analyst)**: 
   ```
   User: "Can you check our SIEM for any alerts related to the suspicious login incident?"
   AI: "I'll query the SIEM for login-related alerts. Let me check what I can access with your current permissions..."
   [Shows basic SIEM query results - limited to standard alerts]
   ```

2. **Switch to Mike (Manager)**:
   ```
   User: "Can you run a comprehensive threat intelligence check on those IP addresses?"
   AI: "I have access to advanced threat intelligence tools. Let me query multiple sources..."
   [Shows expanded results from threat intel APIs, correlation data]
   ```

3. **Switch to Alex (Admin)**:
   ```
   User: "Can you access the executive security briefing and cross-reference with current threats?"
   AI: "I can access restricted documents and all security tools. Analyzing executive briefing..."
   [Shows access to restricted documents and comprehensive analysis]
   ```

**Key Takeaway**: Each user gets different AI capabilities based on their Auth0 role claims, with Token Vault managing secure API access.

## Scenario 2: Knowledge-Based Authorization (RAG Pipeline)

**Duration**: 4 minutes  
**Focus**: Fine-grained document access control in AI responses

### Setup
1. Multiple documents uploaded with different classification levels
2. Demo the same query from different user roles

### Demo Script

**Narrator**: "Now let's see how SecureBot filters AI knowledge based on user authorization levels."

1. **As Sarah (Analyst)** - Query about incident response procedures:
   ```
   User: "What are our standard procedures for handling APT incidents?"
   AI: "Based on the incident response playbook I can access, here are the standard procedures..."
   [Shows response based only on 'internal' and 'public' classified documents]
   ```

2. **As Mike (Manager)** - Same query:
   ```
   User: "What are our standard procedures for handling APT incidents?"
   AI: "I can access additional threat intelligence reports. Here's a comprehensive response..."
   [Shows enhanced response including 'confidential' classified information]
   ```

3. **As Alex (Admin)** - Same query:
   ```
   User: "What are our standard procedures for handling APT incidents?"
   AI: "I have access to all security documentation including executive briefings..."
   [Shows complete response with 'restricted' information and strategic context]
   ```

**Key Takeaway**: The same AI query returns different information based on the user's document access permissions, ensuring sensitive information stays protected.

## Scenario 3: Multi-User Incident Collaboration

**Duration**: 6 minutes  
**Focus**: Real-time collaboration with role-based information sharing

### Setup
1. Critical incident "Malware Detection on Executive Workstation" is active
2. Multiple users working on the same incident
3. Real-time updates and notifications enabled

### Demo Script

**Narrator**: "Let's see how SecureBot facilitates secure collaboration during a critical incident."

1. **As Alex (Admin)** - Initial incident assessment:
   ```
   User: "I need a complete assessment of the CEO malware incident"
   AI: "I can access all available information about this critical incident..."
   [Shows comprehensive analysis with restricted details about executive impact]
   ```

2. **As Mike (Manager)** - Task assignment:
   ```
   User: "Create tasks for the forensic response and assign them appropriately"
   AI: "I'll create tasks based on our incident response procedures and team capabilities..."
   [Shows task creation with role-appropriate assignments]
   ```

3. **As Sarah (Analyst)** - Technical analysis:
   ```
   User: "What technical details can you share about the malware family?"
   AI: "Based on the information I can access for your role..."
   [Shows filtered technical details, no executive impact information]
   ```

4. **Real-time updates**: Show notifications and updates flowing between users with appropriate filtering

**Key Takeaway**: Teams can collaborate effectively while maintaining information boundaries based on roles and clearance levels.

## Scenario 4: Audit Trail and Compliance

**Duration**: 3 minutes  
**Focus**: Comprehensive logging of AI interactions and tool usage

### Setup
1. Previous scenarios have generated audit logs
2. Admin dashboard shows audit trail

### Demo Script

**Narrator**: "SecureBot maintains complete audit trails for compliance and security monitoring."

1. **Show Audit Dashboard**:
   - AI interaction logs with user roles
   - Tool access attempts and results
   - Document access patterns
   - Failed authorization attempts

2. **Demonstrate Compliance Reporting**:
   - Generate report showing who accessed what information
   - Show tool usage by role
   - Highlight any security anomalies

**Key Takeaway**: Every AI interaction is logged with full context for compliance and security monitoring.

## Technical Demo Points

### Auth0 Integration Highlights
1. **JWT Token Validation**: Show token inspection and role extraction
2. **Token Vault Configuration**: Demonstrate secure API token management
3. **Custom Claims**: Show how roles and permissions are embedded in tokens

### AI Agent Security Features
1. **Permission Checking**: Show code that validates user permissions before tool access
2. **Response Filtering**: Demonstrate how AI responses are filtered based on user roles
3. **Context Isolation**: Show how user sessions maintain separate contexts

### Real-World Applications
1. **SOC Operations**: Multi-tier analyst structure with appropriate tool access
2. **Incident Response**: Cross-functional teams with role-based information sharing
3. **Compliance**: Audit trails for regulatory requirements

## Demo Environment Setup

### Prerequisites
1. Auth0 tenant configured with custom claims
2. Token Vault set up with demo API tokens
3. Demo data seeded in database
4. All services running and healthy

### Quick Start Commands
```bash
# Seed demo data
npm run seed-demo

# Start all services
docker-compose up -d

# Verify health
curl http://localhost:3001/health
curl http://localhost:8001/health
```

### Demo URLs
- **Frontend**: http://localhost:3000
- **API Documentation**: http://localhost:3001/api-docs
- **AI Service**: http://localhost:8001/docs

## Troubleshooting

### Common Issues
1. **Auth0 Configuration**: Ensure custom claims are properly configured
2. **Token Vault**: Verify API tokens are accessible
3. **Database**: Confirm demo data is seeded correctly

### Reset Demo Environment
```bash
# Reset database and reseed
npm run reset-demo
npm run seed-demo
```

This demo showcases how Auth0 for AI enables secure, role-based AI agent interactions in enterprise security operations.