#!/bin/bash

# SnCStudio - Control Script
# Usage: ./studio.sh <command> [args]

set -e

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

# Helpers
log() { echo -e "${BLUE}[SnCStudio]${NC} $1"; }
success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
error() { echo -e "${RED}[ERROR]${NC} $1"; }

COMPOSE_FILE="infra/docker-compose.yml"

# Commands
case "$1" in
  setup)
    log "Setting up environment..."
    # Check for docker
    if ! command -v docker &> /dev/null; then
        error "Docker not found. Please install Docker first."
        exit 1
    fi
    # Create .env if not exists (basic defaults)
    if [ ! -f .env ]; then
        log "Creating default .env file..."
        cat > .env <<EOF
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=sncstudio
MINIO_ROOT_USER=minioadmin
MINIO_ROOT_PASSWORD=minioadmin
LIVEKIT_API_KEY=devkey
LIVEKIT_API_SECRET=secret
EOF
        success "Created .env"
    else
        log ".env already exists."
    fi
    success "Setup complete."
    ;;

  start)
    log "Starting services (Production mode)..."
    docker compose -f $COMPOSE_FILE up -d
    success "Services started."
    ;;

  stop)
    log "Stopping services..."
    docker compose -f $COMPOSE_FILE down
    success "Services stopped."
    ;;

  dev)
    log "Starting services (Development mode)..."
    docker compose -f $COMPOSE_FILE -f infra/docker-compose.dev.yml up
    ;;

  logs)
    shift
    docker compose -f $COMPOSE_FILE logs -f "$@"
    ;;

  status)
    docker compose -f $COMPOSE_FILE ps
    ;;

  build)
    log "Building images..."
    docker compose -f $COMPOSE_FILE build
    success "Build complete."
    ;;

  *)
    echo "Usage: $0 {setup|start|stop|dev|logs|status|build}"
    exit 1
    ;;
esac
