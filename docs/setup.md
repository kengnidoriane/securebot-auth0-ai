# Complete Setup Guide

This guide provides step-by-step instructions for setting up SecureBot in different environments.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Development Setup](#development-setup)
- [Production Setup](#production-setup)
- [Auth0 Configuration](#auth0-configuration)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Testing Setup](#testing-setup)
- [Troubleshooting](#troubleshooting)

## Prerequisites

### Required Software
- **Node.js 18+** and npm 9+
- **Python 3.11+** with pip
- **Docker** and Docker Compose
- **Git** for version control

### Required Accounts
- **Auth0 Account** (free tier sufficient)
- **OpenAI API Key** (for AI functionality)
- **Pinecone Account** (for vector database, free tier available)

### Optional Services
- **Railway/Render Account** (for cloud deployment)
- **GitHub Account** (for CI/CD)

## Development Setup

### 1. Clone Repository
```bash
git clone https://github.com/your-org/securebot.git
cd securebot
```

### 2. Install Dependencies
```bash
# Install root dependencies
npm install

# Install frontend dependencies
cd frontend && npm install && cd ..

# Install backend dependencies
cd backend && npm install && cd ..

# Install AI service dependencies
cd ai-service && pip install -r requirements.txt && cd ..
```

### 3. Environment Configuration
```bash
# Copy environment files
cp .env.example .env
cp frontend/.env.example frontend/.env
cp backend/.env.example backend/.env
cp ai-service/.env.example ai-service/.env
```

Edit each `.env` file with your configuration values.

### 4. Start Development Services
```bash
# Start databases
docker-compose up postgres redis -d

# Run database migrations
cd backend && npx prisma migrate dev && cd ..

# Start all services
npm run dev
```

### 5. Verify Setup
- Frontend: http://localhost:3000
- Backend API: http://localhost:3001/health
- AI Service: http://localhost:8001/health
- API Docs: http://localhost:3001/api-docs

## Production Setup

### 1. Environment Preparation
```bash
# Copy production environment template
cp .env.production .env.prod

# Edit with production values
nano .env.prod
```

### 2. Build Production Images
```bash
# Build all services
docker-compose -f docker-compose.prod.yml build
```

### 3. Deploy to Production
```bash
# Run deployment script
./scripts/deploy-production.sh
```

### 4. Verify Production Deployment
```bash
# Check service health
curl https://your-domain.com/health
curl https://api.your-domain.com/health
curl https://ai.your-domain.com/health
```

## Auth0 Configuration

### 1. Create Auth0 Tenant
1. Sign up at [auth0.com](https://auth0.com)
2. Create a new tenant
3. Note your domain (e.g., `your-tenant.auth0.com`)

### 2. Create Applications

#### Single Page Application (Frontend)
```
Name: SecureBot Frontend
Type: Single Page Web Applications
Technology: React
```

**Settings:**
```
Allowed Callback URLs: http://localhost:3000/callback, https://your-domain.com/callback
Allowed Logout URLs: http://localhost:3000, https://your-domain.com
Allowed Web Origins: http://localhost:3000, https://your-domain.com
Allowed Origins (CORS): http://localhost:3000, https://your-domain.com
```

#### Machine to Machine Application (Backend)
```
Name: SecureBot Backend
Type: Machine to Machine Applications
Authorized APIs: Auth0 Management API
```

**Scopes:**
- `read:users`
- `create:users`
- `update:users`
- `read:roles`
- `create:roles`

### 3. Create API Resource
```
Name: SecureBot API
Identifier: https://securebot-api
Signing Algorithm: RS256
```

### 4. Configure Custom Claims
Create an Auth0 Action for the Login flow:

```javascript
exports.onExecutePostLogin = async (event, api) => {
  const namespace = 'https://securebot.app/';
  
  if (event.authorization) {
    api.idToken.setCustomClaim(`${namespace}roles`, event.authorization.roles);
    api.accessToken.setCustomClaim(`${namespace}roles`, event.authorization.roles);
  }
  
  if (event.user.user_metadata) {
    api.idToken.setCustomClaim(`${namespace}role`, event.user.user_metadata.role);
    api.accessToken.setCustomClaim(`${namespace}role`, event.user.user_metadata.role);
  }
};
```

### 5. Set Up Token Vault
Contact Auth0 support to enable Token Vault for your tenant, then configure demo tokens:

```json
{
  "siem_api": {
    "token": "demo-siem-token",
    "roles": ["security_analyst", "incident_manager", "security_admin"]
  },
  "threat_intel_api": {
    "token": "demo-threat-intel-token",
    "roles": ["incident_manager", "security_admin"]
  }
}
```

## Environment Variables

### Root `.env`
```bash
# Database
DATABASE_URL=postgresql://securebot_user:password@localhost:5432/securebot
REDIS_URL=redis://localhost:6379

# Auth0
AUTH0_DOMAIN=your-tenant.auth0.com
AUTH0_CLIENT_ID=your-spa-client-id
AUTH0_CLIENT_SECRET=your-spa-client-secret
AUTH0_AUDIENCE=https://securebot-api

# AI Services
OPENAI_API_KEY=your-openai-api-key
PINECONE_API_KEY=your-pinecone-api-key
PINECONE_ENVIRONMENT=your-pinecone-environment

# Security
JWT_SECRET=your-jwt-secret-minimum-32-characters
```

### Frontend `.env`
```bash
VITE_API_BASE_URL=http://localhost:3001/api
VITE_WEBSOCKET_URL=http://localhost:3001
VITE_AUTH0_DOMAIN=your-tenant.auth0.com
VITE_AUTH0_CLIENT_ID=your-spa-client-id
VITE_AUTH0_AUDIENCE=https://securebot-api
```

### Backend `.env`
```bash
NODE_ENV=development
PORT=3001
DATABASE_URL=postgresql://securebot_user:password@localhost:5432/securebot
REDIS_URL=redis://localhost:6379

# Auth0
AUTH0_DOMAIN=your-tenant.auth0.com
AUTH0_AUDIENCE=https://securebot-api
AUTH0_CLIENT_ID=your-m2m-client-id
AUTH0_CLIENT_SECRET=your-m2m-client-secret

# Security
JWT_SECRET=your-jwt-secret
CORS_ORIGIN=http://localhost:3000
```

### AI Service `.env`
```bash
ENVIRONMENT=development
PORT=8001
DATABASE_URL=postgresql://securebot_user:password@localhost:5432/securebot

# AI Configuration
OPENAI_API_KEY=your-openai-api-key
PINECONE_API_KEY=your-pinecone-api-key
PINECONE_ENVIRONMENT=your-pinecone-environment

# Auth0
AUTH0_DOMAIN=your-tenant.auth0.com
AUTH0_AUDIENCE=https://securebot-api
TOKEN_VAULT_URL=https://your-tenant.auth0.com/api/v2/token-vault
```

## Database Setup

### Development Database
```bash
# Start PostgreSQL with Docker
docker-compose up postgres -d

# Run migrations
cd backend && npx prisma migrate dev

# Seed demo data
node scripts/seed-demo-data.js
```

### Production Database
```bash
# Run migrations
npx prisma migrate deploy

# Seed production data (optional)
node scripts/seed-production-data.js
```

### Database Schema
The database includes tables for:
- Users and authentication
- Incidents and tasks
- Documents and classifications
- Audit logs and AI interactions

## Testing Setup

### Unit Tests
```bash
# Backend tests
cd backend && npm test

# Frontend tests
cd frontend && npm test

# AI service tests
cd ai-service && python -m pytest
```

### Integration Tests
```bash
# Auth0 integration tests
npm run test:auth0

# Database integration tests
npm run test:db

# AI service integration tests
npm run test:ai-integration
```

### End-to-End Tests
```bash
# Start test environment
npm run test:e2e:setup

# Run E2E tests
npm run test:e2e

# Cleanup test environment
npm run test:e2e:cleanup
```

## Troubleshooting

### Common Issues

#### Auth0 Configuration
**Problem**: CORS errors during authentication
**Solution**: 
- Verify allowed origins in Auth0 application settings
- Check frontend environment variables
- Ensure callback URLs are correctly configured

#### Database Connection
**Problem**: Database connection errors
**Solution**:
- Verify PostgreSQL is running: `docker-compose ps postgres`
- Check database URL format
- Ensure database exists and migrations are run

#### AI Service Issues
**Problem**: AI service not responding
**Solution**:
- Check OpenAI API key is valid
- Verify Pinecone configuration
- Check AI service logs: `docker-compose logs ai-service`

#### Token Vault Access
**Problem**: Tool access denied errors
**Solution**:
- Verify Token Vault is configured in Auth0
- Check user roles and permissions
- Ensure tokens are properly stored in Token Vault

### Debug Commands

```bash
# Check service health
curl http://localhost:3001/health
curl http://localhost:8001/health

# View service logs
docker-compose logs -f backend
docker-compose logs -f ai-service

# Check database connection
docker-compose exec postgres psql -U securebot_user -d securebot -c "SELECT 1;"

# Test Auth0 token
curl -H "Authorization: Bearer YOUR_TOKEN" http://localhost:3001/api/auth/me
```

### Getting Help

1. **Check Documentation**: Review all docs in the `docs/` directory
2. **Search Issues**: Look for similar issues in the GitHub repository
3. **Enable Debug Logging**: Set `LOG_LEVEL=debug` in environment variables
4. **Contact Support**: Create an issue with detailed error information

## Next Steps

After successful setup:

1. **Configure Demo Users**: Run `node scripts/create-demo-users.js`
2. **Test Authentication**: Login with demo users
3. **Verify AI Functionality**: Test chat interface and tool access
4. **Review Security**: Check audit logs and permissions
5. **Customize Configuration**: Adapt to your specific requirements

For production deployment, see the [Deployment Guide](deployment.md).