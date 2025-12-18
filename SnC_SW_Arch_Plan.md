# Open-Source StreamYard-Like Broadcaster — Software Architecture and Development Plan

## 1. Objectives and scope

### Primary goals (MVP)
1. **Browser studio** in **React + TypeScript** (shadcn/ui + Tailwind CSS) for a host to:
   - Create a broadcast session
   - Invite guests via links
   - Select a “scene” (layout preset)
   - Trigger **RTMP streaming** to external destinations (e.g., YouTube/Facebook/X via RTMP ingest)
2. **Guest participation** via WebRTC (audio/video + optional screen share).
3. **Overlay media assets** (images and videos) and basic graphics in a **template-based compositor** (no chroma key at MVP).
4. **Dockerized deployment** for local/dev and production-like environments.
5. **Object storage** for uploaded assets via **MinIO**.

### Non-goals for MVP (explicitly deferred)
- Chroma key / green screen, AI segmentation, advanced transitions, per-destination bitrate ladders
- Full comment aggregation from platforms, monetization, multi-tenant enterprise governance
- In-browser non-linear editing

---

## 2. High-level system architecture

### 2.1 Logical architecture
- **Frontend Studio (React/TS)**: Operator console (host) + Guest join pages
- **Backend Control Plane (FastAPI)**: Auth, rooms, invites, scene/overlay state, destination management, asset library, audit logs
- **Realtime Media Plane (LiveKit)**: WebRTC rooms (host/guests/screen share)
- **Compositing + Egress (LiveKit Egress)**: Headless compositing of a **Template Web App** into a program feed + **RTMP output**
- **Storage**:
  - **PostgreSQL**: durable metadata (users, broadcasts, scenes, destinations, assets)
  - **Redis**: ephemeral session/show state (active scene, overlays currently shown, who is spotlighted)
  - **MinIO (S3 API)**: asset binaries (images/videos/logos) and optionally recordings

### 2.2 Component view (services)
1. `studio-web` (React/TS)
2. `template-web` (React/TS compositor template)
3. `api` (FastAPI)
4. `livekit` (WebRTC SFU)
5. `egress` (compositor + RTMP streaming)
6. `postgres`
7. `redis`
8. `minio`
9. `coturn` (recommended for NAT traversal in restrictive networks)

### 2.3 Data flow (MVP)
1. Host creates broadcast in `studio-web` → `api` creates broadcast record, room name, and returns control token.
2. Host starts “studio room” in LiveKit; guests join via invite link with role-scoped tokens.
3. Host selects a scene and optional overlays in `studio-web` → `api` writes to Redis “active_show_state”.
4. When “Go Live” is pressed, `api` calls **Egress** to start:
   - RoomComposite using `template-web` URL
   - RTMP push to configured destinations
5. `template-web` reads the show state from `api` (SSE/WebSocket or polling) and renders:
   - Participant tiles and screen shares
   - Overlay images/videos placed in layers
6. Egress encodes the composited output and pushes RTMP using **GPU hardware acceleration (NVENC)**.

### 2.4 GPU Hardware Rendering (GTX 1050 Ti)

**Purpose**: Leverage NVIDIA NVENC for hardware-accelerated video encoding to reduce CPU load and improve streaming performance.

**Hardware specifications**:
- GPU: NVIDIA GTX 1050 Ti
- NVENC Generation: 6th gen (Pascal)
- Max Concurrent Sessions: 2 (driver-limited)
- Supported Codecs: H.264, HEVC (H.265)
- Max Resolution: 4096x4096

**Implementation**:
- **Docker GPU Passthrough**: Egress container requires `--gpus all` flag and NVIDIA Container Toolkit
- **FFmpeg Encoder**: Use `h264_nvenc` instead of `libx264`
- **Encoding Settings** (1080p30):
  - Preset: P4 (balanced quality/performance)
  - Rate Control: VBR (Variable Bitrate)
  - Bitrate: 6 Mbps target, 8 Mbps max
  - CQ Level: 23
  - Profile: High

