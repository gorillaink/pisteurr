#!/bin/sh
set -eu

if [ "$#" -ne 1 ]; then
    printf 'Usage: %s <nouveau-dossier-source>\n' "$0" >&2
    exit 2
fi

mkdir -- "$1"
source_dir=$(CDPATH= cd -- "$1" && pwd)
scratch_dir=$(mktemp -d)
trap 'rm -rf -- "$scratch_dir"' EXIT

cat > "$scratch_dir/subtitles.srt" <<'SUBTITLES'
1
00:00:00,250 --> 00:00:01,350
Sous-titre synthétique
SUBTITLES

cat > "$scratch_dir/chapters.ffmeta" <<'CHAPTERS'
;FFMETADATA1
[CHAPTER]
TIMEBASE=1/1000
START=0
END=1000
title=Premier
[CHAPTER]
TIMEBASE=1/1000
START=1000
END=2000
title=Second
CHAPTERS

printf 'Pièce jointe synthétique\n' > "$scratch_dir/attachment.txt"

ffmpeg -v error -nostdin -filter_complex_threads 1 -filter_threads 1 \
    -f lavfi -i 'testsrc2=size=128x72:rate=12:duration=2' \
    -f lavfi -i 'smptebars=size=96x64:rate=8:duration=2' \
    -f lavfi -i 'sine=frequency=440:sample_rate=48000:duration=2' \
    -f lavfi -i 'sine=frequency=660:sample_rate=48000:duration=2' \
    -i "$scratch_dir/subtitles.srt" -f ffmetadata -i "$scratch_dir/chapters.ffmeta" \
    -map 0:v -map 1:v -map 2:a -map 3:a -map 4:s -map_chapters 5 \
    -c:v libx264 -threads:v 1 -preset ultrafast -pix_fmt yuv420p \
    -c:a aac -c:s srt \
    -metadata:s:a:0 language=fra -metadata:s:a:0 title=Français \
    -metadata:s:a:1 language=eng -metadata:s:a:1 title=English \
    -metadata:s:s:0 language=fra -metadata:s:s:0 title=Français \
    -attach "$scratch_dir/attachment.txt" -metadata:s:t:0 mimetype=text/plain \
    "$source_dir/multitrack.mkv"

ffmpeg -v error -nostdin -filter_threads 1 \
    -i "$source_dir/multitrack.mkv" -f lavfi -i 'color=blue:size=64x64:rate=1:duration=1' \
    -map 0:v:0 -map 0:a:0 -map 0:s:0 -map 1:v:0 -map_chapters -1 \
    -c copy -c:s mov_text -c:v:1 mjpeg -threads:v:1 1 -frames:v:1 1 \
    -pix_fmt:v:1 yuvj420p -disposition:v:1 attached_pic \
    -metadata:s:a:0 language=und "$source_dir/cover.mp4"

mkdir -- "$source_dir/Dossier test"
ffmpeg -v error -nostdin -i "$source_dir/multitrack.mkv" \
    -map 0:v:0 -map 0:a:1 -map_chapters -1 -c copy "$source_dir/Dossier test/Exemple.MOV"

ffmpeg -v error -nostdin -i "$source_dir/multitrack.mkv" \
    -map 0:v:0 -map_chapters -1 -map_metadata -1 -metadata:s:v:0 DURATION= \
    -c copy -f matroska -live 1 "$source_dir/duree-indeterminee.mkv"

ffmpeg -v error -nostdin -i "$source_dir/multitrack.mkv" \
    -map 0:v:0 -map_chapters -1 -c:v libvpx -threads:v 1 "$source_dir/vp8.mkv"

ffmpeg -v error -nostdin -i "$source_dir/multitrack.mkv" \
    -f lavfi -i 'anullsrc=channel_layout=5.1(side):sample_rate=48000:duration=2' \
    -f lavfi -i 'anullsrc=channel_layout=7.1:sample_rate=48000:duration=2' \
    -map 0:v:0 -map 1:a -map 2:a -map_chapters -1 \
    -c:v copy -c:a:0 eac3 -c:a:1 flac "$source_dir/multicanal.mkv"

printf 'Ce fichier de test ne peut pas être inspecté par ffprobe.\n' > "$source_dir/illisible.mkv"
mkdir -- "$source_dir/Dossier test/Niveau"
cp -- "$source_dir/multitrack.mkv" "$source_dir/Dossier test/Niveau/Encore.mkv"
ln -s -- multitrack.mkv "$source_dir/lien.mkv"
ln -s -- 'Dossier test' "$source_dir/Lien dossier"
