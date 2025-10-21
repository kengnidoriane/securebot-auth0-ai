# Auth0 for AI Integration Deep Dive

This document provides a comprehensive technical overview of how SecureBot implements Auth0 for AI capabilities, demonstrating enterprise-ready AI applications with proper governance and control.

## Table of Contents

- [Overview](#overview)
- [Authentication Flow](#authentication-flow)
- [Token Vault Integration](#token-vault-integration)
- [RAG Pipeline Authorization](#rag-pipeline-authorization)
- [Implementation Details](#implementation-details)
- [Security Considerations](#security-considerations)
- [Best Practices](#best-practices)

## Overview

SecureBot showcases all three core Auth0 for AI capabilities:

1. **🔐 User Authentication**: Secure human authentication before AI agent interaction
2. **🛠️ Tool Control**: Managed API access through Auth0 Token Vault
3. **📚 Knowledge Limiting**: Fine-grained authorization for RAG pipeline data access

## Authentication Flow

### Complete Authentication Sequence

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Auth0
    participant Backend
    participant TokenVault
    participant AIAgent
    participant ExternalAPI
    
    User->>Frontend: Access SecureBot
    Frontend->>Auth0: Redirect to Universal Login
    Auth0->>User: Authentication Challenge (MFA)
    User->>Auth0: Provide Credentials
    Auth0->>Auth0: Validate & Generate JWT
    Note over Auth0: Add custom claims for role/permissions
    Auth0->>Frontend: JWT with Custom Claims
    Frontend->>Backend: API Request + JWT
    Backend->>Backend: Validate JWT Signature
    Backend->>Backend: Extract Role Claims
    Backend->>AIAgent: Request with User Context
    AIAgent->>Backend: Check Tool Permissions
    Backend->>TokenVault: Request Role-Appropriate Token
    TokenVault->>Backend: Return Authorized Token
    Backend->>ExternalAPI: API Call with Token
    ExternalAPI->>Backend: Filtered Response
    Backend->>AIAgent: Tool Response
    AIAgent->>Backend: Filtered AI Response
    Backend->>Frontend: Authorized Data
    Frontend->>User: Role-Based UI
```

### JWT Token Structure with Custom Claims

```json
{
  "header": {
    "alg": "RS256",
    "typ": "JWT",
    "kid": "auth0-key-id"
  },
  "payload": {
    "iss": "https://securebot-demo.auth0.com/",
    "sub": "auth0|user123",
    "aud": "https://securebot-api",
    "exp": 1640995200,
    "iat": 1640908800,
    "https://securebot.app/role": "incident_manager",
    "https://securebot.app/permissions": [
      "read:incidents",
      "create:incidents",
      "update:incidents",
      "assign:tasks",
      "use:advanced_tools",
      "access:restricted_knowledge"
    ],
    "https://securebot.app/department": "security_operations",
    "https://securebot.app/clearance_level": "confidential",
    "https://securebot.app/tools": [
      "siem_advanced",
      "threat_intel_premium",
      "ticketing_system"
    ]
  }
}
```

### Auth0 Action for Custom Claims

```javascript
/**
 * Auth0 Action: Add SecureBot Custom Claims
 * Trigger: Login Flow
 */
exports.onExecutePostLogin = async (event, api) => {
  const namespace = 'https://securebot.app/';
  
  // Determine user role based on email domain or metadata
  const userRole = determineUserRole(event.user);
  
  // Get role-based permissions
  const permissions = getRolePermissions(userRole);
  
  // Get authorized tools for this role
  const authorizedTools = getAuthorizedTools(userRole);
  
  // Add custom claims to both ID and Access tokens
  api.idToken.setCustomClaim(`${namespace}role`, userRole);
  api.accessToken.setCustomClaim(`${namespace}role`, userRole);
  
  api.idToken.setCustomClaim(`${namespace}permissions`, permissions);
  api.accessToken.setCustomClaim(`${namespace}permissions`, permissions);
  
  api.idToken.setCustomClaim(`${namespace}tools`, authorizedTools);
  api.accessToken.setCustomClaim(`${namespace}tools`, authorizedTools);
  
  // Add clearance level for document access
  const clearanceLevel = getClearanceLevel(userRole);
  api.idToken.setCustomClaim(`${namespace}clearance_level`, clearanceLevel);
  api.accessToken.setCustomClaim(`${namespace}clearance_level`, clearanceLevel);
  
  // Add department for organizational filtering
  const department = event.user.user_metadata?.department || 'security_operations';
  api.idToken.setCustomClaim(`${namespace}department`, department);
  api.accessToken.setCustomClaim(`${namespace}department`, department);
};

function determineUserRole(user) {
  // Role determination logic based on email, metadata, or external systems
  if (user.email.includes('admin@')) return 'security_admin';
  if (user.email.includes('manager@')) return 'incident_manager';
  return 'security_analyst';
}

function getRolePermissions(role) {
  const rolePermissions = {
    'security_analyst': [
      'read:incidents',
      'create:incidents',
      'use:basic_tools',
      'access:public_knowledge',
      'access:internal_knowledge'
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

function getAuthorizedTools(role) {
  const toolAccess = {
    'security_analyst': ['siem_basic', 'ticketing_standard'],
    'incident_manager': ['siem_advanced', 'threat_intel_premium', 'ticketing_system'],
    'security_admin': ['all_tools', 'admin_tools', 'system_management']
  };
  
  return toolAccess[role] || toolAccess['security_analyst'];
}

function getClearanceLevel(role) {
  const clearanceLevels = {
    'security_analyst': 'internal',
    'incident_manager': 'confidential',
    'security_admin': 'restricted'
  };
  
  return clearanceLevels[role] || 'internal';
}
```

## Token Vault Integration

### Token Vault Configuration

SecureBot uses Auth0 Token Vault to securely manage external API tokens with role-based access control.

#### Token Vault Setup

```json
{
  "tokens": {
    "siem_api_basic": {
      "description": "Basic SIEM API access for analysts",
      "token_type": "bearer",
      "roles": ["security_analyst", "incident_manager", "security_admin"],
      "scopes": ["read:alerts", "read:logs"],
      "rotation_policy": "30_days"
    },
    "siem_api_advanced": {
      "description": "Advanced SIEM API with query capabilities",
      "token_type": "bearer",
      "roles": ["incident_manager", "security_admin"],
      "scopes": ["read:alerts", "read:logs", "create:queries", "read:raw_data"],
      "rotation_policy": "30_days"
    },
    "threat_intel_premium": {
      "description": "Premium threat intelligence API",
      "token_type": "api_key",
      "roles": ["incident_manager", "security_admin"],
      "scopes": ["read:indicators", "read:reports", "read:attribution"],
      "rotation_policy": "60_days"
    },
    "admin_tools": {
      "description": "Administrative tools and system management",
      "token_type": "bearer",
      "roles": ["security_admin"],
      "scopes": ["admin:all"],
      "rotation_policy": "15_days"
    }
  }
}
```

### Token Vault Client Implementation

```python
import httpx
import jwt
from typing import Optional, Dict, Any

class TokenVaultClient:
    def __init__(self, auth0_domain: str, client_id: str, client_secret: str):
        self.auth0_domain = auth0_domain
        self.client_id = client_id
        self.client_secret = client_secret
        self.base_url = f"https://{auth0_domain}/api/v2/token-vault"
        self._access_token = None
    
    async def get_management_token(self) -> str:
        """Get Auth0 Management API token for Token Vault access"""
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"https://{self.auth0_domain}/oauth/token",
                json={
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "audience": f"https://{self.auth0_domain}/api/v2/",
                    "grant_type": "client_credentials"
                }
            )
            response.raise_for_status()
            return response.json()["access_token"]
    
    async def get_token(self, token_name: str, user_role: str, user_permissions: list) -> Optional[str]:
        """
        Retrieve a token from Token Vault based on user role and permissions
        """
        if not self._access_token:
            self._access_token = await self.get_management_token()
        
        # Check if user has permission for this token
        if not self._has_token_permission(token_name, user_role, user_permissions):
            raise PermissionError(f"User role '{user_role}' not authorized for token '{token_name}'")
        
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/tokens/{token_name}",
                headers={
                    "Authorization": f"Bearer {self._access_token}",
                    "Content-Type": "application/json"
                },
                params={
                    "user_role": user_role,
                    "requested_scopes": ",".join(self._get_required_scopes(token_name))
                }
            )
            
            if response.status_code == 200:
                token_data = response.json()
                return token_data.get("access_token")
            elif response.status_code == 403:
                raise PermissionError(f"Access denied for token '{token_name}'")
            else:
                response.raise_for_status()
    
    def _has_token_permission(self, token_name: str, user_role: str, user_permissions: list) -> bool:
        """Check if user role has permission for the requested token"""
        token_permissions = {
            "siem_api_basic": ["security_analyst", "incident_manager", "security_admin"],
            "siem_api_advanced": ["incident_manager", "security_admin"],
            "threat_intel_premium": ["incident_manager", "security_admin"],
            "admin_tools": ["security_admin"]
        }
        
        allowed_roles = token_permissions.get(token_name, [])
        return user_role in allowed_roles
    
    def _get_required_scopes(self, token_name: str) -> list:
        """Get required scopes for token"""
        token_scopes = {
            "siem_api_basic": ["read:alerts", "read:logs"],
            "siem_api_advanced": ["read:alerts", "read:logs", "create:queries"],
            "threat_intel_premium": ["read:indicators", "read:reports"],
            "admin_tools": ["admin:all"]
        }
        
        return token_scopes.get(token_name, [])
```

### Tool Registry with Token Vault Integration

```python
from typing import Dict, Any, Optional
from dataclasses import dataclass

@dataclass
class ToolConfig:
    name: str
    description: str
    required_permissions: list
    token_name: str
    api_endpoint: str
    required_role: str

class ToolRegistry:
    def __init__(self, token_vault_client: TokenVaultClient):
        self.token_vault = token_vault_client
        self.tools = {
            "siem_query": ToolConfig(
                name="siem_query",
                description="Query SIEM for security alerts and logs",
                required_permissions=["use:basic_tools"],
                token_name="siem_api_basic",
                api_endpoint="https://siem-api.company.com/v1/query",
                required_role="security_analyst"
            ),
            "advanced_siem_query": ToolConfig(
                name="advanced_siem_query",
                description="Advanced SIEM queries with raw data access",
                required_permissions=["use:advanced_tools"],
                token_name="siem_api_advanced",
                api_endpoint="https://siem-api.company.com/v1/advanced-query",
                required_role="incident_manager"
            ),
            "threat_intel_lookup": ToolConfig(
                name="threat_intel_lookup",
                description="Lookup threat intelligence information",
                required_permissions=["use:advanced_tools"],
                token_name="threat_intel_premium",
                api_endpoint="https://threat-intel-api.company.com/v1/lookup",
                required_role="incident_manager"
            )
        }
    
    async def execute_tool(self, tool_name: str, user_context: Dict[str, Any], parameters: Dict[str, Any]) -> Dict[str, Any]:
        """Execute a tool with proper authorization and token management"""
        
        # Get tool configuration
        tool_config = self.tools.get(tool_name)
        if not tool_config:
            raise ValueError(f"Unknown tool: {tool_name}")
        
        # Check user permissions
        user_permissions = user_context.get("permissions", [])
        if not any(perm in user_permissions for perm in tool_config.required_permissions):
            raise PermissionError(f"Insufficient permissions for tool: {tool_name}")
        
        # Check role requirements
        user_role = user_context.get("role")
        if not self._role_hierarchy_check(user_role, tool_config.required_role):
            raise PermissionError(f"Role '{user_role}' insufficient for tool: {tool_name}")
        
        # Get token from Token Vault
        try:
            token = await self.token_vault.get_token(
                tool_config.token_name,
                user_role,
                user_permissions
            )
        except PermissionError as e:
            raise PermissionError(f"Token Vault access denied: {str(e)}")
        
        # Execute tool with token
        result = await self._execute_external_api(
            tool_config.api_endpoint,
            token,
            parameters
        )
        
        # Filter results based on user clearance
        filtered_result = self._filter_tool_response(result, user_context)
        
        return {
            "tool": tool_name,
            "success": True,
            "data": filtered_result,
            "token_used": tool_config.token_name,
            "user_role": user_role
        }
    
    def _role_hierarchy_check(self, user_role: str, required_role: str) -> bool:
        """Check if user role meets minimum requirement"""
        role_hierarchy = {
            "security_analyst": 1,
            "incident_manager": 2,
            "security_admin": 3
        }
        
        user_level = role_hierarchy.get(user_role, 0)
        required_level = role_hierarchy.get(required_role, 0)
        
        return user_level >= required_level
    
    async def _execute_external_api(self, endpoint: str, token: str, parameters: Dict[str, Any]) -> Dict[str, Any]:
        """Execute external API call with token"""
        async with httpx.AsyncClient() as client:
            response = await client.post(
                endpoint,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json"
                },
                json=parameters
            )
            response.raise_for_status()
            return response.json()
    
    def _filter_tool_response(self, response: Dict[str, Any], user_context: Dict[str, Any]) -> Dict[str, Any]:
        """Filter tool response based on user clearance level"""
        clearance_level = user_context.get("clearance_level", "internal")
        
        # Apply clearance-based filtering
        if clearance_level == "internal":
            # Remove sensitive fields for basic users
            filtered_response = {k: v for k, v in response.items() 
                               if k not in ["executive_summary", "strategic_impact"]}
        elif clearance_level == "confidential":
            # Remove only restricted fields
            filtered_response = {k: v for k, v in response.items() 
                               if k not in ["board_briefing", "ceo_notes"]}
        else:
            # Full access for restricted clearance
            filtered_response = response
        
        return filtered_response
```

## RAG Pipeline Authorization

### Document Classification and Access Control

```python
from typing import List, Dict, Any, Optional
import numpy as np
from dataclasses import dataclass

@dataclass
class DocumentMetadata:
    id: str
    filename: str
    classification: str  # public, internal, confidential, restricted
    department: str
    access_control_list: List[str]
    tags: List[str]
    created_at: str
    created_by: str

class AuthorizedRAGPipeline:
    def __init__(self, vector_db, document_store, embedding_model):
        self.vector_db = vector_db
        self.document_store = document_store
        self.embedding_model = embedding_model
        self.classification_hierarchy = {
            'public': 0,
            'internal': 1,
            'confidential': 2,
            'restricted': 3
        }
    
    async def query_knowledge(self, 
                            query: str, 
                            user_context: Dict[str, Any], 
                            top_k: int = 10) -> List[Dict[str, Any]]:
        """
        Query knowledge base with authorization filtering
        """
        # Build authorization filter based on user context
        auth_filter = self._build_authorization_filter(user_context)
        
        # Generate query embedding
        query_embedding = await self.embedding_model.embed_query(query)
        
        # Search vector database with authorization constraints
        vector_results = await self.vector_db.similarity_search(
            query_vector=query_embedding,
            filter=auth_filter,
            top_k=top_k * 2  # Get more results to account for filtering
        )
        
        # Retrieve and authorize full documents
        authorized_documents = []
        filtered_count = 0
        
        for result in vector_results:
            document = await self.document_store.get_document(result.document_id)
            
            if self._is_document_authorized(document, user_context):
                # Apply field-level filtering
                filtered_document = self._filter_document_content(document, user_context)
                
                authorized_documents.append({
                    "content": filtered_document.content,
                    "metadata": filtered_document.metadata,
                    "relevance_score": result.score,
                    "source": document.filename,
                    "classification": document.classification
                })
            else:
                filtered_count += 1
            
            if len(authorized_documents) >= top_k:
                break
        
        # Log knowledge access for audit
        await self._log_knowledge_access(
            user_context=user_context,
            query=query,
            documents_accessed=[doc["metadata"]["id"] for doc in authorized_documents],
            documents_filtered=filtered_count
        )
        
        return authorized_documents
    
    def _build_authorization_filter(self, user_context: Dict[str, Any]) -> Dict[str, Any]:
        """Build vector database filter based on user authorization"""
        user_clearance = user_context.get("clearance_level", "internal")
        user_department = user_context.get("department", "security_operations")
        user_id = user_context.get("user_id")
        user_role = user_context.get("role")
        
        # Get allowed classification levels
        user_clearance_level = self.classification_hierarchy.get(user_clearance, 1)
        allowed_classifications = [
            level for level, value in self.classification_hierarchy.items()
            if value <= user_clearance_level
        ]
        
        return {
            "classification": {"$in": allowed_classifications},
            "$or": [
                {"department": user_department},
                {"department": "all"},
                {"access_control_list": {"$in": [user_id, user_role]}}
            ]
        }
    
    def _is_document_authorized(self, document: DocumentMetadata, user_context: Dict[str, Any]) -> bool:
        """Check if user is authorized to access document"""
        user_clearance = user_context.get("clearance_level", "internal")
        user_department = user_context.get("department", "security_operations")
        user_id = user_context.get("user_id")
        user_role = user_context.get("role")
        
        # Check classification level
        doc_classification_level = self.classification_hierarchy.get(document.classification, 3)
        user_clearance_level = self.classification_hierarchy.get(user_clearance, 1)
        
        if doc_classification_level > user_clearance_level:
            return False
        
        # Check department access
        if document.department not in ["all", user_department]:
            return False
        
        # Check access control list
        if document.access_control_list:
            if not any(acl in [user_id, user_role, "all"] for acl in document.access_control_list):
                return False
        
        return True
    
    def _filter_document_content(self, document: DocumentMetadata, user_context: Dict[str, Any]) -> DocumentMetadata:
        """Apply field-level filtering to document content"""
        user_clearance = user_context.get("clearance_level", "internal")
        
        # Create filtered copy of document
        filtered_doc = DocumentMetadata(
            id=document.id,
            filename=document.filename,
            classification=document.classification,
            department=document.department,
            access_control_list=document.access_control_list,
            tags=document.tags,
            created_at=document.created_at,
            created_by=document.created_by
        )
        
        # Apply content filtering based on clearance level
        if user_clearance == "internal":
            # Remove executive summary and strategic sections
            filtered_content = self._remove_sensitive_sections(
                document.content, 
                ["executive_summary", "strategic_impact", "board_notes"]
            )
        elif user_clearance == "confidential":
            # Remove only restricted sections
            filtered_content = self._remove_sensitive_sections(
                document.content, 
                ["board_notes", "ceo_briefing"]
            )
        else:
            # Full access for restricted clearance
            filtered_content = document.content
        
        filtered_doc.content = filtered_content
        return filtered_doc
    
    def _remove_sensitive_sections(self, content: str, sensitive_sections: List[str]) -> str:
        """Remove sensitive sections from document content"""
        filtered_content = content
        
        for section in sensitive_sections:
            # Use regex to find and replace sensitive sections
            import re
            pattern = rf"(?i)## {section}.*?(?=## |\Z)"
            filtered_content = re.sub(
                pattern, 
                f"## {section.replace('_', ' ').title()}\n[REDACTED - INSUFFICIENT CLEARANCE]\n\n", 
                filtered_content, 
                flags=re.DOTALL
            )
        
        return filtered_content
    
    async def _log_knowledge_access(self, 
                                  user_context: Dict[str, Any], 
                                  query: str, 
                                  documents_accessed: List[str], 
                                  documents_filtered: int):
        """Log knowledge access for audit purposes"""
        audit_entry = {
            "user_id": user_context.get("user_id"),
            "user_role": user_context.get("role"),
            "clearance_level": user_context.get("clearance_level"),
            "query": query,
            "documents_accessed": documents_accessed,
            "documents_filtered": documents_filtered,
            "timestamp": datetime.utcnow().isoformat(),
            "session_id": user_context.get("session_id")
        }
        
        # Store in audit log
        await self.document_store.create_audit_log(audit_entry)
```

## Implementation Details

### Backend JWT Validation Middleware

```javascript
const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');

const client = jwksClient({
  jwksUri: `https://${process.env.AUTH0_DOMAIN}/.well-known/jwks.json`,
  requestHeaders: {},
  timeout: 30000,
});

const getKey = (header, callback) => {
  client.getSigningKey(header.kid, (err, key) => {
    const signingKey = key.publicKey || key.rsaPublicKey;
    callback(null, signingKey);
  });
};

const validateAuth0Token = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    // Verify token with Auth0 public key
    const decoded = await new Promise((resolve, reject) => {
      jwt.verify(token, getKey, {
        audience: process.env.AUTH0_AUDIENCE,
        issuer: `https://${process.env.AUTH0_DOMAIN}/`,
        algorithms: ['RS256']
      }, (err, decoded) => {
        if (err) reject(err);
        else resolve(decoded);
      });
    });

    // Extract custom claims
    const namespace = 'https://securebot.app/';
    const userContext = {
      user_id: decoded.sub,
      role: decoded[`${namespace}role`],
      permissions: decoded[`${namespace}permissions`] || [],
      clearance_level: decoded[`${namespace}clearance_level`],
      department: decoded[`${namespace}department`],
      tools: decoded[`${namespace}tools`] || []
    };

    // Attach user context to request
    req.user = userContext;
    next();

  } catch (error) {
    console.error('Token validation error:', error);
    return res.status(401).json({ 
      error: 'Invalid token',
      details: error.message 
    });
  }
};

module.exports = { validateAuth0Token };
```

### AI Agent Integration

```python
from langchain.agents import AgentExecutor, create_openai_functions_agent
from langchain.prompts import ChatPromptTemplate
from langchain_openai import ChatOpenAI

class SecureBotAgent:
    def __init__(self, tool_registry: ToolRegistry, rag_pipeline: AuthorizedRAGPipeline):
        self.tool_registry = tool_registry
        self.rag_pipeline = rag_pipeline
        self.llm = ChatOpenAI(model="gpt-4", temperature=0)
        
    async def process_query(self, query: str, user_context: Dict[str, Any]) -> Dict[str, Any]:
        """Process user query with role-based tool and knowledge access"""
        
        # Create role-aware system prompt
        system_prompt = self._create_role_aware_prompt(user_context)
        
        # Get authorized knowledge context
        knowledge_context = await self.rag_pipeline.query_knowledge(
            query=query,
            user_context=user_context,
            top_k=5
        )
        
        # Get available tools for user role
        available_tools = self._get_available_tools(user_context)
        
        # Create agent with authorized tools
        agent = create_openai_functions_agent(
            llm=self.llm,
            tools=available_tools,
            prompt=ChatPromptTemplate.from_messages([
                ("system", system_prompt),
                ("human", "{input}"),
                ("placeholder", "{agent_scratchpad}")
            ])
        )
        
        agent_executor = AgentExecutor(
            agent=agent,
            tools=available_tools,
            verbose=True,
            return_intermediate_steps=True
        )
        
        # Execute agent with context
        result = await agent_executor.ainvoke({
            "input": query,
            "knowledge_context": knowledge_context,
            "user_role": user_context["role"],
            "user_permissions": user_context["permissions"]
        })
        
        # Filter response based on user clearance
        filtered_response = self._filter_ai_response(result["output"], user_context)
        
        return {
            "response": filtered_response,
            "tools_used": self._extract_tools_used(result["intermediate_steps"]),
            "knowledge_accessed": [doc["source"] for doc in knowledge_context],
            "user_role": user_context["role"],
            "filtered": filtered_response != result["output"]
        }
    
    def _create_role_aware_prompt(self, user_context: Dict[str, Any]) -> str:
        """Create system prompt based on user role and permissions"""
        role = user_context["role"]
        permissions = user_context["permissions"]
        clearance_level = user_context["clearance_level"]
        
        base_prompt = f"""
        You are SecureBot, an AI security assistant. You are helping a {role} with {clearance_level} clearance level.
        
        Your capabilities are limited by the user's role and permissions:
        - Role: {role}
        - Permissions: {', '.join(permissions)}
        - Clearance Level: {clearance_level}
        
        IMPORTANT SECURITY GUIDELINES:
        1. Only use tools the user is authorized to access
        2. Filter responses based on user's clearance level
        3. Never reveal information above the user's authorization level
        4. Log all tool usage for audit purposes
        
        Available knowledge is filtered based on the user's clearance level.
        Only provide information the user is authorized to see.
        """
        
        if role == "security_analyst":
            base_prompt += """
            As a Security Analyst assistant:
            - Focus on technical analysis and basic incident response
            - Use standard SIEM queries and basic tools
            - Provide operational guidance within your clearance level
            """
        elif role == "incident_manager":
            base_prompt += """
            As an Incident Manager assistant:
            - Provide advanced threat analysis and management guidance
            - Use advanced tools for comprehensive incident response
            - Help with task assignment and team coordination
            """
        elif role == "security_admin":
            base_prompt += """
            As a Security Administrator assistant:
            - Provide complete system analysis and strategic guidance
            - Access all available tools and administrative functions
            - Help with policy decisions and organizational security
            """
        
        return base_prompt
    
    def _get_available_tools(self, user_context: Dict[str, Any]) -> List:
        """Get tools available to user based on role and permissions"""
        user_tools = user_context.get("tools", [])
        available_tools = []
        
        for tool_name in user_tools:
            if tool_name in self.tool_registry.tools:
                # Create tool wrapper with user context
                tool_wrapper = self._create_tool_wrapper(tool_name, user_context)
                available_tools.append(tool_wrapper)
        
        return available_tools
    
    def _create_tool_wrapper(self, tool_name: str, user_context: Dict[str, Any]):
        """Create a tool wrapper that includes user context"""
        async def tool_function(**kwargs):
            return await self.tool_registry.execute_tool(
                tool_name=tool_name,
                user_context=user_context,
                parameters=kwargs
            )
        
        tool_config = self.tool_registry.tools[tool_name]
        tool_function.__name__ = tool_name
        tool_function.__doc__ = tool_config.description
        
        return tool_function
    
    def _filter_ai_response(self, response: str, user_context: Dict[str, Any]) -> str:
        """Filter AI response based on user clearance level"""
        clearance_level = user_context.get("clearance_level", "internal")
        
        # Define sensitive patterns by clearance level
        sensitive_patterns = {
            "internal": [
                r"(?i)(executive|ceo|board|strategic|confidential)",
                r"(?i)(salary|compensation|budget|financial)"
            ],
            "confidential": [
                r"(?i)(board meeting|executive session|ceo briefing)",
                r"(?i)(merger|acquisition|strategic partnership)"
            ]
        }
        
        patterns_to_filter = []
        if clearance_level == "internal":
            patterns_to_filter.extend(sensitive_patterns["internal"])
            patterns_to_filter.extend(sensitive_patterns["confidential"])
        elif clearance_level == "confidential":
            patterns_to_filter.extend(sensitive_patterns["confidential"])
        
        # Apply filtering
        filtered_response = response
        for pattern in patterns_to_filter:
            import re
            filtered_response = re.sub(
                pattern,
                "[REDACTED - INSUFFICIENT CLEARANCE]",
                filtered_response
            )
        
        return filtered_response
```

## Security Considerations

### Token Security
- JWT tokens are validated against Auth0 public keys
- Custom claims are cryptographically signed
- Token expiration and refresh handled securely
- Token Vault provides automatic rotation

### Authorization Enforcement
- Multiple layers of authorization checking
- Role-based access control at API level
- Tool-level permission validation
- Document-level access control

### Audit and Compliance
- Complete audit trail of all AI interactions
- Tool usage logging with user context
- Knowledge access tracking
- Compliance reporting capabilities

## Best Practices

### 1. Principle of Least Privilege
- Users get minimum necessary permissions
- Tools are restricted by role requirements
- Knowledge access is limited by clearance level

### 2. Defense in Depth
- Multiple authorization layers
- Token validation at multiple points
- Response filtering as final safeguard

### 3. Comprehensive Auditing
- Log all user actions and AI interactions
- Track tool usage and knowledge access
- Monitor for anomalous behavior

### 4. Secure Token Management
- Use Auth0 Token Vault for external APIs
- Implement automatic token rotation
- Monitor token usage patterns

This implementation demonstrates how Auth0 for AI enables enterprise-ready AI applications with proper governance, security, and compliance controls.