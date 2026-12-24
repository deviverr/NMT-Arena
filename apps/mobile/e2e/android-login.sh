#!/usr/bin/env bash
# Android sign-in for the e2e flows. Maestro's inputText times out on the Android 16 emulator,
# so text goes in through `adb shell input` and taps use bounds from a UI dump.
# Usage: EMAIL=... PASSWORD=... ./android-login.sh   (app must show the "Вхід" screen)
set -euo pipefail
ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"

center() { # $1 = regex matched against text / content-desc
  "$ADB" exec-out uiautomator dump /dev/tty 2>/dev/null \
    | grep -oE "(text|content-desc)=\"$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" | head -1 \
    | sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/' \
    | awk '{printf "%d %d", ($1+$3)/2, ($2+$4)/2}'
}
tap() { local xy; xy=$(center "$1"); [ -n "$xy" ] || { echo "not found: $1" >&2; exit 1; }; "$ADB" shell input tap $xy; sleep 1; }

tap "Пошта"
"$ADB" shell input text "${EMAIL:?}"
tap "Пароль \(мін\. 8\)"
"$ADB" shell input text "${PASSWORD:?}"
"$ADB" shell input keyevent KEYCODE_BACK
sleep 1
tap "Увійти"
echo "submitted"