**Requirements**:
- NVIDIA drivers (version 470+)
- NVIDIA Container Toolkit for Docker
- FFmpeg compiled with NVENC support (included in LiveKit Egress image or custom build)

**Benefits**:
- 70-80% reduction in CPU usage during encoding
- Support for multiple concurrent streams (up to 2 with GTX 1050 Ti)
- Consistent encoding performance
- Lower latency

### 2.5 Deployment Strategy (studio.sh)

**Purpose**: Unified deployment and operations management through a single control script (`studio.sh`) that handles all Docker Compose orchestration, service management, and operational tasks.

**studio.sh as deployment entrypoint**:
- Single command interface for all deployment operations
- Manages Docker Compose lifecycle (start, stop, restart, status)
- Handles environment validation and setup
- Provides GPU monitoring and health checks
- Simplifies development and production workflows

**Deployment approach**:
- **Infrastructure**: Docker Compose for all 9 services
- **Orchestration**: Managed via `studio.sh` commands
- **Networking**: Internal Docker network with external port exposure for WebRTC
- **Persistence**: Named volumes for postgres, redis, and minio data
- **SSL/TLS**: Nginx reverse proxy with Let's Encrypt (manual setup)
- **Monitoring**: Health checks and logs accessible via `studio.sh`

**Port mappings**:
- Studio Web: 443 (HTTPS via Nginx)
- API: 443 (HTTPS, separate subdomain via Nginx)
- LiveKit: 7880 (HTTP), 7881 (WebRTC), 50000-60000 (UDP for media)
- Coturn: 3478 (UDP/TCP), 49152-65535 (relay ports)
- MinIO Console: 9001 (restricted access)

**Key operations via studio.sh**:
- `./studio.sh setup` — Initial server setup (GPU, dependencies, .env)
- `./studio.sh start` — Deploy all services in production mode
- `./studio.sh dev` — Start development environment with hot-reload
- `./studio.sh status` — Check health of all services
- `./studio.sh gpu` — Monitor GPU usage during streaming
- `./studio.sh logs <service>` — View service logs
- `./studio.sh backup` — Backup database and assets

---

## 3. Detailed software architecture

## 3.1 Frontend Studio (`studio-web`)
**Tech**: React 18, TypeScript, Vite/Next.js (either is acceptable; Vite simplest), Tailwind CSS, shadcn/ui, LiveKit React SDK.

### Key UI modules
- **Auth**: login, logout, session refresh
- **Broadcast dashboard**: list broadcasts, create/edit broadcast
- **Studio room**:
  - Device selection, mic/cam meters
  - Guests list + invite link generator
  - LiveKit room view (preview)
  - **Scenes panel**: buttons for layout presets
  - **Overlays panel**: asset picker (from MinIO), show/hide, size/position
  - **Destinations panel**: RTMP endpoints/keys; “Go Live / Stop”
- **Guest join**: minimal join page, device selection, join lobby

### Frontend responsibilities
- Call `api` for broadcast lifecycle and show state updates
- Connect to LiveKit with access token
- Publish local tracks (audio/video; optional screen share)

---

## 3.2 Template compositor (`template-web`)
**Purpose**: Defines the “program output” layout and overlays. This is what Egress captures.

### Template requirements (MVP)
- Render **scenes** (layout presets):
  - `SOLO_FULL`: host full frame
  - `GRID_2`: 2 tiles
  - `GRID_4`: 2x2 tiles
  - `PIP_SCREEN`: screen share large + host small
- Render **overlay layers**:
  - Static image overlays (PNG/JPG/SVG)
  - Video overlays (MP4/WebM) as a layer (muted or with optional audio rules)
- Support a simple z-index stack (background → participants → overlays → lower-third text)

### Template runtime configuration
- Reads **show state** from `api`:
  - active scene id
  - which participants are assigned to tiles (optional; default to active speakers)
  - list of active overlays with position/size/z-order
- Security: template requests must use a **short-lived signed token** to read show state.

