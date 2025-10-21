#!/bin/bash

# Demo Setup Script for SecureBot
set -e

echo "🎬 Setting up SecureBot Demo Environment"

# Check if required environment variables are set
if [ ! -f .env ]; then
    echo "❌ Error: .env file not found"
    echo "Please copy .env.example to .env and configure your environment variables"
    exit 1
fi

# Load environment variables
export $(cat .env | grep -v '^#' | xargs)

echo "✅ Environment variables loaded"

# Start services
echo "🚀 Starting demo services..."
docker-compose up -d

# Wait for services to be ready
echo "⏳ Waiting for services to be ready..."
sleep 30

# Check service health
echo "🏥 Checking service health..."
services=("backend" "ai-service" "frontend" "postgres" "redis")
for service in "${services[@]}"; do
    if docker-compose ps $service | grep -q "Up"; then
        echo "✅ $service is running"
    else
        echo "❌ $service is not running"
        docker-compose logs $service
        exit 1
    fi
done

# Run database migrations
echo "🗄️ Running database migrations..."
docker-compose exec backend npx prisma migrate deploy

# Seed demo data
echo "🌱 Seeding demo data..."
docker-compose exec backend node scripts/seed-demo-data.js

# Create demo Auth0 users (if Auth0 Management API is configured)
if [ ! -z "$AUTH0_MANAGEMENT_CLIENT_ID" ] && [ ! -z "$AUTH0_MANAGEMENT_CLIENT_SECRET" ]; then
    echo "👥 Creating demo Auth0 users..."
    node scripts/create-demo-users.js
else
    echo "⚠️ Auth0 Management API not configured - demo users must be created manually"
fi

# Verify AI service is working
echo "🤖 Testing AI service..."
if curl -f http://localhost:8001/health > /dev/null 2>&1; then
    echo "✅ AI service is healthy"
else
    echo "❌ AI service health check failed"
    exit 1
fi

# Display demo information
echo ""
echo "🎉 SecureBot Demo Environment Ready!"
echo ""
echo "📊 Demo URLs:"
echo "   Frontend: http://localhost:3000"
echo "   Backend API: http://localhost:3001"
echo "   AI Service: http://localhost:8001"
echo "   API Docs: http://localhost:3001/api-docs"
echo ""
echo "👥 Demo Users:"
echo "   Security Analyst: sarah.analyst@securebot-demo.com"
echo "   Incident Manager: mike.manager@securebot-demo.com"
echo "   Security Admin: admin@securebot-demo.com"
echo ""
echo "📋 Demo Scenarios:"
echo "   1. Role-Based Tool Access Control"
echo "   2. Knowledge-Based Authorization"
echo "   3. Multi-User Incident Collaboration"
echo "   4. Audit Trail and Compliance"
echo ""
echo "📖 For detailed demo scripts, see: demo/scenarios.md"
echo ""
echo "🔧 Useful Commands:"
echo "   View logs: docker-compose logs -f [service]"
echo "   Reset demo: ./scripts/reset-demo.sh"
echo "   Stop demo: docker-compose down"
echo ""