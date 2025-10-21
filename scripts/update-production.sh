#!/bin/bash

# Production Update Script for SecureBot
set -e

echo "🔄 Starting SecureBot Production Update"

# Load environment variables
if [ -f .env.prod ]; then
    export $(cat .env.prod | grep -v '^#' | xargs)
fi

# Create backup before update
echo "💾 Creating backup..."
./scripts/backup-production.sh

# Pull latest code (if using git deployment)
if [ -d .git ]; then
    echo "📥 Pulling latest code..."
    git pull origin main
fi

# Build updated images
echo "🔨 Building updated images..."
docker-compose -f docker-compose.prod.yml build --no-cache

# Run any new migrations
echo "🗄️ Running database migrations..."
docker-compose -f docker-compose.prod.yml run --rm backend npx prisma migrate deploy

# Rolling update - update services one by one
services=("ai-service" "backend" "frontend")

for service in "${services[@]}"; do
    echo "🔄 Updating $service..."
    docker-compose -f docker-compose.prod.yml up -d --no-deps $service
    
    # Wait for service to be healthy
    echo "⏳ Waiting for $service to be healthy..."
    timeout=60
    while [ $timeout -gt 0 ]; do
        if docker-compose -f docker-compose.prod.yml ps $service | grep -q "Up (healthy)"; then
            echo "✅ $service is healthy"
            break
        fi
        sleep 5
        timeout=$((timeout - 5))
    done
    
    if [ $timeout -eq 0 ]; then
        echo "❌ $service failed to become healthy, rolling back..."
        docker-compose -f docker-compose.prod.yml logs $service
        exit 1
    fi
done

# Clean up old images
echo "🧹 Cleaning up old images..."
docker image prune -f

echo ""
echo "🎉 SecureBot Production Update Complete!"
echo ""
echo "📊 Service Status:"
docker-compose -f docker-compose.prod.yml ps
echo ""