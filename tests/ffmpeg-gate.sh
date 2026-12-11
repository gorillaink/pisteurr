#!/bin/sh
set -eu

gate=${PISTE_QA_GATE:?}
real_ffmpeg=${PISTE_QA_REAL_FFMPEG:?}

if mv -- "$gate/armed" "$gate/paused" 2>/dev/null; then
    deadline=$(( $(date +%s) + 15 ))
    while [ ! -f "$gate/release" ]; do
        if [ "$(date +%s)" -ge "$deadline" ]; then
            printf 'Expiration du point de pause FFmpeg de recette\n' >&2
            exit 1
        fi
        sleep 0.05
    done
fi

exec "$real_ffmpeg" "$@"
