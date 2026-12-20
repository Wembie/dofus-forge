#!/usr/bin/env bash
# Forge audit measurement campaign (docs/forge-audit/README.md). Run from the
# repo root once nothing else loads the CPU (timings are wall-clock):
#   bash bench/forge-audit/campaign.sh <step> [wasm dir]
# Steps: profile | anytime | long | scaling | early-hammer | prepare
set -euo pipefail
W=bench/forge/.work/audit
WASM=${2:-$W/wasm-base}
IN=$W/inputs
QUICK="pvm-air-mono pvm-earth-mono pvm-crit-full pvm-tank pvp-air-sram pvp-full-res dmg-air-expected dmg-earth-iop dmg-pvp-combo opt-no-dracorunes opt-passives-max lvl-150-str edge-impossible player-str-crit-res explore-87d39878"
SCALE="pvm-air-mono pvm-tank pvp-full-res dmg-earth-iop player-str-crit-res cons-cond-two-stats"
PROFILER=$(ls -t rust-optimizer/target-audit/release/deps/forge_profile-*.exe | head -1)
all_inputs() { ls $IN/*.json; }

case "$1" in
  profile)
    # Native, one Worker's share (24 islands), single thread, with probes.
    rm -f $W/profile.jsonl
    all_inputs | xargs -P 4 -I{} env PROFILE_INPUT={} PROFILE_OUTPUT=$W/profile.jsonl PROFILE_GENS=60 "$PROFILER" --ignored --exact profile_order --nocapture 2>&1 | grep forge_profile
    ;;
  anytime)
    # Every order, 3 seeds, 30 s from the click, Standard-like (4 Workers x 24 islands, 3 s temper).
    rm -f $W/anytime-base.jsonl
    all_inputs | xargs -P 3 -I{} node bench/forge-audit/anytime-wasm.mjs --wasm "$WASM" --out $W/anytime-base.jsonl --label base --seconds 30 --seeds 1,2,3 {}
    ;;
  long)
    # The quick tier at 60 s.
    rm -f $W/anytime-long.jsonl
    for id in $QUICK; do echo $IN/$id.json; done | xargs -P 3 -I{} node bench/forge-audit/anytime-wasm.mjs --wasm "$WASM" --out $W/anytime-long.jsonl --label long60 --seconds 60 --seeds 1,2,3 {}
    ;;
  scaling)
    # Worker count, nothing else running: islands as useForge picks them.
    rm -f $W/scaling.jsonl
    for n in 1 2 4 8 16; do
      islands=$(( 96 / n > 24 ? 96 / n : 24 ))
      for id in $SCALE; do node bench/forge-audit/anytime-wasm.mjs --wasm "$WASM" --out $W/scaling.jsonl --label "w$n" --workers $n --islands $islands --seconds 20 --seeds 1,2 $IN/$id.json; done
    done
    ;;
  early-hammer)
    # Driver-only experiment: extra hammer passes at generations 1,2,4,8,16.
    rm -f $W/early-hammer.jsonl
    for id in $QUICK; do echo $IN/$id.json; done | xargs -P 3 -I{} node bench/forge-audit/anytime-wasm.mjs --wasm "$WASM" --out $W/early-hammer.jsonl --label early-hammer --early-hammers 1,2,4,8,16 --seconds 30 --seeds 1,2,3 {}
    for id in $QUICK; do echo $IN/$id.json; done | xargs -P 3 -I{} node bench/forge-audit/anytime-wasm.mjs --wasm "$WASM" --out $W/early-hammer.jsonl --label control --seconds 30 --seeds 1,2,3 {}
    ;;
  prepare)
    npx tsx --tsconfig tsconfig.bench.json bench/forge-audit/time-prepare.ts --repeat 1 > $W/prepare-times.json
    ;;
  *) echo "unknown step $1"; exit 1 ;;
esac
