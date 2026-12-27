#!/bin/bash
# Asset pipeline lever for builder-game Sculta models.
# Writes each .sculta source (already on disk except where noted), runs strict
# eval per model, and appends WT/NM/bbox/vol to verification.log in this dir.
# Usage: bash build-sculta.sh   (run from repo/assets/sculta/)
set -u
SCULTA=/home/hatch/workspace/modelling/sculta/target/release/sculta
LOG=verification.log
: > "$LOG"
fail=0
for d in stone-axe-head stone-axe hammer fence-post fence-rail timber-beam anvil campfire-stone-ring log-pile spear bow footprint droppings trampled-grass fishing-rod stone-pick workbench storage-chest scarecrow; do
  echo "=== $d ===" | tee -a "$LOG"
  (cd "$d" && "$SCULTA" eval --strict --critique --scene \
    --out "$d.glb" --render "$d.png" "$d.sculta" 2>&1 | tee -a "../$LOG")
  if [ "${PIPESTATUS[0]}" -ne 0 ]; then echo "FAIL $d" | tee -a "$LOG"; fail=1; fi
done
echo "fail=$fail" | tee -a "$LOG"
exit $fail
