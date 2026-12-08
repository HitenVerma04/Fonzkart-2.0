#!/usr/bin/env bash
# Renders each ad page to a PNG at its exact size with headless Edge: ./render.sh [name ...]  (default: all, then the overview)
# Output: marketing/ads/out/<name>.png. The A4 poster also gets a print PDF (out/ad6-poster-a4.pdf) and the overview
# sheet becomes out/Fonzkart-Ad-Banners.pdf.
set -e
cd "$(dirname "$0")"
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
SRC="$(cd src && pwd -W)"
OUT="$(mkdir -p out && cd out && pwd -W)"
PROFILE="$(cygpath -w "${TMP:-/tmp}")/fz-ads-edge"
declare -A SIZE=(
  [ad1-square]=1080,1080
  [ad2-portrait]=1080,1350
  [ad3-story]=1080,1920
  [ad4-landscape]=1200,628
  [ad5-300x250]=300,250
  [ad5-336x280]=336,280
  [ad5-728x90]=728,90
  [ad5-300x600]=300,600
  [ad5-160x600]=160,600
  [ad5-320x50]=320,50
  [ad5-320x100]=320,100
  [ad6-poster-a4]=794,1123
  [overview]=1600,1880
)
# Pixels per CSS px: the A4 poster is laid out at 96 dpi and saved at 300 dpi (2481 x 3509).
declare -A SCALE=( [ad6-poster-a4]=3.125 )

# Prints a page to PDF at its own @page size.
pdf() {
  "$EDGE" --headless=new --disable-gpu --no-pdf-header-footer --print-to-pdf-no-header --user-data-dir="$PROFILE-$1-pdf" \
    --print-to-pdf="$OUT/$2" "file:///$SRC/$1.html" >/dev/null 2>&1
  for _ in $(seq 60); do [ -s "out/$2" ] && break; sleep 0.5; done
  [ -s "out/$2" ] || { echo "FAILED $2"; exit 1; }
  echo "$1 -> out/$2"
}

names=("$@")
[ ${#names[@]} -eq 0 ] && names=($(printf '%s\n' "${!SIZE[@]}" | grep -v '^overview$' | sort) overview)
for n in "${names[@]}"; do
  [ -f "src/$n.html" ] || { echo "skip $n (no page)"; continue; }
  rm -f "out/$n.png"
  # --disable-lcd-text: greyscale text edges (no red/blue ClearType fringes in the PNGs).
  "$EDGE" --headless=new --disable-gpu --hide-scrollbars --disable-lcd-text --force-device-scale-factor="${SCALE[$n]:-1}" \
    --user-data-dir="$PROFILE-$n" --window-size="${SIZE[$n]}" --screenshot="$OUT/$n.png" "file:///$SRC/$n.html" >/dev/null 2>&1
  # Edge's launcher can return before the browser has written the file: wait for it (up to 30 s).
  for _ in $(seq 60); do [ -s "out/$n.png" ] && break; sleep 0.5; done
  [ -s "out/$n.png" ] || { echo "FAILED $n"; exit 1; }
  echo "$n ${SIZE[$n]} x${SCALE[$n]:-1} -> out/$n.png"
  if [ "$n" = ad6-poster-a4 ]; then rm -f "out/$n.pdf"; pdf "$n" "$n.pdf"; fi
  if [ "$n" = overview ]; then rm -f out/Fonzkart-Ad-Banners.pdf; pdf "$n" Fonzkart-Ad-Banners.pdf; fi
done
