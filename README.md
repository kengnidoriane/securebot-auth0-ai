# SecureBot - AI-Powered Incident Response Agent

SecureBot is an AI-powered incident response agent that demonstrates the full capabilities of **Auth0 for AI Agents**. The system provides secure, role-based AI assistance for security incident management, showcasing how AI agents can safely access tools and knowledge while maintaining strict authorization controls.

## 🏆 Auth0 for AI Hackathon Winner

This project was built for the Auth0 for AI Hackathon, demonstrating the three core capabilities:

1. **🔐 Secure Human-AI Authentication**: Users must authenticate with Auth0 before AI interaction
2. **🛠️ Controlled Tool Access**: AI agents access external APIs through Auth0 Token Vault
3. **📚 Knowledge Limiting**: RAG pipeline respects user authorization levels for sensitive information

## 🚀 Key Features

- **Secure AI Authentication**: Human authentication before AI agent interaction using Auth0
- **Role-Based Tool Access**: Controlled API access through Auth0 Token Vault with fine-grained permissions
- **Fine-Grained Knowledge Control**: Authorization-aware RAG pipeline for sensitive information
- **Real-Time Collaboration**: WebSocket-based incident management and notifications
- **Comprehensive Audit Trail**: Complete logging of AI interactions and tool usage
- **Multi-Tenant Security**: Enterprise-grade security with role-based access control
- **Incident Management**: Complete workflow from detection to resolution
- **Document Analysis**: AI-powered document classification and analysis with access controls

## 🏗️ Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   React Frontend │    │  Express Backend │    │  FastAPI AI     │
│   (Port 3000)   │◄──►│   (Port 3001)   │◄──►│  (Port 8001)    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 │
                    ┌─────────────────┐
                    │     Auth0       │
                    │  - Authentication│
                    │  - Token Vault  │
                    │  - Custom Claims│
                    └─────────────────┘
```

## 🛠️ Tech Stack

### Frontend
- **React 18** with TypeScript
- **Tailwind CSS** for styling
- **Auth0 React SDK** for authentication
- **Socket.IO** for real-time features

### Backend
- **Node.js** with Express and TypeScript
- **Prisma** for database ORM
- **Socket.IO** for WebSocket management
- **JWT** validation with Auth0

### AI Service
- **Python** with FastAPI
- **LangChain** for AI agent orchestration
- **OpenAI GPT-4** for conversational AI
- **Pinecone** for vector database

### Infrastructure
- **PostgreSQL** for structured data
- **Redis** for session management
- **Docker** for containerization

## 🚦 Getting Started

### Prerequisites

- Node.js 18+ and npm 9+
- Python 3.9+
- Docker and Docker Compose
- Auth0 account

### 1. Clone and Install

```bash
git clone <repository-url>
cd securebot-incident-response
npm run install:all
```

### 2. Set Up Auth0

Follow the detailed guide in [`docs/auth0-setup.md`](docs/auth0-setup.md) to:
- Create Auth0 tenant and applications
- Configure custom claims for user roles
- Set up Token Vault for external tool access
- Create test users with different roles

### 3. Configure Environment

Copy environment files and update with your Auth0 configuration:

```bash
cp .env.example .env
cp frontend/.env.example frontend/.env
cp backend/.env.example backend/.env
cp ai-service/.env.example ai-service/.env
```

Update the Auth0 configuration in each `.env` file with your tenant details.

### 4. Start Development Environment

```bash
# Start databases
docker-compose up postgres redis -d

# Install Python dependencies for AI service
cd ai-service && pip install -r requirements.txt && cd ..

# Start all services
npm run dev
```

This will start:
- Frontend: http://localhost:3000
- Backend API: http://localhost:3001
- AI Service: http://localhost:8001
- PostgreSQL: localhost:5432
- Redis: localhost:6379

### 5. Test the Application

1. Navigate to http://localhost:3000
2. Click "Login" to authenticate with Auth0
3. Test different user roles:
   - `analyst@securebot.demo` - Basic incident access
   - `manager@securebot.demo` - Advanced tools and restricted knowledge
   - `admin@securebot.demo` - Full system access

## 👥 User Roles and Permissions

### Security Analyst
- View and create incidents
- Access basic AI tools
- Limited knowledge base access

### Incident Manager  
- Full incident management
- Advanced tool access via Token Vault
- Restricted knowledge base access
- Task assignment capabilities

### Security Admin
- Complete system access
- All tools and knowledge
- User management
- Audit log access

## 🔧 Development

### Project Structure

```
securebot-incident-response/
├── frontend/          # React application
├── backend/           # Express API server
├── ai-service/        # FastAPI AI agent service
├── docs/              # Documentation
├── docker-compose.yml # Development environment
└── package.json       # Monorepo configuration
```

### Available Scripts

```bash
# Development
npm run dev              # Start all services
npm run dev:frontend     # Frontend only
npm run dev:backend      # Backend only
npm run dev:ai          # AI service only

# Testing
npm test                # Run all tests
npm run test:frontend   # Frontend tests
npm run test:backend    # Backend tests
npm run test:ai         # AI service tests

