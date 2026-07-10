# Recruiting Engine service image
#
# Build from the Athlete Houze repository root:
#   docker build -f services/recruiting-engine/Dockerfile -t athlete-houze-recruiting-engine .
#
# Run:
#   docker run --rm -p 8787:8787 \
#     -e RECRUITING_ENGINE_SERVICE_TOKEN=dev-local-token \
#     athlete-houze-recruiting-engine

FROM node:20-bookworm-slim

ARG RECRUITING_ENGINE_VERSION=0.1.0
ARG RECRUITING_ENGINE_BUILD_SHA=unknown
ARG RECRUITING_ENGINE_BUILD_TIME=unknown

WORKDIR /app

# System packages: Python runtime + libs used by football-contact-engine (lxml).
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    ca-certificates \
    libxml2 \
    libxslt1.1 \
  && rm -rf /var/lib/apt/lists/*

# Install Node deps before NODE_ENV=production so tsx (devDependency) is available.
COPY package.json package-lock.json ./
RUN npm ci \
  && npm cache clean --force

# Root tsconfig provides `@/*` path aliases used by tsx at runtime.
COPY tsconfig.json ./

ENV NODE_ENV=production \
    RECRUITING_ENGINE_HOST=0.0.0.0 \
    RECRUITING_ENGINE_PORT=8787 \
    RECRUITING_ENGINE_PYTHON=/opt/engine-venv/bin/python \
    RECRUITING_ENGINE_WORK_ROOT=/app/services/recruiting-engine/.work \
    FOOTBALL_CONTACT_ENGINE_ROOT=/app/tools/football-contact-engine \
    RECRUITING_ENGINE_VERSION=${RECRUITING_ENGINE_VERSION} \
    RECRUITING_ENGINE_BUILD_SHA=${RECRUITING_ENGINE_BUILD_SHA} \
    RECRUITING_ENGINE_BUILD_TIME=${RECRUITING_ENGINE_BUILD_TIME} \
    PATH="/opt/engine-venv/bin:${PATH}"

# Shared recruiting-board modules used by the service (path alias @/*).
COPY src/lib/recruiting-board ./src/lib/recruiting-board
COPY src/lib/athlete-houze ./src/lib/athlete-houze
COPY src/test/stubs ./src/test/stubs

# Service source
COPY services/recruiting-engine ./services/recruiting-engine

# Python football contact engine (matching logic unchanged)
COPY tools/football-contact-engine ./tools/football-contact-engine

RUN python3 -m venv /opt/engine-venv \
  && /opt/engine-venv/bin/pip install --no-cache-dir --upgrade pip \
  && /opt/engine-venv/bin/pip install --no-cache-dir \
       -r /app/tools/football-contact-engine/requirements.txt \
  && mkdir -p /app/services/recruiting-engine/.work \
  && chown -R node:node \
       /app/services/recruiting-engine/.work \
       /app/tools/football-contact-engine/outputs \
       /app/tools/football-contact-engine/data

USER node

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.RECRUITING_ENGINE_PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "--require", "./services/recruiting-engine/src/preload.cjs", "--import", "tsx", "services/recruiting-engine/src/index.ts"]
