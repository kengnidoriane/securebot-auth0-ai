#!/bin/bash

# Demo Reset Script for SecureBot
set -e

echo "🔄 Resetting SecureBot Demo Environment"

# Stop all services
echo "🛑 Stopping services..."
docker-compose down

# Remove volumes to clear data
echo "🧹 Clearing demo data..."
docker-compose down -v

# Remove demo images to force rebuild
echo "🗑️ Removing demo images..."
docker-compose down --rmi local

# Clean up any orphaned containers
echo "🧽 Cleaning up containers..."
docker container prune -f

# Clean up any orphaned images
echo "🖼️ Cleaning up images..."
docker image prune -f

# Restart fresh environment
echo "🚀 Starting fresh demo environment..."
./scripts/setup-demo.sh

echo "✅ Demo environment reset complete!"