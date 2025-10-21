# Project Structure

This document outlines the comprehensive structure of the SecureBot project and explains the purpose of each component in demonstrating Auth0 for AI capabilities.

## Overview

SecureBot is organized as a monorepo with three main services showcasing Auth0 for AI integration:
- **Frontend**: React application with Auth0 authentication and role-based UI
- **Backend**: Express.js API server with JWT validation and Token Vault integration  
- **AI Service**: FastAPI service with LangChain and authorization-aware RAG pipeline

## Auth0 for AI Integration Points

This project demonstrates all three Auth0 for AI capabilities:

### 1. User Authentication (`frontend/` + `backend/src/middleware/auth.ts`)
- Auth0 Universal Login integration
- JWT token validation with custom claims
- Role-based access control enforcement
- Session management with secure token refresh

### 2. Tool Control (`ai-service/src/services/token_vault_client.py`)
- Auth0 Token Vault integration for external API access
- Role-based token retrieval and management
- Automatic token rotation and security
- Comprehensive audit logging of tool usage

### 3. Knowledge Limiting (`ai-service/src/services/rag_service.py`)
- Authorization-aware RAG pipeline
- Document classification and access control
- User clearance-based content filtering
- Fine-grained knowledge access permissions

## Complete Directory Structure

```
securebot-incident-response/
├── .kiro/                   # Kiro IDE specifications
│   └── specs/
│       └── securebot-incident-response/
│           ├── requirements.md    # Feature requirements
│           ├── design.md         # System design
│           └── tasks.md          # Implementation tasks
│
├── frontend/                # React frontend application
│   ├── src/
│   │   ├── components/      # React components
│   │   │   ├── auth/       # Authentication components
│   │   │   ├── chat/       # AI chat interface
│   │   │   ├── incidents/  # Incident management UI
│   │   │   ├── documents/  # Document management UI
│   │   │   ├── audit/      # Audit and compliance UI
│   │   │   ├── notifications/ # Real-time notifications
│   │   │   ├── layout/     # Layout components
│   │   │   └── common/     # Shared components
│   │   ├── pages/          # Page components
│   │   ├── services/       # API and service clients
│   │   ├── contexts/       # React contexts (Auth, Chat)
│   │   ├── types/          # TypeScript type definitions
│   │   └── config/         # Configuration files
│   ├── public/             # Static assets
│   ├── Dockerfile          # Production container
│   ├── nginx.conf          # Production web server config
│   └── package.json        # Frontend dependencies
│
├── backend/                 # Express.js backend API
│   ├── src/
│   │   ├── routes/         # API route handlers
│   │   │   ├── auth.ts     # Authentication endpoints
│   │   │   ├── ai.ts       # AI agent endpoints
│   │   │   ├── incidents.ts # Incident management
│   │   │   ├── documents.ts # Document management
│   │   │   ├── audit.ts    # Audit endpoints
│   │   │   └── notifications.ts # Notification endpoints
│   │   ├── middleware/     # Express middleware
│   │   │   ├── auth.ts     # JWT validation
│   │   │   ├── auditMiddleware.ts # Audit logging
│   │   │   └── errorHandler.ts # Error handling
│   │   ├── services/       # Business logic services
│   │   │   ├── auth0Service.ts # Auth0 integration
│   │   │   ├── authorizationService.ts # RBAC logic
│   │   │   ├── tokenVaultService.ts # Token Vault client
│   │   │   ├── auditService.ts # Audit logging
│   │   │   ├── notificationService.ts # Notifications
│   │   │   ├── sessionService.ts # Session management
│   │   │   └── websocketService.ts # Real-time features
│   │   ├── models/         # Data models
│   │   ├── repositories/   # Data access layer
│   │   │   ├── base/       # Base repository pattern
│   │   │   ├── UserRepository.ts
│   │   │   ├── IncidentRepository.ts
│   │   │   ├── DocumentRepository.ts
│   │   │   └── AuditLogRepository.ts
│   │   ├── tests/          # Comprehensive test suite
│   │   │   ├── security/   # Security tests
│   │   │   └── e2e/        # End-to-end tests
│   │   └── utils/          # Utility functions
│   ├── prisma/             # Database schema and migrations
│   ├── Dockerfile          # Production container
│   ├── Dockerfile.dev      # Development container
│   └── package.json        # Backend dependencies
│
├── ai-service/              # FastAPI AI agent service
│   ├── src/
│   │   ├── services/       # AI and ML services
│   │   │   ├── ai_agent.py # Main AI agent logic
│   │   │   ├── rag_service.py # RAG pipeline with auth
│   │   │   ├── vector_db.py # Vector database client
│   │   │   ├── tool_registry.py # External tool management
│   │   │   ├── token_vault_client.py # Auth0 Token Vault
│   │   │   ├── session_manager.py # Session management
│   │   │   └── prompt_templates.py # AI prompts
│   │   ├── models/         # Request/response models
│   │   ├── core/           # Core configuration
│   │   ├── middleware/     # FastAPI middleware
│   │   └── tests/          # AI service tests
│   ├── requirements.txt    # Python dependencies
│   ├── requirements-basic.txt # Minimal dependencies
│   ├── requirements-simple.txt # Core dependencies
│   ├── Dockerfile          # Production container
│   ├── main.py            # FastAPI application entry point
│   └── validate_*.py      # Validation scripts
│
├── docs/                   # Comprehensive documentation
│   ├── api.md             # Complete API documentation
│   ├── setup.md           # Detailed setup instructions
│   ├── auth0-setup.md     # Auth0 configuration guide
│   ├── deployment.md      # Production deployment guide
│   ├── security.md        # Security architecture
│   ├── project-structure.md # This file
│   ├── video-demo-script.md # Demo presentation script
│   └── postman/           # API testing collection
│       └── SecureBot_API.json
│
├── demo/                   # Demo configuration and scenarios
│   ├── scenarios.md       # Detailed demo scenarios
│   └── auth0-setup.md     # Quick Auth0 demo setup
│
├── scripts/                # Utility and deployment scripts
│   ├── setup-demo.sh      # Demo environment setup
│   ├── reset-demo.sh      # Reset demo data
│   ├── seed-demo-data.js  # Seed demo data
│   ├── create-demo-users.js # Create demo users
│   ├── deploy-production.sh # Production deployment
│   ├── backup-production.sh # Backup script
│   └── update-production.sh # Update script
│
├── deploy/                 # Deployment configurations
│   ├── railway.json       # Railway deployment config
│   └── render.yaml        # Render deployment config
│
├── docker-compose.yml      # Development environment
├── docker-compose.prod.yml # Production environment
├── .env.example           # Environment template
├── .env.production        # Production environment template
├── package.json           # Monorepo configuration
└── README.md              # Project overview and quick start
```

