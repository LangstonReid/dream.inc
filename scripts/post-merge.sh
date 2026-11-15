#!/bin/bash
set -euo pipefail
pnpm install --frozen-lockfile
# Live Dream uses Supabase migrations, not the unused Drizzle scaffold.
# Never mutate the shared hosted database as a side effect of merging a task.
pnpm --filter @workspace/dream-backend run build
