#!/bin/sh
set -eu
pnpm db:push
pnpm db:seed
exec pnpm start
