#!/bin/bash
# Starts the two parts of the AVADO Tailscale app (README, "How it works"):
#  - containerboot, Tailscale's own start program for containers, set up as in DAppNode's package:
#    tailscaled in kernel mode with TS_ROUTES, TS_EXTRA_ARGS, TS_AUTH_ONCE and its state in the
#    volume. It does not get the auth key: the page logs in with TS_AUTHKEY itself (in a file, never
#    on a command line), so the sign-in link keeps working when a key is rejected.
#  - the page (node), without any Linux capability except binding port 80, and no way to get one.
# containerboot stops (after stopping tailscaled) when a login fails or nobody logs in within
# TS_BOOT_TIMEOUT; it is started again here, so the page and its message stay. If the page or the log
# filter stops, everything stops and Docker starts the app again.
set -u

# The sign-in link adds this AVADO to the account of whoever opens it, and owners post their logs when
# they ask for help. The page shows the link; the log does not. One filter for everything below.
log=/tmp/log.fifo
rm -f "$log" && mkfifo "$log"
sed -u -E 's#(https?://[^ "]+/a/)[A-Za-z0-9]+#\1(hidden, see the page)#g; s/tskey-[A-Za-z0-9-]+/tskey-(hidden)/g' < "$log" &
filter=$!
exec > "$log" 2>&1

mkdir -p "${TS_STATE_DIR:-/data/tailscale}" "$(dirname "${TS_SOCKET:-/var/run/tailscale/tailscaled.sock}")"

# 0.2.6 offered 172.33.0.0/16 and an update keeps that setting. Offer the narrower route as well (see
# AVADO_ROUTE in config.ts); the old one stays, because the owner has approved it already.
if [ "${TS_ROUTES:-}" = "172.33.0.0/16" ]; then export TS_ROUTES="172.33.0.0/23,172.33.0.0/16"; fi

# TS_EXTRA_ARGS for containerboot's "tailscale up", with the exit node switch of the page. Tailscale
# refuses an argument that is there twice, and without --reset also a login whose settings differ from
# the saved ones: either would keep the sign-in link away for good.
extra_args() {
  local choice arg args="--reset" IFS=$' \t\n'
  choice=$(cat "${STATE_DIR:-/data}/exit-node" 2>/dev/null)
  case "$choice" in true | false) ;; *) choice="" ;; esac
  for arg in ${TS_EXTRA_ARGS:-}; do
    case "$arg" in
      --reset) ;;
      --advertise-exit-node | --advertise-exit-node=*) [ -n "$choice" ] || args="$args $arg" ;;
      *) args="$args $arg" ;;
    esac
  done
  echo "$args${choice:+ --advertise-exit-node=$choice}"
}

boot_loop() {
  local cb=""
  trap '[ -n "$cb" ] && kill -TERM "$cb" 2>/dev/null && wait "$cb"; exit 0' TERM INT
  while true; do
    env -u TS_AUTHKEY -u TS_AUTH_KEY TS_EXTRA_ARGS="$(extra_args)" containerboot &
    cb=$!
    wait "$cb"
    echo "containerboot stopped (exit $?); starting it again in 5 seconds" >&2
    cb=""
    sleep 5 &
    wait $!
  done
}

boot_loop &
boot=$!
setpriv --no-new-privs --inh-caps=-all --bounding-set=-all,+net_bind_service node /usr/src/service/dist/server.js &
page=$!

# Wait for these two only: the filter ends by itself, after the last one who writes to it.
stop() {
  kill -TERM "$page" "$boot" 2>/dev/null
  wait "$page" "$boot"
  exit 0
}
trap stop TERM INT

wait -n "$boot" "$page" "$filter"
code=$?
kill -TERM "$page" "$boot" 2>/dev/null
wait "$page" "$boot"
exit "$code"
