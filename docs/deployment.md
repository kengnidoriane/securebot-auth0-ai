# Deployment Guide

This guide covers deploying SecureBot to various cloud platforms for production use.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Environment Configuration](#environment-configuration)
- [Docker Deployment](#docker-deployment)
- [Railway Deployment](#railway-deployment)
- [Render Deployment](#render-deployment)
- [Vercel + Railway Hybrid](#vercel--railway-hybrid)
- [Security Considerations](#security-considerations)
- [Monitoring and Maintenance](#monitoring-and-maintenance)

## Prerequisites

### Required Accounts
- **Auth0 Account** with production tenant
- **Cloud Platform Account** (Railway, Render, or Vercel)
- **Database Provider** (Railway PostgreSQL, Render PostgreSQL, or external)
- **Redis Provider** (Railway Redis, Render Redis, or external)

### Required Services
- **OpenAI API Key** for AI functionality
- **Pinecone Account** for vector database
- **Domain Name** (optional but recommended)

## Environment Configuration

### Production Environment Variables

Create a `.env.production` file with production values:

```bash
# Database
DATABASE_URL=postgresql://user:password@host:5432/securebot_prod
REDIS_URL=redis://user:password@host:6379

# Auth0 Production Configuration
AUTH0_DOMAIN=your-prod-tenant.auth0.com
AUTH0_CLIENT_ID=your-prod-spa-client-id
AUTH0_CLIENT_SECRET=your-prod-spa-client-secret
AUTH0_AUDIENCE=https://securebot-api
AUTH0_M2M_CLIENT_ID=your-prod-m2m-client-id
AUTH0_M2M_CLIENT_SECRET=your-prod-m2m-client-secret

# AI Services
OPENAI_API_KEY=your-production-openai-key
PINECONE_API_KEY=your-production-pinecone-key
PINECONE_ENVIRONMENT=your-production-pinecone-env

# Security
JWT_SECRET=your-production-jwt-secret-minimum-32-characters
CORS_ORIGIN=https://your-domain.com

# Application URLs
FRONTEND_URL=https://your-domain.com
BACKEND_URL=https://api.your-domain.com
AI_SERVICE_URL=https://ai.your-domain.com

# Logging and Monitoring
LOG_LEVEL=info
NODE_ENV=production
```

## Docker Deployment

### Build Production Images

```bash
# Build all services
docker-compose -f docker-compose.prod.yml build

# Tag images for registry
docker tag securebot-frontend:latest your-registry/securebot-frontend:latest
docker tag securebot-backend:latest your-registry/securebot-backend:latest
docker tag securebot-ai:latest your-registry/securebot-ai:latest

# Push to registry
docker push your-registry/securebot-frontend:latest
docker push your-registry/securebot-backend:latest
docker push your-registry/securebot-ai:latest
```

### Deploy with Docker Compose

```bash
# Deploy to production server
docker-compose -f docker-compose.prod.yml up -d

# Check service health
docker-compose -f docker-compose.prod.yml ps
```

## Railway Deployment

Railway provides an excellent platform for full-stack applications with built-in PostgreSQL and Redis.

### 1. Prepare Railway Configuration

Create `railway.json`:
```json
{
  "$schema": "https://railway.app/railway.schema.json",
  "build": {
    "builder": "DOCKERFILE",
    "dockerfilePath": "Dockerfile"
  },
  "deploy": {
    "numReplicas": 1,
    "sleepApplication": false,
    "restartPolicyType": "ON_FAILURE"
  }
}
```

### 2. Deploy Backend Service

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login to Railway
railway login

# Create new project
railway new securebot-backend

# Add PostgreSQL and Redis
railway add postgresql
railway add redis

# Deploy backend
cd backend
railway up
```

### 3. Deploy AI Service

```bash
# Create new service for AI
railway new securebot-ai

# Deploy AI service
cd ai-service
railway up
```

### 4. Deploy Frontend

```bash
# Create new service for frontend
railway new securebot-frontend

# Set build command
railway variables set VITE_API_BASE_URL=https://your-backend.railway.app/api
railway variables set VITE_WEBSOCKET_URL=https://your-backend.railway.app

# Deploy frontend
cd frontend
railway up
```

### 5. Configure Custom Domains

```bash
# Add custom domain to each service
railway domain add your-domain.com
railway domain add api.your-domain.com
railway domain add ai.your-domain.com
```

## Render Deployment

Render provides a simple deployment platform with good PostgreSQL integration.

### 1. Backend Deployment

Create `render.yaml`:
```yaml
services:
  - type: web
    name: securebot-backend
    env: node
    buildCommand: npm install && npm run build
    startCommand: npm start
    envVars:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        fromDatabase:
          name: securebot-db
          property: connectionString
      - key: REDIS_URL
        fromService:
          type: redis
          name: securebot-redis
          property: connectionString

  - type: web
    name: securebot-ai
    env: python
    buildCommand: pip install -r requirements.txt
    startCommand: uvicorn main:app --host 0.0.0.0 --port $PORT

  - type: web
    name: securebot-frontend
    env: static
    buildCommand: npm install && npm run build
    staticPublishPath: ./dist

databases:
  - name: securebot-db
    databaseName: securebot
    user: securebot_user

services:
  - type: redis
    name: securebot-redis
    maxmemoryPolicy: allkeys-lru
```

### 2. Deploy to Render

```bash
# Connect GitHub repository to Render
# Render will automatically deploy from your repository

# Or deploy manually
render deploy
```

## Vercel + Railway Hybrid

Deploy frontend to Vercel for optimal performance, backend services to Railway.

### 1. Deploy Frontend to Vercel

```bash
# Install Vercel CLI
npm install -g vercel

# Deploy frontend
cd frontend
vercel --prod

# Configure environment variables in Vercel dashboard
```

### 2. Deploy Backend to Railway

```bash
# Deploy backend and AI service to Railway
cd backend
railway up

cd ../ai-service
railway up
```

### 3. Configure CORS

Update backend CORS configuration:
```javascript
const corsOptions = {
  origin: [
    'https://your-vercel-app.vercel.app',
    'https://your-domain.com'
  ],
  credentials: true
};
```

## Security Considerations

### SSL/TLS Configuration

```nginx
# Nginx configuration for SSL termination
server {
    listen 443 ssl http2;
    server_name your-domain.com;
    
    ssl_certificate /path/to/certificate.crt;
    ssl_certificate_key /path/to/private.key;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### Environment Security

```bash
# Use secrets management for sensitive values
export AUTH0_CLIENT_SECRET=$(vault kv get -field=client_secret secret/auth0)
export DATABASE_URL=$(vault kv get -field=url secret/database)
```

### Rate Limiting

```javascript
// Production rate limiting
const rateLimit = require('express-rate-limit');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP'
});

app.use('/api/', limiter);
```

## Monitoring and Maintenance

### Health Checks

```javascript
// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version,
    services: {
      database: 'connected',
      redis: 'connected',
      auth0: 'connected'
    }
  });
});
```

### Logging Configuration

```javascript
// Production logging with Winston
const winston = require('winston');

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});
```

### Database Migrations

```bash
# Run production migrations
npx prisma migrate deploy

# Generate Prisma client
npx prisma generate
```

### Backup Strategy

```bash
# Automated database backup script
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
pg_dump $DATABASE_URL > backup_$DATE.sql
aws s3 cp backup_$DATE.sql s3://your-backup-bucket/
```

## Deployment Checklist

### Pre-Deployment
- [ ] Auth0 production tenant configured
- [ ] Environment variables set
- [ ] Database migrations ready
- [ ] SSL certificates obtained
- [ ] Domain DNS configured

### Deployment
- [ ] Services deployed successfully
- [ ] Health checks passing
- [ ] Database connected
- [ ] Auth0 integration working
- [ ] AI service responding

### Post-Deployment
- [ ] Monitoring configured
- [ ] Backup strategy implemented
- [ ] Performance testing completed
- [ ] Security scan passed
- [ ] Documentation updated

## Troubleshooting

### Common Issues

#### Database Connection Errors
```bash
# Check database connectivity
psql $DATABASE_URL -c "SELECT 1;"

# Verify connection string format
echo $DATABASE_URL
```

#### Auth0 Configuration Issues
```bash
# Test Auth0 token validation
curl -H "Authorization: Bearer $TOKEN" https://api.your-domain.com/api/auth/me
```

#### Service Communication
```bash
# Check service health
curl https://api.your-domain.com/health
curl https://ai.your-domain.com/health
```

### Performance Optimization

```javascript
// Enable compression
const compression = require('compression');
app.use(compression());

// Cache static assets
app.use(express.static('public', {
  maxAge: '1d',
  etag: true
}));
```

This deployment guide provides comprehensive instructions for deploying SecureBot to production environments with proper security and monitoring considerations.