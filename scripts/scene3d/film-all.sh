#!/usr/bin/env bash
# Films every model and the wide scene, two at a time, each in its own browser (more at once can overload the graphics
# card). A model that failed is filmed again on its own. Give names to film only those.
set -uo pipefail
cd "$(dirname "$0")/../.."
film() { node scripts/scene3d/render.mjs "$1" 2>&1 | grep -E "frames|Error" | head -3; }
export -f film
names=("$@")
[ ${#names[@]} -gt 0 ] || names=(phone parcel scooter wallet shop shield control pin gears prices mail hub cart people calendar bell invoice inspect repair journey)
start=$(mktemp)
printf '%s\n' "${names[@]}" | xargs -P 2 -I{} bash -c 'film {}'
for n in "${names[@]}"; do
  [ -s "public/icons3d/$n.avif" ] && [ "public/icons3d/$n.avif" -nt "$start" ] || { echo "again: $n"; film "$n"; }
done
rm -f "$start"
