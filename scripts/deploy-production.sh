#!/bin/bash

# Production Deployment Script for SecureBot
set -e

echo "🚀 Starting SecureBot Production Deployment"

# Check if .env.prod exists
if [ ! -f .env.prod ]; then
    echo "❌ Error: .env.prod file not found"
    echo "Please copy .env.production to .env.prod and configure your environment variables"
    exit 1
fi

# Load environment variables
export $(cat .env.prod | grep -v '^#' | xargs)

# Validate required environment variables
required_vars=(
    "DOMAIN"
    "POSTGRES_PASSWORD"
    "AUTH0_DOMAIN"
    "AUTH0_CLIENT_ID"
    "AUTH0_CLIENT_SECRET"
    "AUTH0_AUDIENCE"
    "JWT_SECRET"
    "OPENAI_API_KEY"
)

for var in "${required_vars[@]}"; do
    if [ -z "${!var}" ]; then
        echo "❌ Error: Required environment variable $var is not set"
        exit 1
    fi
done

echo "✅ Environment variables validated"

# Create necessary directories
mkdir -p logs
mkdir -p backups

# Pull latest images and build
echo "🔨 Building production images..."
docker-compose -f docker-compose.prod.yml build --no-cache

# Run database migrations
echo "🗄️ Running database migrations..."
docker-compose -f docker-compose.prod.yml run --rm backend npx prisma migrate deploy

# Start services
echo "🚀 Starting production services..."
docker-compose -f docker-compose.prod.yml up -d

# Wait for services to be healthy
echo "⏳ Waiting for services to be healthy..."
sleep 30

# Check service health
services=("postgres" "redis" "backend" "ai-service" "frontend")
for service in "${services[@]}"; do
    if docker-compose -f docker-compose.prod.yml ps $service | grep -q "Up (healthy)"; then
        echo "✅ $service is healthy"
    else
        echo "❌ $service is not healthy"
        docker-compose -f docker-compose.prod.yml logs $service
    fi
done

# Display deployment information
echo ""
echo "🎉 SecureBot Production Deployment Complete!"
echo ""
echo "📊 Service URLs:"
echo "   Frontend: https://$DOMAIN"
echo "   API: https://api.$DOMAIN"
echo "   AI Service: https://ai.$DOMAIN"
echo "   Traefik Dashboard: https://traefik.$DOMAIN"
echo ""
echo "📝 Next Steps:"
echo "   1. Configure your DNS to point to this server"
echo "   2. Update Auth0 settings with production URLs"
echo "   3. Test the deployment with demo scenarios"
echo "   4. Set up monitoring and alerting"
echo ""
echo "📋 Useful Commands:"
echo "   View logs: docker-compose -f docker-compose.prod.yml logs -f [service]"
echo "   Stop services: docker-compose -f docker-compose.prod.yml down"
echo "   Update deployment: ./scripts/update-production.sh"
echo ""