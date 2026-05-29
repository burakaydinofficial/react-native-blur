#!/usr/bin/env bash
# Build the pinned e2e image and run the containerized Android-emulator test
# suite. Invoked by `npm run test:e2e:android` from the repo root.
#
# The suite (see e2e/docker/entrypoint.sh) runs two Maestro flows on a headless,
# KVM-accelerated emulator and passes iff each matches its expected outcome:
#   navigation-stress  -> the app SURVIVES repeated push/pop transitions with a
#                         BlurView mounted (the task's core regression guard).
#   blurtype-crash     -> the app CRASHES on <BlurView blurType="regular"> — the
#                         real documented bug margelo/react-native-blur#644 —
#                         proving the harness detects native Fabric crashes.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
IMAGE="${E2E_IMAGE:-rn-blur-e2e:latest}"

cd "$REPO_ROOT"

if [ ! -e /dev/kvm ]; then
  echo "ERROR: /dev/kvm not found. The Android emulator needs KVM hardware acceleration." >&2
  echo "       On Linux: install KVM and make sure your user can read/write /dev/kvm." >&2
  exit 1
fi

echo "==> Building image '$IMAGE' (first build downloads the SDK/NDK + gradle deps; this is slow)..."
DOCKER_BUILDKIT=1 docker build -f e2e/docker/Dockerfile -t "$IMAGE" .

mkdir -p e2e/artifacts

echo "==> Running containerized e2e suite (navigation-stress + blurtype-crash)..."
set +e
docker run --rm \
  --device /dev/kvm \
  -v "$REPO_ROOT/e2e/artifacts:/work/artifacts" \
  "$IMAGE"
RC=$?
set -e

# Artifacts are written by root inside the container; hand them back to the
# invoking user so they're readable/cleanable on the host.
docker run --rm -v "$REPO_ROOT/e2e/artifacts:/x" alpine \
  chown -R "$(id -u):$(id -g)" /x >/dev/null 2>&1 || true

echo "==> Suite exit code: $RC (artifacts in e2e/artifacts/)"
exit "$RC"
