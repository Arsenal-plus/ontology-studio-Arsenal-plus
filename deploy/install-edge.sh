#!/usr/bin/env bash
# Install the public editor next to an existing Caddy Docker container.
# Usage: bash deploy/install-edge.sh DOMAIN NETWORK CADDY_CONTAINER CADDYFILE [OTHER_HEALTH_URL]
set -Eeuo pipefail
umask 077
die() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 4 || $# == 5 ]] || die 'Expected DOMAIN NETWORK CADDY_CONTAINER CADDYFILE [OTHER_HEALTH_URL]'
domain=$1
export PROXY_NETWORK=$2
proxy=$3
config=$4
guard=${5:-}
[[ $domain =~ ^([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$ ]] || die 'Supply a DNS hostname'
[[ $PROXY_NETWORK =~ ^[a-zA-Z0-9_.-]+$ && $proxy =~ ^[a-zA-Z0-9_.-]+$ ]] || die 'Invalid Docker names'
[[ -z $guard || $guard == https://* ]] || die 'Health check must use HTTPS'
[[ $config == /* && -f $config && ! -L $config && -w $config ]] || die 'Expected writable absolute path to the live Caddyfile'
cd "$(dirname "$0")/.."
for binary in docker curl flock getent git cmp; do command -v "$binary" >/dev/null || die "Missing $binary"; done
docker compose version
exec 9<"$config"
flock -n 9 || die 'Another installation is in progress'
getent ahosts "$domain" >/dev/null || die "Create a DNS record for $domain before deploying"
export REVISION
REVISION=$(git rev-parse --short=12 HEAD)
export STUDIO_PORT=${STUDIO_PORT:-18477}
[[ $STUDIO_PORT =~ ^[0-9]{1,5}$ ]] || die 'Invalid local port'
compose() { docker compose -p ontograph -f compose.yaml -f compose.edge.yaml "$@"; }
caddy() { docker exec "$proxy" caddy "$@" --config /etc/caddy/Caddyfile --adapter caddyfile; }
healthy() { [[ -z $guard ]] || curl --fail --silent --show-error --max-time 12 "$guard" -o /dev/null; }
same_config() { docker exec "$proxy" cat /etc/caddy/Caddyfile | cmp -s "$config" -; }
same_config || die 'Container uses a different Caddyfile'
docker inspect -f '{{range $name,$net := .NetworkSettings.Networks}}{{println $name}}{{end}}' "$proxy" | grep -Fx -- "$PROXY_NETWORK" >/dev/null || die 'Caddy is outside the requested network'
caddy validate
healthy || die 'Existing service is unhealthy'
# Keep snapshots out of the web root and git working tree.
state=${ONTOGRAPH_STATE_DIR:-/var/backups/ontograph}
mkdir -p "$state"
snapshot=$(mktemp -d "$state/edge-XXXXXXXX")
printf 'Backup: %s\n' "$snapshot"
cp "$config" "$snapshot/Caddyfile"
docker ps --format '{{.Names}} {{.Image}} {{.Status}} {{.Ports}}' >"$snapshot/containers"
docker network inspect -f '{{range .Containers}}{{println .Name}}{{end}}' "$PROXY_NETWORK" >"$snapshot/network"
cat >"$snapshot/site" <<SITE
# BEGIN ontograph-editor
$domain {
	encode zstd gzip
	reverse_proxy ontograph-editor:3000
}
# END ontograph-editor
SITE
change=1
if grep -Fqx '# BEGIN ontograph-editor' "$config"; then
  sed -n '/^# BEGIN ontograph-editor$/,/^# END ontograph-editor$/p' "$config" | cmp -s - "$snapshot/site" || die 'A different Ontograph route already exists'
  change=0
elif grep -Fq -- "$domain" "$config"; then
  die 'The hostname is already present in Caddyfile. Check the existing route.'
fi
if ((change)); then
  { cat "$snapshot/Caddyfile"; printf '\n'; cat "$snapshot/site"; } >"$snapshot/candidate"
  docker exec -i "$proxy" caddy validate --config - --adapter caddyfile <"$snapshot/candidate"
fi
existing=$(compose ps -aq editor)
previous=''
if [[ -n $existing ]]; then
  previous=$(docker inspect -f '{{.Config.Image}}' "$existing")
  [[ $previous == ontograph:* ]] || die 'Another installation already occupies this project'
  printf '%s\n' "$previous" >"$snapshot/image"
fi
compose build editor
modified=0
started=0
rollback() {
  local code=$?
  trap - EXIT
  set +e
  if ((modified)); then
    if cmp -s "$snapshot/candidate" "$config"; then
      cat "$snapshot/Caddyfile" >"$config"
      caddy validate && caddy reload
    else
      echo "Caddyfile changed externally. Inspect backup $snapshot" >&2
    fi
  fi
  if ((started)); then
    if [[ -n $previous ]]; then
      REVISION=${previous#ontograph:} compose up -d --no-build --wait editor
    else
      compose stop editor
    fi
  fi
  printf 'Installation failed. Inspect %s\n' "$snapshot" >&2
  exit "$code"
}
trap rollback EXIT
started=1
compose up -d --no-build --wait --wait-timeout 75 editor
curl -fsS --max-time 6 "http://127.0.0.1:$STUDIO_PORT/healthz" | grep -Fq '"ok":true'
if ((change)); then
  cmp -s "$config" "$snapshot/Caddyfile" && same_config || die 'Caddyfile changed during build'
  # Preserve the inode of the file bind-mounted by Docker.
  modified=1
  cat "$snapshot/candidate" >"$config"
  same_config || die 'Caddy mount is stale'
  caddy validate
  caddy reload
fi
healthy || die 'Existing service failed health check'
curl --retry 15 --retry-all-errors --retry-delay 4 --max-time 8 -fsS "https://$domain/healthz" | grep -Fq '"ok":true'
curl -fsS --max-time 10 "https://$domain/" | grep -Fq 'Онтограф'
healthy || die 'Existing service failed health check'
trap - EXIT
printf 'Ready https://%s/ (revision %s)\n' "$domain" "$REVISION"
