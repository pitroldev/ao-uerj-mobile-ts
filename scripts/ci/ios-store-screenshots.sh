#!/usr/bin/env bash
# Real UI captures from an installed Release app, with no student credentials: the public map, then
# the demo account taking its classes to the calendar.
set -euo pipefail
app="$1"
out="$2"
work="$3"
mkdir -p "$out" "$work"
udid=$(xcrun simctl list devices available --json | jq -r '
  [.devices | to_entries[] | select(.key | test("iOS")) | .value[]
    | select(.name | test("^iPhone (1[4-9]|[2-9][0-9]) Pro$"))] | last | .udid')
test -n "$udid" && test "$udid" != null
xcrun simctl boot "$udid" || true
xcrun simctl bootstatus "$udid" -b
xcrun simctl install "$udid" "$app"
xcrun simctl ui "$udid" appearance light
xcrun simctl status_bar "$udid" override --time '9:41' --dataNetwork wifi \
  --wifiMode active --wifiBars 3 --batteryState charged --batteryLevel 100
bundle exec ruby scripts/ci/ios-store-screenshots.rb "$work"
status=0
xcodebuild test -project "$work/StoreScreenshots.xcodeproj" -scheme StoreScreenshots \
  -configuration Release -sdk iphonesimulator -destination "platform=iOS Simulator,id=$udid" \
  -parallel-testing-enabled NO -derivedDataPath "$work/build" \
  -resultBundlePath "$out/screenshots.xcresult" CODE_SIGN_IDENTITY=- DEVELOPMENT_TEAM= || status=$?
# a failed test leaves its captures too
xcrun xcresulttool export attachments --path "$out/screenshots.xcresult" --output-path "$out/images"
# signed out for whoever uses this simulator next (ios-smoke.sh)
xcrun simctl shutdown "$udid"
xcrun simctl erase "$udid"
exit "$status"
