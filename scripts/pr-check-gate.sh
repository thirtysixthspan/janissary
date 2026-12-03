#!/bin/bash
# Run the check gate for the merge step.
#
# Hard checks fail the gate: type errors, lint errors, and failing tests.
# That's the whole gate — no advisory quality checks (complexity,
# duplication, dead code) run here; those are for the human end-of-work gate
# (`npm run check:full`), not this automated merge step.
#
# Usage: pr-check-gate.sh [--quiet]
# --quiet runs each check through scripts/quiet-npm.mjs and reports one status
# line per check instead of the check's own console output.

set -o pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Hard gates — any failure fails the gate.
HARD=(typecheck lint test)

QUIET=0
for arg in "$@"; do
  if [[ "$arg" == "--quiet" ]]; then
    QUIET=1
  fi
done

status=0

if [[ $QUIET -eq 1 ]]; then
  checks=''
  for step in "${HARD[@]}"; do
    checks+="${checks:+, }$step"
  done
  echo "pr-check-gate: running $checks"
  start=$(node -p 'Date.now()')
  for step in "${HARD[@]}"; do
    if ! node "$SCRIPT_DIR/quiet-npm.mjs" "$step"; then
      status=1
    fi
  done
  echo "total: $(( $(node -p 'Date.now()') - start ))ms"
else
  for step in "${HARD[@]}"; do
    echo "==> npm run $step"
    if ! npm run "$step"; then
      echo "GATE FAILED: npm run $step" >&2
      status=1
    fi
  done

  if [[ $status -ne 0 ]]; then
    echo "Check gate: FAILED (hard errors above)" >&2
  else
    echo "Check gate: passed"
  fi
fi

exit $status
