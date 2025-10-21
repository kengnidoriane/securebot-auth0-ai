#!/bin/bash

# Production Backup Script for SecureBot
set -e

# Load environment variables
if [ -f .env.prod ]; then
    export $(cat .env.prod | grep -v '^#' | xargs)
fi

# Create backup directory with timestamp
BACKUP_DIR="backups/$(date +%Y%m%d_%H%M%S)"
mkdir -p $BACKUP_DIR

echo "💾 Creating SecureBot Production Backup to $BACKUP_DIR"

# Backup database
echo "🗄️ Backing up PostgreSQL database..."
docker-compose -f docker-compose.prod.yml exec -T postgres pg_dump \
    -U ${POSTGRES_USER:-securebot_user} \
    -d ${POSTGRES_DB:-securebot} \
    --no-owner --no-privileges > $BACKUP_DIR/database.sql

# Backup Redis data
echo "📊 Backing up Redis data..."
docker-compose -f docker-compose.prod.yml exec -T redis redis-cli --rdb - > $BACKUP_DIR/redis.rdb

# Backup uploaded files (if any)
if docker-compose -f docker-compose.prod.yml exec backend test -d /app/uploads 2>/dev/null; then
    echo "📁 Backing up uploaded files..."
    docker-compose -f docker-compose.prod.yml exec -T backend tar -czf - /app/uploads > $BACKUP_DIR/uploads.tar.gz
fi

# Backup configuration files
echo "⚙️ Backing up configuration files..."
cp .env.prod $BACKUP_DIR/
cp docker-compose.prod.yml $BACKUP_DIR/

# Create backup metadata
cat > $BACKUP_DIR/metadata.json << EOF
{
  "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "version": "$(git rev-parse HEAD 2>/dev/null || echo 'unknown')",
  "services": $(docker-compose -f docker-compose.prod.yml ps --services | jq -R . | jq -s .),
  "backup_size": "$(du -sh $BACKUP_DIR | cut -f1)"
}
EOF

# Compress backup
echo "🗜️ Compressing backup..."
tar -czf $BACKUP_DIR.tar.gz -C backups $(basename $BACKUP_DIR)
rm -rf $BACKUP_DIR

# Clean up old backups (keep last 30 days)
find backups -name "*.tar.gz" -mtime +${BACKUP_RETENTION_DAYS:-30} -delete

echo "✅ Backup completed: $BACKUP_DIR.tar.gz"
echo "📊 Backup size: $(du -sh $BACKUP_DIR.tar.gz | cut -f1)"