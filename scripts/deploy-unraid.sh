#!/usr/bin/env bash
set -Eeuo pipefail

repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
env_file="$repo_dir/.env"
container_name="pisteurr"
replace_container=""
dry_run=0

usage() {
  cat <<'EOF'
Usage: scripts/deploy-unraid.sh [--env-file PATH] [--replace-container NAME] [--dry-run]

Build and run PISTEURR with Docker CLI, reading the host paths and identity
from .env. An existing PISTEURR container is replaced only after the new image
builds. To migrate the current preview on PluckyPuffin, pass
--replace-container piste-claire-preview explicitly.
EOF
}

while (($#)); do
  case "$1" in
    --replace-container)
      (($# >= 2)) || { usage >&2; exit 2; }
      replace_container="$2"
      shift 2
      ;;
    --env-file)
      (($# >= 2)) || { usage >&2; exit 2; }
      env_file="$2"
      shift 2
      ;;
    --dry-run)
      dry_run=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      usage >&2
      exit 2
      ;;
  esac
done

[[ -f "$env_file" ]] || { echo "Missing $env_file; copy .env.example to .env first." >&2; exit 2; }
declare -A env_values=()
allowed_keys=(
  PUID PGID WEB_BIND_IP WEB_PORT SOURCE_MOVIES SOURCE_TV SOURCE_ANIMES
  SOURCE_DOCUMENTAIRES SOURCE_REALITYTV SOURCE_SHORTS SOURCE_STANDUPS SOURCE_THEATRE
  PUBLISH_MOVIES PUBLISH_TV PUBLISH_ANIMES PUBLISH_DOCUMENTAIRES
  PUBLISH_REALITYTV PUBLISH_SHORTS PUBLISH_STANDUPS PUBLISH_THEATRE
  PUBLISH_MOVIES_REL PUBLISH_TV_REL PUBLISH_ANIMES_REL PUBLISH_DOCUMENTAIRES_REL
  PUBLISH_REALITYTV_REL PUBLISH_SHORTS_REL PUBLISH_STANDUPS_REL PUBLISH_THEATRE_REL TEMP_DIR
)
while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  line="${line#"${line%%[![:space:]]*}"}"
  [[ -z "$line" || "$line" == \#* ]] && continue
  [[ "$line" == *=* ]] || { echo "Invalid .env line; expected KEY=value." >&2; exit 2; }
  key="${line%%=*}"
  value="${line#*=}"
  [[ "$key" =~ ^[A-Z][A-Z0-9_]*$ ]] || { echo "Invalid .env key: $key" >&2; exit 2; }
  allowed=0
  for allowed_key in "${allowed_keys[@]}"; do
    if [[ "$key" == "$allowed_key" ]]; then
      allowed=1
      break
    fi
  done
  ((allowed)) || { echo "Unsupported .env key: $key" >&2; exit 2; }
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  if [[ "${value:0:1}" == '"' && "${value: -1}" == '"' ]]; then
    value="${value:1:${#value}-2}"
  elif [[ "${value:0:1}" == "'" && "${value: -1}" == "'" ]]; then
    value="${value:1:${#value}-2}"
  elif [[ "${value:0:1}" == '"' || "${value: -1}" == '"' || "${value:0:1}" == "'" || "${value: -1}" == "'" ]]; then
    echo "Unmatched quote in .env value: $key" >&2
    exit 2
  fi
  [[ "$value" != *'$'* && "$value" != *'`'* ]] || {
    echo "Variable expansion is not supported in .env values: $key" >&2
    exit 2
  }
  env_values["$key"]="$value"
done < "$env_file"

PUID="${env_values[PUID]:-}"
PGID="${env_values[PGID]:-}"
WEB_BIND_IP="${env_values[WEB_BIND_IP]:-127.0.0.1}"
WEB_PORT="${env_values[WEB_PORT]:-8787}"
SOURCE_MOVIES="${env_values[SOURCE_MOVIES]:-}"
SOURCE_TV="${env_values[SOURCE_TV]:-}"
SOURCE_ANIMES="${env_values[SOURCE_ANIMES]:-}"
SOURCE_DOCUMENTAIRES="${env_values[SOURCE_DOCUMENTAIRES]:-}"
SOURCE_REALITYTV="${env_values[SOURCE_REALITYTV]:-}"
SOURCE_SHORTS="${env_values[SOURCE_SHORTS]:-}"
SOURCE_STANDUPS="${env_values[SOURCE_STANDUPS]:-}"
SOURCE_THEATRE="${env_values[SOURCE_THEATRE]:-}"
TEMP_DIR="${env_values[TEMP_DIR]:-}"

: "${PUID:?Set PUID in .env}"
: "${PGID:?Set PGID in .env}"
: "${WEB_BIND_IP:=127.0.0.1}"
: "${WEB_PORT:=8787}"
: "${SOURCE_MOVIES:?Set SOURCE_MOVIES in .env}"
: "${SOURCE_TV:?Set SOURCE_TV in .env}"
: "${SOURCE_ANIMES:?Set SOURCE_ANIMES in .env}"
: "${SOURCE_DOCUMENTAIRES:?Set SOURCE_DOCUMENTAIRES in .env}"
: "${SOURCE_REALITYTV:?Set SOURCE_REALITYTV in .env}"
: "${SOURCE_SHORTS:?Set SOURCE_SHORTS in .env}"
: "${SOURCE_STANDUPS:?Set SOURCE_STANDUPS in .env}"
: "${SOURCE_THEATRE:?Set SOURCE_THEATRE in .env}"
: "${TEMP_DIR:?Set TEMP_DIR in .env}"

[[ "$PUID" =~ ^[0-9]+$ && "$PGID" =~ ^[0-9]+$ ]] || { echo "PUID and PGID must be numeric." >&2; exit 2; }
[[ "$WEB_PORT" =~ ^[0-9]+$ ]] && ((WEB_PORT >= 1 && WEB_PORT <= 65535)) || { echo "WEB_PORT must be between 1 and 65535." >&2; exit 2; }

source_names=(movies tv animes documentaires realitytv shorts standups theatre)
source_paths=("$SOURCE_MOVIES" "$SOURCE_TV" "$SOURCE_ANIMES" "$SOURCE_DOCUMENTAIRES" "$SOURCE_REALITYTV" "$SOURCE_SHORTS" "$SOURCE_STANDUPS" "$SOURCE_THEATRE")
publish_paths=()
publish_rels=()
for i in "${!source_names[@]}"; do
  lib_upper="${source_names[$i]^^}"
  publish_key="PUBLISH_${lib_upper}"
  publish_rel_key="${publish_key}_REL"
  publish_paths[$i]="${env_values[$publish_key]:-}"
  publish_rels[$i]="${env_values[$publish_rel_key]:-}"
done

for path in "${source_paths[@]}" "$TEMP_DIR" "${publish_paths[@]}"; do
  [[ -n "$path" ]] || continue
  if ((dry_run)); then
    [[ "$path" = /* ]] || { echo "Bind paths must be absolute: $path" >&2; exit 2; }
  else
    [[ -d "$path" ]] || { echo "Bind directory does not exist: $path" >&2; exit 2; }
  fi
done

if ((!dry_run)); then
  [[ -w "$TEMP_DIR" ]] || { echo "TEMP_DIR is not writable by the deploy process: $TEMP_DIR" >&2; exit 2; }
fi

configured_publish_names=()
configured_publish_paths=()
configured_publish_rels=()
for i in "${!source_names[@]}"; do
  lib="${source_names[$i]}"
  pub="${publish_paths[$i]}"
  rel="${publish_rels[$i]}"
  [[ -n "$pub" ]] || continue
  [[ -n "$rel" && "$rel" != /* ]] || { echo "Set a relative PUBLISH_${lib^^}_REL with PUBLISH_${lib^^}." >&2; exit 2; }
  if [[ "$lib" != movies || "$rel" != . ]]; then
    IFS='/' read -r -a rel_parts <<< "$rel"
    for part in "${rel_parts[@]}"; do
      [[ -n "$part" && "$part" != "." && "$part" != ".." ]] || {
        echo "Unsafe PUBLISH_${lib^^}_REL: $rel" >&2
        exit 2
      }
    done
  fi
  if ((!dry_run)); then
    source_real="$(realpath -e -- "${source_paths[$i]}")"
    publish_real="$(realpath -e -- "$pub")"
    case "$publish_real/" in
      "$source_real/"*) ;;
      *) echo "PUBLISH_${lib^^} must resolve below its source root." >&2; exit 2 ;;
    esac
    if [[ "$publish_real" == "$source_real" ]]; then
      expected_rel=.
    else
      expected_rel="${publish_real#"$source_real"/}"
    fi
    [[ "$rel" == "$expected_rel" ]] || {
      echo "PUBLISH_${lib^^}_REL must match its host path (expected $expected_rel)." >&2
      exit 2
    }
    temp_real="$(realpath -e -- "$TEMP_DIR")"
    case "$temp_real/" in
      "$source_real/"*|"$publish_real/"*) echo "TEMP_DIR overlaps a media or publication root." >&2; exit 2 ;;
    esac
    case "$source_real/" in
      "$temp_real/"*) echo "TEMP_DIR must not contain media roots." >&2; exit 2 ;;
    esac
  fi
  configured_publish_names+=("$lib")
  configured_publish_paths+=("$pub")
  configured_publish_rels+=("$rel")
done

if ((dry_run)); then
  printf 'Would build image pisteurr:local from %s\n' "$repo_dir"
  printf 'Would run container %s as %s:%s on %s:%s\n' "$container_name" "$PUID" "$PGID" "$WEB_BIND_IP" "$WEB_PORT"
  for i in "${!source_paths[@]}"; do
    printf '  read-only %s -> /media/source/%s\n' "${source_paths[$i]}" "${source_names[$i]}"
  done
  for i in "${!configured_publish_names[@]}"; do
    printf '  read-write %s -> /media/publish/%s\n' "${configured_publish_paths[$i]}" "${configured_publish_names[$i]}"
  done
  printf '  read-write %s -> /work\n' "$TEMP_DIR"
  [[ -z "$replace_container" ]] || printf 'Would replace container %s after the new image builds\n' "$replace_container"
  exit 0
fi

if ((!dry_run)); then
  temp_real="$(realpath -e -- "$TEMP_DIR")"
  for path in "${source_paths[@]}"; do
    source_real="$(realpath -e -- "$path")"
    case "$temp_real/" in
      "$source_real/"*) echo "TEMP_DIR must not be inside a media source." >&2; exit 2 ;;
    esac
    case "$source_real/" in
      "$temp_real/"*) echo "TEMP_DIR must not contain a media source." >&2; exit 2 ;;
    esac
  done
fi

docker build --tag pisteurr:local "$repo_dir"

old_name=""
if docker container inspect "$container_name" >/dev/null 2>&1; then
  old_name="$container_name"
elif [[ -n "$replace_container" ]]; then
  docker container inspect "$replace_container" >/dev/null 2>&1 || {
    echo "Container to replace was not found: $replace_container" >&2
    exit 2
  }
  old_name="$replace_container"
fi

backup_name=""
rollback() {
  local status=$?
  if ((status != 0)) && [[ -n "$backup_name" ]]; then
    echo "Deployment failed; restoring $old_name." >&2
    if docker container inspect "$backup_name" >/dev/null 2>&1; then
      docker rm --force "$container_name" >/dev/null 2>&1 || true
      docker rename "$backup_name" "$old_name" >/dev/null 2>&1 || true
    elif [[ "$old_name" != "$container_name" ]]; then
      docker rm --force "$container_name" >/dev/null 2>&1 || true
    fi
    docker start "$old_name" >/dev/null 2>&1 || true
  elif ((status != 0)); then
    docker rm --force "$container_name" >/dev/null 2>&1 || true
  fi
  exit "$status"
}
trap rollback EXIT

if [[ -n "$old_name" ]]; then
  backup_name="pisteurr-rollback-$(date -u +%Y%m%d%H%M%S)"
  docker stop "$old_name" >/dev/null
  docker rename "$old_name" "$backup_name"
fi

run_args=(
  docker run --detach --name "$container_name" --init
  --restart unless-stopped
  --user "$PUID:$PGID"
  --read-only --cap-drop ALL --security-opt no-new-privileges:true
  --publish "$WEB_BIND_IP:$WEB_PORT:8080"
  --tmpfs /tmp:rw,noexec,nosuid,size=32m
  --env PISTE_BIND=0.0.0.0 --env PISTE_PORT=8080
  --env PISTE_SOURCE=/media/source --env PISTE_PUBLISH=/media/publish --env PISTE_TEMP=/work
)
for i in "${!source_paths[@]}"; do
  run_args+=(--mount "type=bind,source=${source_paths[$i]},target=/media/source/${source_names[$i]},readonly")
done
for i in "${!configured_publish_names[@]}"; do
  lib="${configured_publish_names[$i]}"
  lib_upper="${lib^^}"
  run_args+=(--env "PISTE_PUBLISH_${lib_upper}_REL=${configured_publish_rels[$i]}")
  run_args+=(--mount "type=bind,source=${configured_publish_paths[$i]},target=/media/publish/${lib}")
done
run_args+=(--mount "type=bind,source=$TEMP_DIR,target=/work" pisteurr:local)
"${run_args[@]}" >/dev/null

healthy=0
for _ in {1..18}; do
  state="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container_name" 2>/dev/null || true)"
  if [[ "$state" == healthy ]]; then healthy=1; break; fi
  [[ "$state" != unhealthy && "$state" != exited ]] || break
  sleep 5
done
if ((healthy == 0)); then
  docker logs --tail 80 "$container_name" >&2 || true
  echo "PISTEURR did not become healthy; rollback will restore the previous container." >&2
  exit 1
fi

if [[ -n "$backup_name" ]]; then
  docker rm "$backup_name" >/dev/null
  backup_name=""
fi
trap - EXIT
echo "PISTEURR is healthy at http://$WEB_BIND_IP:$WEB_PORT."
