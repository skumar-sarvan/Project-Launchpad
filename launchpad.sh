#!/bin/sh
# Run Launchpad. Sets itself up the first time. Use: ./launchpad.sh [--port 4800] [--no-open]
cd "$(dirname "$0")" || exit 1
exec node bin/run.mjs "$@"