# Building
npm run build           # Build all services
npm run build:frontend  # Build frontend
npm run build:backend   # Build backend
```

### Testing

Each service includes comprehensive testing:
- **Unit tests** for individual components
- **Integration tests** for Auth0 and external APIs
- **Security tests** for authorization bypass attempts
- **End-to-end tests** for complete user journeys

## 🔒 Security Features

- **JWT Validation**: All API requests validated against Auth0
- **Role-Based Access Control**: Fine-grained permissions for all resources
- **Token Vault Integration**: Secure external API access
- **Audit Logging**: Complete trail of all user and AI actions
- **Data Filtering**: RAG pipeline respects user authorization levels

## 📊 Monitoring and Observability

- **Winston Logging**: Structured logging across all services
- **Auth0 Analytics**: Authentication and authorization metrics
- **Custom Metrics**: AI response times and tool usage tracking
- **Health Checks**: Service availability monitoring

## 🚀 Deployment

### Docker Production Build

```bash
docker-compose -f docker-compose.prod.yml up -d
```

### Cloud Deployment

The application is configured for deployment on:
- **Railway** (recommended for hackathon)
- **Render**
- **Vercel** (frontend)
- **Heroku**

See deployment guides in `docs/deployment/` for platform-specific instructions.

## 📚 Documentation

### 🚀 Quick Start
- [Complete Setup Guide](docs/setup.md) - Step-by-step installation and configuration
- [Auth0 Setup Guide](docs/auth0-setup.md) - Auth0 tenant and Token Vault configuration
- [Environment Configuration](docs/setup.md#environment-variables) - All required environment variables

### 🔧 API and Integration
- [API Documentation](docs/api.md) - Complete API reference with authorization examples
- [Security Architecture](docs/security.md) - Comprehensive security design and threat model
- [WebSocket Events](docs/api.md#websocket-events) - Real-time communication documentation
- [Postman Collection](docs/postman/SecureBot_API.json) - Ready-to-use API testing collection

### 🌐 Deployment and Operations
- [Deployment Guide](docs/deployment.md) - Production deployment on Railway, Render, and Vercel
- [Docker Configuration](docker-compose.yml) - Local development environment
- [Production Configuration](docker-compose.prod.yml) - Production deployment setup
- [Monitoring and Maintenance](docs/deployment.md#monitoring-and-maintenance) - Production operations guide

### 🎬 Demo and Testing
- [Demo Scenarios](demo/scenarios.md) - Detailed walkthrough scripts for all features
- [Video Demo Script](docs/video-demo-script.md) - Complete demo presentation guide
- [Auth0 Demo Setup](demo/auth0-setup.md) - Quick Auth0 configuration for demos
- [Testing Guide](docs/setup.md#testing-setup) - Comprehensive testing instructions

### 🏗️ Architecture and Design
- [Project Structure](docs/project-structure.md) - Detailed codebase organization
- [Auth0 for AI Integration](docs/auth0-integration.md) - Deep dive into Auth0 for AI implementation
- [AI Agent Architecture](docs/ai-architecture.md) - AI service design and implementation

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🎯 Demo Scenarios

SecureBot includes comprehensive demo scenarios showcasing Auth0 for AI capabilities:

### Scenario 1: Role-Based Tool Access
- **Security Analyst**: Basic SIEM queries and standard tools
- **Incident Manager**: Advanced threat intelligence and management tools  
- **Security Admin**: Complete system access and administrative capabilities

### Scenario 2: Knowledge-Based Authorization
- Same AI query returns different information based on user's document access permissions
- Demonstrates fine-grained RAG pipeline filtering
- Shows how sensitive information stays protected

### Scenario 3: Multi-User Incident Collaboration
- Real-time collaboration with role-based information sharing
- Task assignment based on user capabilities
- Secure information flow during critical incidents

See [Demo Scenarios](demo/scenarios.md) for detailed walkthrough scripts.

## 🏆 Auth0 for AI Implementation

This project showcases enterprise-ready AI applications with proper governance and control:

### 1. Secure Authentication Flow
```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Auth0
    participant Backend
    participant AI Agent
    
    User->>Frontend: Access SecureBot
    Frontend->>Auth0: Redirect to login
    Auth0->>User: Authentication challenge
    User->>Auth0: Provide credentials
    Auth0->>Frontend: JWT with custom claims
    Frontend->>Backend: API request with JWT
    Backend->>Backend: Validate & extract roles
    Backend->>AI Agent: Request with user context
    AI Agent->>Backend: Role-filtered response
```

### 2. Token Vault Integration
- External API tokens managed securely by Auth0
- Role-based token access for different tools
- Automatic token rotation and management
- Audit trail for all token usage

### 3. RAG Pipeline Authorization
- Document classification with access control metadata
- User role-based knowledge filtering
- Fine-grained permissions for sensitive information
- Complete audit trail of knowledge access

## 🔒 Security Architecture

### Authentication & Authorization
- **JWT Validation**: All requests validated against Auth0
- **Custom Claims**: User roles and permissions embedded in tokens
- **Role-Based Access Control**: Fine-grained permissions for all resources
- **Session Management**: Secure session handling with token refresh

### AI Agent Security
- **Permission Checking**: Validates user permissions before tool access
- **Response Filtering**: AI responses filtered based on user authorization
- **Context Isolation**: User sessions maintain separate, secure contexts
- **Tool Access Control**: External APIs accessed only with appropriate permissions

### Data Protection
- **Document Classification**: Automatic classification with access controls
- **Knowledge Filtering**: RAG pipeline respects user authorization levels
- **Audit Logging**: Complete trail of all user and AI actions
- **Data Encryption**: All sensitive data encrypted at rest and in transit