#!/usr/bin/env bash
set -Eeuo pipefail

repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
target="${PISTEURR_SSH_TARGET:-root@192.168.1.10}"
server_root="/mnt/user/appdata/pisteurr"
replace_container="piste-claire-preview"
dry_run=0

usage() {
  cat <<'EOF'
Usage: scripts/deploy-to-unraid.sh [--target SSH_TARGET] [--dry-run]

Transfer the current clean Git commit to a versioned directory on PluckyPuffin,
then run its Docker CLI deploy script over SSH. The NAS keeps a persistent .env
outside the version directory and does not need GitHub credentials or Compose.
EOF
}

while (($#)); do
  case "$1" in
    --target)
      (($# >= 2)) || { usage >&2; exit 2; }
      target="$2"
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

revision="$(git -C "$repo_dir" rev-parse HEAD)"
if [[ -n "$(git -C "$repo_dir" status --porcelain)" ]]; then
  echo "Refusing to deploy: the local worktree must be clean." >&2
  exit 2
fi
release_dir="$server_root/releases/$revision"

if ((dry_run)); then
  printf 'Would transfer commit %s to %s:%s\n' "$revision" "$target" "$release_dir"
  printf 'Would deploy with the persistent config %s/.env\n' "$server_root"
  printf 'Would replace %s only after the new container passes healthcheck\n' "$replace_container"
  exit 0
fi

ssh -o BatchMode=yes "$target" "mkdir -p '$release_dir' '$server_root/releases'"
git -C "$repo_dir" archive "$revision" | ssh -o BatchMode=yes "$target" "tar -x -C '$release_dir' --no-same-owner"
ssh -o BatchMode=yes "$target" "
  if [ ! -f '$server_root/.env' ]; then
    cp '$release_dir/.env.example' '$server_root/.env'
    chmod 600 '$server_root/.env'
  fi
  ln -sfn '../../.env' '$release_dir/.env'
  cd '$release_dir'
  ./scripts/deploy-unraid.sh --replace-container '$replace_container'
"