## Frontend (`/frontend`)

React application with TypeScript and Tailwind CSS for the user interface.

```
frontend/
├── src/
│   ├── components/         # Reusable UI components
│   ├── pages/             # Page components
│   ├── hooks/             # Custom React hooks
│   ├── services/          # API service functions
│   ├── types/             # TypeScript type definitions
│   ├── utils/             # Utility functions
│   └── App.tsx            # Main application component
├── public/                # Static assets
├── .env.example          # Frontend environment variables
├── package.json          # Frontend dependencies
├── tailwind.config.js    # Tailwind CSS configuration
├── tsconfig.json         # TypeScript configuration
└── vite.config.ts        # Vite build configuration
```

## Backend (`/backend`)

Express.js API server with TypeScript, handling authentication, authorization, and data management.

```
backend/
├── src/
│   ├── controllers/       # Request handlers
│   ├── middleware/        # Express middleware
│   ├── models/           # Data models and types
│   ├── routes/           # API route definitions
│   ├── services/         # Business logic services
│   ├── utils/            # Utility functions
│   └── index.ts          # Application entry point
├── prisma/               # Database schema and migrations
├── tests/                # Test files
├── .env.example         # Backend environment variables
├── package.json         # Backend dependencies
└── tsconfig.json        # TypeScript configuration
```

## AI Service (`/ai-service`)

FastAPI service for AI agent functionality with LangChain integration.

```
ai-service/
├── src/
│   ├── agents/           # AI agent implementations
│   ├── tools/            # External tool integrations
│   ├── rag/              # RAG pipeline components
│   ├── auth/             # Authentication utilities
│   ├── models/           # Data models
│   └── main.py           # FastAPI application
├── tests/                # Test files
├── requirements.txt      # Python dependencies
├── .env.example         # AI service environment variables
└── Dockerfile           # Container configuration
```

## Documentation (`/docs`)

Comprehensive project documentation.

```
docs/
├── auth0-setup.md        # Auth0 configuration guide
├── api.md               # API documentation
├── deployment.md        # Deployment instructions
├── security.md          # Security architecture
└── project-structure.md # This file
```

## Key Configuration Files

### Root Level
- **`package.json`**: Monorepo configuration with workspace definitions and shared scripts
- **`docker-compose.yml`**: Development environment with PostgreSQL, Redis, and all services
- **`.env.example`**: Template for environment variables shared across services
- **`.gitignore`**: Comprehensive ignore rules for all technologies used

### Service-Specific
- **Frontend**: Vite configuration for fast development and optimized builds
- **Backend**: Prisma for database management, Express for API routing
- **AI Service**: FastAPI for high-performance async API, requirements.txt for Python dependencies

## Development Workflow

1. **Environment Setup**: Copy `.env.example` files and configure Auth0 settings
2. **Database**: Start PostgreSQL and Redis using Docker Compose
3. **Dependencies**: Install all dependencies with `npm run install:all`
4. **Development**: Start all services with `npm run dev`
5. **Testing**: Run tests with `npm test` or service-specific test commands

## Build and Deployment

- **Development**: Hot reload enabled for all services
- **Production**: Optimized builds with Docker containers
- **CI/CD**: GitHub Actions workflows for testing and deployment
- **Monitoring**: Structured logging and health checks for all services

This structure supports the monorepo approach while maintaining clear separation of concerns between the frontend, backend, and AI service components.
</content>