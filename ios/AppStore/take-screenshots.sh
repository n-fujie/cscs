#!/bin/bash
# App Store screenshots from the running app (Debug build; the `-shot` route exists only in Debug).
# Each shot: fresh in-memory data, the real screen, the real engine on the module's own example input.
#   ios/AppStore/take-screenshots.sh                 all devices, both languages
#   ios/AppStore/take-screenshots.sh iphone-6.9 en   one set
set -euo pipefail
IOS="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$IOS/AppStore/screenshots"
DD="${CSCS_DERIVED_DATA:-${TMPDIR:-/tmp}/cscs-shots-dd}"
BUNDLE=com.platodesignlab.cscs

declare -a SETS=("iphone-6.9|iPhone 17 Pro Max" "iphone-6.3|iPhone 17 Pro" "ipad-13|iPad Pro 13-inch (M5)")
SHOTS=("01-research|research|4" "02-panel2-result|panel2|14" "03-rsrs-scheduler|rsrs|10" "04-msoi-atlas|atlas|6" "05-wdt-study-one|wdt|10" "06-governance-gates|gates|6" "07-record-verified|record|14" "08-settings|settings|4")
ONLY_SET="${1:-}"; ONLY_LANG="${2:-}"

xcodebuild build -project "$IOS/CSCS.xcodeproj" -scheme CSCS -configuration Debug \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath "$DD" CODE_SIGNING_ALLOWED=NO -quiet
APP="$DD/Build/Products/Debug-iphonesimulator/CSCS.app"

for set in "${SETS[@]}"; do
  key="${set%%|*}"; dev="${set#*|}"
  [ -n "$ONLY_SET" ] && [ "$ONLY_SET" != "$key" ] && continue
  udid=$(xcrun simctl list devices available | grep -F "$dev (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
  [ -z "$udid" ] && { echo "no simulator named $dev"; exit 1; }
  xcrun simctl boot "$udid" 2>/dev/null || true
  xcrun simctl bootstatus "$udid" -b >/dev/null
  xcrun simctl ui "$udid" appearance light
  xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularMode active --cellularBars 4 --wifiBars 3 --dataNetwork wifi
  xcrun simctl install "$udid" "$APP"
  for lang in en ja; do
    [ -n "$ONLY_LANG" ] && [ "$ONLY_LANG" != "$lang" ] && continue
    locale=$([ "$lang" = ja ] && echo ja_JP || echo en_GB)
    mkdir -p "$OUT/$key/$lang"; rm -f "$OUT/$key/$lang"/*.png
    for s in "${SHOTS[@]}"; do
      IFS='|' read -r file shot wait <<<"$s"
      xcrun simctl terminate "$udid" "$BUNDLE" 2>/dev/null || true
      xcrun simctl launch "$udid" "$BUNDLE" -resetData -uiTestingInMemory -shot "$shot" -AppleLanguages "($lang)" -AppleLocale "$locale" >/dev/null
      sleep "$wait"
      xcrun simctl io "$udid" screenshot --type=png "$OUT/$key/$lang/$file.png" >/dev/null 2>&1
      echo "$key/$lang/$file.png"
    done
  done
  xcrun simctl terminate "$udid" "$BUNDLE" 2>/dev/null || true
  xcrun simctl status_bar "$udid" clear
  xcrun simctl shutdown "$udid"
done
