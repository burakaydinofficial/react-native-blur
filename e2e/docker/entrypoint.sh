#!/usr/bin/env bash
# Boot the emulator, install the pre-built APK, then run a SUITE of Maestro
# flows. Each flow declares its EXPECTED outcome, so the suite is a regression
# guard in both directions:
#
#   navigation-stress = survive   The task's core scenario: hammer push/pop
#                                 transitions with a (correctly used, child-less)
#                                 BlurView mounted. The app SHOULD survive; a
#                                 crash here is the transition regression we hunt.
#   blurtype-crash    = crash     A REAL documented bug (margelo/react-native-blur
#                                 #644): <BlurView blurType="regular"> aborts the
#                                 process in Fabric's AndroidBlurViewBlurType prop
#                                 converter during navigation. This flow proves the
#                                 harness genuinely detects native crashes. If the
#                                 library starts validating blurType, this flow
#                                 will stop crashing and the suite will flag it.
#
# A flow "crashes" if a native crash signature appears in its logcat OR the app
# process dies during it. A Maestro failure WITHOUT either is a flow/locator
# error (reported distinctly, never silently treated as a crash).
#
# Exit 0 iff EVERY flow's actual outcome matches its expected outcome.
# Exit 1 if any expectation is violated (a guard crashed, or a known crash
#         stopped happening). Exit 2 = infra failure (emulator/install).
set -uo pipefail

ARTIFACTS="${ARTIFACTS_DIR:-/work/artifacts}"
APP_ID="${APP_ID:-com.rnblurfabrice2e}"
APK="${APK_PATH:-/work/app.apk}"
MAESTRO_DIR="${MAESTRO_DIR:-/work/.maestro}"

# Suite manifest: "<flow-basename>=<survive|crash>" entries, space separated.
# Override with FLOWS env, or run a single ad-hoc flow with FLOW_PATH (+EXPECT).
FLOWS="${FLOWS:-navigation-stress=survive blurtype-crash=crash}"
if [ -n "${FLOW_PATH:-}" ]; then
  FLOWS="$(basename "${FLOW_PATH%.yaml}")=${EXPECT:-survive}"
fi

# Native/fatal crash signatures. Kept specific so benign lines (e.g.
# RuntimeInit's ">>> START ... <<<") do NOT match.
CRASH_RE='YGNodeGetOwner|react_native_assert|Fatal signal [0-9]|signal 6 \(SIGABRT\)|signal 11 \(SIGSEGV\)|F/libc|F DEBUG[[:space:]]*:|FATAL EXCEPTION|Abort message|com\.facebook\.jni\..*[Ee]xception'

mkdir -p "$ARTIFACTS"
CUR_LOGCAT_PID=""
cleanup() {
  kill "${CUR_LOGCAT_PID:-}" >/dev/null 2>&1 || true
  adb emu kill >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "[e2e] starting adb server + headless emulator (KVM accelerated)..."
adb start-server >/dev/null 2>&1 || true
emulator -avd test \
  -no-window -no-audio -no-boot-anim -no-snapshot \
  -gpu swiftshader_indirect -accel on \
  -cores 4 -memory 3072 \
  -camera-back none -camera-front none \
  > "$ARTIFACTS/emulator.log" 2>&1 &

if ! /work/wait-for-boot.sh; then
  echo "[e2e] FATAL: emulator did not boot. Tail of emulator.log:"
  tail -n 60 "$ARTIFACTS/emulator.log" || true
  exit 2
fi

# Suppress system crash/ANR dialogs so a busy emulator's "<app> isn't responding"
# popup can't cover our UI and break a flow. Crash detection reads logcat + the
# app pid (not on-screen dialogs), so hiding them is safe. Then let the freshly
# booted, CPU-starved system settle before driving the app.
echo "[e2e] suppressing error dialogs + letting the system settle..."
adb shell settings put global hide_error_dialogs 1 >/dev/null 2>&1 || true
adb shell settings put secure immersive_mode_confirmations confirmed >/dev/null 2>&1 || true
adb shell wm dismiss-keyguard >/dev/null 2>&1 || true
sleep 15

echo "[e2e] installing $APK ..."
if ! adb install -r -g "$APK"; then
  echo "[e2e] FATAL: failed to install APK"
  exit 2
fi

# run_flow <name> <expected:survive|crash>  -> echoes a summary line; sets RC
declare -a SUMMARY=()
SUITE_RC=0

run_flow() {
  local name="$1" expected="$2"
  local flow="$MAESTRO_DIR/${name}.yaml"
  local log="$ARTIFACTS/${name}.logcat.txt"
  local report="$ARTIFACTS/report-${name}.xml"

  echo
  echo "------------------------------------------------------------"
  echo "[e2e] FLOW: $name   (expected: $expected)"
  echo "------------------------------------------------------------"
  if [ ! -f "$flow" ]; then
    echo "[e2e] missing flow file: $flow"
    SUMMARY+=("$name | expected=$expected | actual=MISSING | FAIL")
    SUITE_RC=1
    return
  fi

  adb logcat -c >/dev/null 2>&1 || true
  adb logcat -v time > "$log" 2>&1 &
  CUR_LOGCAT_PID=$!

  maestro test "$flow" --format junit --output "$report"
  local maestro_rc=$?

  sleep 3  # let any crash flush into logcat
  kill "$CUR_LOGCAT_PID" >/dev/null 2>&1 || true
  CUR_LOGCAT_PID=""

  local crash_hits pid_alive actual
  crash_hits="$(grep -nE "$CRASH_RE" "$log" 2>/dev/null || true)"
  pid_alive="$(adb shell pidof "$APP_ID" 2>/dev/null | tr -d '\r')"
  cp -r "${HOME}/.maestro/tests" "$ARTIFACTS/maestro-tests" >/dev/null 2>&1 || true

  if [ -n "$crash_hits" ] || [ -z "$pid_alive" ]; then
    actual="crash"
  elif [ "$maestro_rc" -ne 0 ]; then
    actual="flow-error"
  else
    actual="survive"
  fi

  echo "[e2e] maestro exit: $maestro_rc | app pid after: ${pid_alive:-<dead>} | actual: $actual"
  if [ -n "$crash_hits" ]; then
    echo "[e2e] crash markers:"
    echo "$crash_hits" | head -n 8
  fi

  local verdict
  if [ "$actual" = "$expected" ]; then
    verdict="OK"
  else
    verdict="FAIL"
    SUITE_RC=1
  fi
  echo "[e2e] => $verdict (expected $expected, got $actual)"
  SUMMARY+=("$name | expected=$expected | actual=$actual | $verdict")
}

for entry in $FLOWS; do
  run_flow "${entry%%=*}" "${entry##*=}"
done

echo
echo "============================================================"
echo "[e2e] SUITE SUMMARY"
for line in "${SUMMARY[@]}"; do echo "[e2e]   $line"; done
echo "[e2e]   artifacts: $ARTIFACTS/ (per-flow *.logcat.txt, report-*.xml, maestro-tests/)"
if [ "$SUITE_RC" -eq 0 ]; then
  echo "[e2e] RESULT: PASS — every flow matched its expected outcome."
else
  echo "[e2e] RESULT: FAIL — at least one flow deviated from its expectation (see above)."
fi
echo "============================================================"
exit "$SUITE_RC"
