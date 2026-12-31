#!/usr/bin/env bash
# A checkout of the base commit with this change's bench in it, so the base
# side of an A/B builds its orders with its own TypeScript:
#
#   bash bench/forge/base-tree.sh <commit> <new folder>
#
# Both sides keep this change's orders, seeds and game data (bench/forge), and
# its installed packages. Run anything there with
# node_modules/.bin/tsx --tsconfig tsconfig.bench.json.
set -euo pipefail
commit=$1
tree=$2
git worktree add --quiet --detach "$tree" "$commit"
rm -rf "$tree/bench/forge" "$tree/node_modules"
mkdir -p "$tree/bench/forge"
git archive HEAD bench/forge tsconfig.bench.json | tar -x -C "$tree"
ln -s "$PWD/node_modules" "$tree/node_modules"
