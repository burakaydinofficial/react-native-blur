#!/usr/bin/env bash
# Wait for the headless emulator to be fully booted, then dismiss the keyguard.
set -uo pipefail

TIMEOUT="${BOOT_TIMEOUT:-420}"

echo "[boot] waiting for an adb device to appear..."
adb wait-for-device

echo "[boot] device connected; polling sys.boot_completed (timeout ${TIMEOUT}s)..."
start=$SECONDS
while true; do
  booted="$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')"
  bootanim="$(adb shell getprop init.svc.bootanim 2>/dev/null | tr -d '\r')"
  if [ "$booted" = "1" ] && [ "$bootanim" = "stopped" ]; then
    break
  fi
  if [ $((SECONDS - start)) -ge "$TIMEOUT" ]; then
    echo "[boot] ERROR: emulator did not finish booting within ${TIMEOUT}s"
    exit 1
  fi
  sleep 2
done

# Settle the system server, unlock the screen, keep the display awake.
adb shell input keyevent 82 >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
adb shell svc power stayon true >/dev/null 2>&1 || true

echo "[boot] boot completed in $((SECONDS - start))s"