---

## 3.3 Backend control plane (`api`, FastAPI)
**Tech**: FastAPI, SQLAlchemy/SQLModel, Alembic, Pydantic, Redis client, MinIO S3 client, JWT auth.

### Backend modules
- **Auth & RBAC**
  - Roles: `host`, `producer`, `guest`, `admin`
- **Broadcast management**
  - Create/update/end broadcast sessions
  - Create LiveKit room name/metadata
- **Invites**
  - Generate invite links (tokenized; optional expiration)
- **Show state service**
  - Persist “active show state” in Redis (for low-latency updates)
  - Publish updates over WebSocket/SSE to studio and template
- **Destinations**
  - Store RTMP endpoints + stream keys (encrypted at rest)
- **Assets**
  - Upload to MinIO using presigned URLs
  - Asset metadata in Postgres
- **Egress orchestration**
  - Start/stop Egress jobs
  - Monitor job status; persist in Postgres
- **Audit logs**
  - Track actions: go-live, stop, scene change, overlay show/hide

### Suggested API surface (MVP)
- `POST /auth/login`
- `POST /broadcasts`
- `GET /broadcasts`
- `GET /broadcasts/{id}`
- `POST /broadcasts/{id}/invites`
- `POST /broadcasts/{id}/destinations`
- `POST /broadcasts/{id}/go-live`
- `POST /broadcasts/{id}/stop`
- `GET /broadcasts/{id}/state` (template reads)
- `WS /broadcasts/{id}/state/ws` (studio/template subscribe)
- `POST /assets/presign-upload`
- `POST /assets/presign-download`
- `GET /assets`

---

## 3.4 Data stores

### PostgreSQL (durable)
Tables (suggested):
- `users`
- `broadcasts`
- `broadcast_destinations`
- `broadcast_egress_jobs`
- `scenes`
- `assets`
- `audit_events`

### Redis (ephemeral show state)
Keys (suggested):
- `broadcast:{id}:state` → JSON blob (active scene + overlays + assignments)
- `broadcast:{id}:presence` → participants list (optional cache)

### MinIO (S3 object storage)
Buckets (suggested):
- `assets-public` (optional; only if safe)
- `assets-private` (default for overlays and media)
- `recordings` (optional later)

Access pattern:
- Upload/download via **presigned URLs**; never proxy large binaries through `api`.

---

## 4. Dockerized deployment

## 4.1 Containers
- `api` (FastAPI + Uvicorn)
- `studio-web` (Nginx serving build output)
- `template-web` (Nginx serving build output)
- `livekit`
- `egress`
- `postgres`
- `redis`
- `minio`
- `coturn` (recommended)

## 4.2 Networking
- All services on a single internal docker network.
- Expose externally:
  - `studio-web` (HTTPS via reverse proxy)
  - `api` (HTTPS)
  - `livekit` (UDP/TCP ports as required)
  - `coturn` (UDP/TCP TURN)
  - `minio` console (restricted)

---

## 5. Development plan (phased)

## Phase 0 — Foundations
Deliverables:
- Monorepo scaffold, code style, CI, docker-compose skeleton
- **studio.sh control script** (basic container management: start, stop, status)
- **GPU setup script** (NVIDIA drivers, Container Toolkit, verification)
- FastAPI service boots, Postgres migrations, basic auth
- MinIO online; presigned upload/download works
- Nginx reverse proxy configuration
Acceptance criteria:
- `./studio.sh setup` configures server with GPU support
- `./studio.sh start` brings all core services up without manual steps
- `./studio.sh gpu` shows GPU status and NVENC availability
- `./studio.sh status` reports health of all services

## Phase 1 — Realtime rooms + invites
Deliverables:
- Broadcast create + invite flow
- LiveKit tokens minted by backend
- Guest join page (React) connects and publishes tracks
- **studio.sh dev mode** for hot-reload development
Acceptance criteria:
- Host can invite 1–4 guests; stable audio/video in preview
- `./studio.sh dev` starts all apps in development mode
- LiveKit WebRTC connections work through NAT/firewall

