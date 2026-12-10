#!/bin/bash
# Development build on a connected iPhone or iPad (free Personal Team is enough; no paid enrolment).
#   ios/device-check.sh            build, install and launch the Debug app on the first connected device
#   ios/device-check.sh perf       also run DevicePerformanceTests there and save the PERF lines
# Needs ios/Config/Local.xcconfig with DEVELOPMENT_TEAM (copy Config/Local.xcconfig.example), the device unlocked,
# trusted, and in Developer Mode. Nothing is uploaded anywhere: this signs for development and installs by cable.
set -euo pipefail
IOS="$(cd "$(dirname "$0")" && pwd)"
DD="${CSCS_DERIVED_DATA:-${TMPDIR:-/tmp}/cscs-device-dd}"

[ -f "$IOS/Config/Local.xcconfig" ] || { echo "Missing ios/Config/Local.xcconfig (copy Config/Local.xcconfig.example and set DEVELOPMENT_TEAM)."; exit 1; }

# First connected physical device (devicectl JSON: hardwareProperties.reality == physical).
JSON="$(mktemp)"; trap 'rm -f "$JSON"' EXIT
xcrun devicectl list devices --json-output "$JSON" >/dev/null 2>&1 || true
read -r UDID NAME < <(python3 -I - "$JSON" <<'PY'
import json, sys
try: devs = json.load(open(sys.argv[1]))["result"]["devices"]
except Exception: devs = []
for d in devs:
    hp = d.get("hardwareProperties", {}); cp = d.get("connectionProperties", {})
    if hp.get("reality") == "physical" and hp.get("platform") == "iOS" and cp.get("pairingState") == "paired":
        print(hp.get("udid", ""), d.get("deviceProperties", {}).get("name", "device").replace(" ", "_")); break
PY
) || true
[ -n "${UDID:-}" ] || { echo "No paired iPhone or iPad connected (xcrun devicectl list devices). Connect it by cable, unlock it and trust this Mac."; exit 1; }
echo "Device: $NAME ($UDID)"

cd "$IOS" && xcodegen generate >/dev/null
xcodebuild build -project CSCS.xcodeproj -scheme CSCS -configuration Debug \
  -destination "id=$UDID" -derivedDataPath "$DD" -allowProvisioningUpdates -quiet
APP="$DD/Build/Products/Debug-iphoneos/CSCS.app"
BUNDLE=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$APP/Info.plist")
xcrun devicectl device install app --device "$UDID" "$APP"
xcrun devicectl device process launch --device "$UDID" "$BUNDLE" || echo "Installed. If launch failed: on the device, Settings › General › VPN & Device Management › trust the developer."

if [ "${1:-}" = "perf" ]; then
  OUT="$IOS/device-perf-$(date +%Y%m%d-%H%M).txt"
  xcodebuild test -project CSCS.xcodeproj -scheme CSCS -destination "id=$UDID" -derivedDataPath "$DD" \
    -allowProvisioningUpdates -only-testing:CSCSTests/DevicePerformanceTests -only-testing:CSCSTests/EngineRobustnessTests 2>&1 \
    | tee /dev/stderr | grep -E '^PERF |Executed|error:' > "$OUT" || true
  echo "PERF lines saved to $OUT (copy them into access/docs/TEST_RESULTS.md; the file itself is not committed)."
fi
