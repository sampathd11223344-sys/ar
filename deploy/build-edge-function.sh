#!/bin/sh
# Build the Supabase Edge Function "generate" bundle from its three parts.
# The same pipeline code is shared with the local dev server (server.js).
# Deploy result: deploy/edge-generate-bundle.js (paste into create_edge_function
# or use `supabase functions deploy generate` with this file).
set -e
cd "$(dirname "$0")/.."
cat deploy/edge-generate-head.js \
    apps/web/server-lib/pipeline.js \
    deploy/edge-generate-tail.js \
    > deploy/edge-generate-bundle.js
echo "built deploy/edge-generate-bundle.js ($(wc -c < deploy/edge-generate-bundle.js) bytes)"
