# AVADO Tailscale package image.
#
# Build context is the repository root (docker-compose.yml: context ".",
# dockerfile "build/Dockerfile"), so the image can read the package version
# from dappnode_package.json. See /.dockerignore for what is sent.
#
# containerboot, tailscale and tailscaled are the official static binaries,
# copied from the official image pinned by digest. They run on the same node:22
# base as the AI Connect package. Node 22.24.0 is the security release of 2026-12-07,
# checked 2026-12-18.

# Base images, pinned by digest (the multi-arch index digest). The tag is only
# a label; the digest decides. Update tag and digest together: get the digest
# with `docker buildx imagetools inspect <image>:<tag>` (the "Digest:" line).
ARG TAILSCALE_IMAGE=tailscale/tailscale:v1.106.6@sha256:b6f00ab1c0a8423591e587847c58ac21f64c043fc644a161a7f85791dbd94f45
ARG NODE_IMAGE=node:22.24.0-bookworm@sha256:a9d1a8d55c021ed343f07bf360b214da01a663c00e1ea1ab925e64b296611a31
ARG NODE_SLIM_IMAGE=node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070

FROM --platform=linux/amd64 ${TAILSCALE_IMAGE} AS tailscale

########## Service: install, type-check, test, build
FROM --platform=linux/amd64 ${NODE_IMAGE} AS service
WORKDIR /usr/src/service
COPY build/service/package.json build/service/yarn.lock ./
RUN yarn install --frozen-lockfile
COPY build/service/ ./
# A failing check or test fails the image build.
RUN yarn lint && yarn test
RUN yarn build \
    && yarn install --frozen-lockfile --production --ignore-scripts --prefer-offline \
    && mkdir -p /out \
    && cp -a package.json dist public node_modules /out/

########## Runtime
# Kernel mode, set up like DAppNode's Tailscale package: Tailscale's containerboot runs tailscaled
# with /dev/net/tun (mounted by the manifest) and NET_ADMIN. The iptables tools are for
# TS_DEBUG_FIREWALL_MODE=auto (tailscaled may pick iptables or nftables); all of it happens inside
# this container's own network, never on the box.
FROM --platform=linux/amd64 ${NODE_SLIM_IMAGE}

COPY --from=tailscale /usr/local/bin/containerboot /usr/local/bin/tailscale /usr/local/bin/tailscaled /usr/local/bin/
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates iptables \
    && rm -rf /var/lib/apt/lists/* \
    && command -v setpriv
COPY --from=service /out /usr/src/service
COPY build/start.sh /usr/local/bin/avado-tailscale-start

COPY dappnode_package.json /tmp/dappnode_package.json
RUN node -e 'const v = require("/tmp/dappnode_package.json").version; \
        if (!/^[0-9A-Za-z.+-]+$/.test(v || "")) { console.error("bad package version"); process.exit(1); } \
        require("fs").writeFileSync("/usr/src/service/package-version", v + "\n");' \
    && rm /tmp/dappnode_package.json \
    && test -f /usr/src/service/dist/server.js \
    && test -f /usr/src/service/public/index.html \
    && tailscale version \
    && test -x /usr/local/bin/containerboot && test -x /usr/local/bin/avado-tailscale-start

# containerboot settings, as in DAppNode's package. TS_AUTHKEY, TS_ROUTES, TS_EXTRA_ARGS and
# TS_DEBUG_FIREWALL_MODE are also in the manifest, so the Admin shows them.
ENV TS_STATE_DIR=/data/tailscale \
    TS_SOCKET=/var/run/tailscale/tailscaled.sock \
    TS_USERSPACE=false \
    TS_AUTH_ONCE=true \
    TS_BOOT_TIMEOUT=1h \
    TS_DEBUG_FIREWALL_MODE=auto \
    TS_HOSTNAME=avado \
    TS_ROUTES=172.33.0.0/23 \
    TS_EXTRA_ARGS= \
    NODE_OPTIONS=--max-old-space-size=96 \
    NODE_ENV=production \
    STATE_DIR=/data \
    PUBLIC_DIR=/usr/src/service/public \
    PORT=80
WORKDIR /usr/src/service
EXPOSE 80
CMD ["/usr/local/bin/avado-tailscale-start"]
