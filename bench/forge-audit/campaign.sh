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
# run_set <label> <inputs> <harness options...>: 3 orders at a time, one output file per order.
run_set() {
  local label=$1 inputs=$2; shift 2
  mkdir -p $W/runs/$label; rm -f $W/runs/$label/*.jsonl
  echo "$inputs" | xargs -P 3 -I{} sh -c 'a=$1 w=$2 l=$3 f=$4; shift 4; node bench/forge-audit/anytime-wasm.mjs --wasm "$a" --out "$w/runs/$l/$(basename "$f" .json).jsonl" --label "$l" --seeds 1,2,3 "$@" "$f"' _ "$WASM" $W $label {} "$@"
}

case "$1" in
  profile)
    # Native, one Worker's share (24 islands), single thread, with probes. One
    # output file per order: concurrent appends to one file interleave.
    mkdir -p $W/profile; rm -f $W/profile/*.jsonl
    all_inputs | xargs -P 4 -I{} sh -c 'PROFILE_INPUT="$1" PROFILE_OUTPUT="$2/profile/$(basename "$1" .json).jsonl" PROFILE_GENS=60 "$3" --ignored --exact profile_order --nocapture 2>&1 | grep forge_profile' _ {} $W "$PROFILER"
    ;;
  anytime)
    # Every order, 3 seeds, 30 s from the click, Standard-like (4 Workers x 24 islands, 3 s temper).
    run_set base "$(all_inputs)" --seconds 30
    ;;
  long)
    # The quick tier at 60 s.
    run_set long60 "$(for id in $QUICK; do echo $IN/$id.json; done)" --seconds 60
    ;;
  scaling)
    # Worker count, one run at a time: islands as useForge picks them.
    mkdir -p $W/runs/scaling
    for n in 1 2 4 8 16; do
      islands=$(( 96 / n > 24 ? 96 / n : 24 ))
      for id in $SCALE; do node bench/forge-audit/anytime-wasm.mjs --wasm "$WASM" --out $W/runs/scaling/w$n-$id.jsonl --label "w$n" --workers $n --islands $islands --seconds 20 --seeds 1,2 $IN/$id.json; done
    done
    ;;
  early-hammer)
    # Driver-only experiment: extra hammer passes at generations 1,2,4,8,16, against a control run alongside.
    run_set early-hammer "$(for id in $QUICK; do echo $IN/$id.json; done)" --seconds 30 --early-hammers 1,2,4,8,16
    run_set control "$(for id in $QUICK; do echo $IN/$id.json; done)" --seconds 30
    ;;
  prepare)
    npx tsx --tsconfig tsconfig.bench.json bench/forge-audit/time-prepare.ts --repeat 1 > $W/prepare-times.json
    ;;
  *) echo "unknown step $1"; exit 1 ;;
esac