## Phase 2 — Scenes and show-state
Deliverables:
- Scene model in Postgres
- Redis show-state for active scene + simple assignments
- Studio UI scene buttons update state; template consumes state
- **studio.sh database operations** (migrate, seed, rollback)
Acceptance criteria:
- Changing scenes updates the program preview in template reliably
- `./studio.sh db:migrate` runs migrations successfully
- State updates propagate in real-time via WebSocket

## Phase 3 — Egress to RTMP with GPU encoding
Deliverables:
- Destination CRUD (RTMP URL + key encryption)
- Start/stop Egress jobs from API **with GPU encoding (NVENC)**
- Job status persisted and visible in UI
- **GPU monitoring in studio.sh** (encoder usage, temperature)
Acceptance criteria:
- “Go Live” streams to at least one RTMP destination using GPU encoding
- `./studio.sh gpu` shows active NVENC encoder sessions during streaming
- CPU usage remains low (<30%) during 1080p30 encoding
- Stream quality meets 6Mbps target bitrate

## Phase 4 — Overlays with assets
Deliverables:
- Upload images/videos to MinIO
- Overlay editor in studio (select asset, position, size, z-order)
- Template renders overlays above participant tiles
- **studio.sh backup/restore** for assets and database
Acceptance criteria:
- Host can show/hide multiple overlay assets during live broadcast
- `./studio.sh backup` creates complete system backup
- Asset uploads work via presigned URLs

## Phase 5 — Hardening and deployment
Deliverables:
- RBAC enforcement; signed template access tokens
- Secrets encryption for RTMP keys
- Observability: structured logs, basic metrics, healthchecks
- Test suite: API unit tests + smoke tests
- **Complete studio.sh operations** (all commands functional)
- **Production deployment guide** with SSL/TLS setup
- **studio.sh testing commands** (test, test:api, test:e2e)
Acceptance criteria:
- Restart resilience; safe handling of invalid states; basic monitoring
- `./studio.sh test` runs complete test suite
- `./studio.sh health` validates all service endpoints
- Production deployment via `./studio.sh start` with SSL/TLS
- All studio.sh commands documented and working

---

## 6. Engineering standards

### Testing
- Backend: pytest + integration tests with Testcontainers (optional)
- Frontend: Playwright smoke tests + component tests (optional)
- E2E: minimal “create broadcast → join guest → go live” automated test in staging

### Observability
- Structured JSON logs
- Metrics endpoints where practical
- Egress job logs retained and correlated with broadcast id

### Security baseline
- JWT auth; short-lived LiveKit tokens
- Encrypt RTMP stream keys at rest
- Presigned URLs for MinIO with tight TTL (e.g., 5–15 minutes)
- CORS locked to studio domains

---

## 7. Repository layout (suggested)

```
repo/
  apps/
    studio-web/            # React/TS operator UI (shadcn + tailwind)
    template-web/          # React/TS compositor template for Egress
    api/                   # FastAPI control plane
  infra/
    docker-compose.yml
    livekit/               # configs
    egress/                # configs
    nginx/                 # reverse proxy examples
  packages/
    shared-types/          # shared TS types (optional)
  docs/
    architecture.md
    api.md
    runbook.md
  studio.sh                # Control script for development and operations
```

### 7.5 Maintenance and Development Tools

#### Control Script (`studio.sh`)

A unified shell script for managing the broadcaster system in development and production environments.

**Purpose**: Simplify common operations for developers and operators by providing a single interface for all container and service management tasks.

**Supported operations**:

1. **Container Management**
   - `./studio.sh start` — Start all containers (docker compose up -d)
   - `./studio.sh stop` — Stop all containers gracefully
   - `./studio.sh restart` — Restart all containers
   - `./studio.sh kill` — Force kill all containers
   - `./studio.sh clean` — Stop and remove all containers, networks, and volumes
   - `./studio.sh status` — Show status of all services

2. **Development Server**
   - `./studio.sh dev` — Start development environment with hot-reload
     - API: uvicorn with --reload
     - studio-web: vite dev server
     - template-web: vite dev server
     - Infrastructure services in containers
   - `./studio.sh dev:api` — Start only API dev server
   - `./studio.sh dev:studio` — Start only studio-web dev server
   - `./studio.sh dev:template` — Start only template-web dev server

3. **Build Operations**
   - `./studio.sh build` — Build all Docker images
   - `./studio.sh build:api` — Build only API image
   - `./studio.sh build:studio` — Build only studio-web image
   - `./studio.sh build:template` — Build only template-web image

4. **Database Operations**
   - `./studio.sh db:migrate` — Run database migrations
   - `./studio.sh db:rollback` — Rollback last migration
   - `./studio.sh db:seed` — Seed database with test data
   - `./studio.sh db:reset` — Reset database (drop, create, migrate, seed)
   - `./studio.sh db:shell` — Open PostgreSQL shell

5. **Logs and Monitoring**
   - `./studio.sh logs` — Tail logs from all services
   - `./studio.sh logs <service>` — Tail logs from specific service
   - `./studio.sh gpu` — Show GPU usage and NVENC encoder status
   - `./studio.sh health` — Check health of all services

6. **Testing**
   - `./studio.sh test` — Run all tests
   - `./studio.sh test:api` — Run API tests
   - `./studio.sh test:studio` — Run studio-web tests
   - `./studio.sh test:e2e` — Run end-to-end tests

7. **Utilities**
   - `./studio.sh setup` — Initial setup (install deps, create .env, setup GPU)
   - `./studio.sh setup:gpu` — Configure GPU drivers and Docker runtime
   - `./studio.sh backup` — Backup database and MinIO data
   - `./studio.sh restore <backup-file>` — Restore from backup
   - `./studio.sh shell <service>` — Open shell in service container

**Implementation details**:
- Written in bash for portability
- Uses docker compose commands under the hood
- Validates environment variables before operations
- Provides colored output for better readability
- Includes error handling and rollback mechanisms
- GPU operations use nvidia-smi for monitoring
- Development mode uses docker compose override file

**Example usage**:
```bash
# Initial setup
./studio.sh setup

# Start development environment
./studio.sh dev

# In another terminal, check logs
./studio.sh logs api

# Monitor GPU usage during streaming
./studio.sh gpu

# Run tests
./studio.sh test

# Production deployment
./studio.sh build
./studio.sh start
./studio.sh health
```

**Production deployment**:
- All deployment operations managed through `studio.sh`
- Manual SSL/TLS setup with Let's Encrypt and Nginx
- Environment variables configured in `.env` file
- GPU passthrough configured in docker-compose.yml
- Health checks and monitoring via `studio.sh` commands

---

## 8. MVP definition of done
- Host can:
  - Create broadcast, invite guests, preview participants
  - Select from 3–5 scene presets
  - Upload overlay assets and show/hide them
  - Start/stop RTMP streaming via Egress
- System is runnable via `./studio.sh start` with documented configuration.
- All operations accessible through `studio.sh` control script.

---

## 9. Post-MVP roadmap

### Feature enhancements
- Scene transitions (fade/cut), lower-third designer, hotkeys
- Recording (per broadcast)
- Comment ingestion from platforms for native destinations
- Chroma key / background removal (optional)
- Multi-destination streaming with per-destination profiles

### Infrastructure improvements
- **Coolify integration**: Simplified deployment with automatic SSL/TLS, service monitoring, and one-click updates
  - Import docker-compose.yml into Coolify
  - Automatic Let's Encrypt certificate management
  - Built-in health monitoring and auto-restart
  - Environment variable management through Coolify UI
  - Log aggregation and visualization
  - Zero-downtime deployments
- Kubernetes deployment option for multi-server scaling
- CDN integration for asset delivery
- Advanced monitoring with Prometheus and Grafana
