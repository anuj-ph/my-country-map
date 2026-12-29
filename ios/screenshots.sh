#!/bin/bash
# Opens each screen in the simulator with made-up trips and takes a picture. Usage: screenshots.sh <simulator id> <app>
set -e
cd "$(dirname "$0")"; ID=$1 APP=$2 BUNDLE=anujph.countrymap
rm -rf shots; mkdir shots
xcrun simctl bootstatus "$ID" -b > /dev/null
xcrun simctl status_bar "$ID" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4
xcrun simctl install "$ID" "$APP"
shot() { # name, look, arguments
  xcrun simctl ui "$ID" appearance "$2"; local name=$1; shift 2
  xcrun simctl terminate "$ID" $BUNDLE 2> /dev/null || true
  xcrun simctl launch "$ID" $BUNDLE -demo demo "$@" > /dev/null || { echo "$name did not open"; return; }
  sleep "${WAIT:-5}"
  xcrun simctl io "$ID" screenshot "shots/$name.png" > /dev/null 2>&1
  xcrun simctl spawn "$ID" launchctl list | grep -q $BUNDLE || echo "::warning::$name closed by itself"
}
# The photo test has already allowed access to photos
WAIT=10 shot 01-globe light
shot 02-flat light -globe NO
shot 03-countries light -tab places
shot 04-cities light -tab places -kind Cities
shot 05-collections light -tab places -kind Collections
shot 06-country light -screen country -id JP
shot 07-unesco light -screen set -id unesco
shot 08-antarctica light -screen set -id south
shot 09-place light -screen site -id u252
shot 10-passport light -tab passport
shot 11-badges light -tab badges
shot 12-trips light -tab trips
shot 13-share light -screen share
shot 14-photos light -screen photos
shot 15-widget light -screen widget
shot 16-welcome light -screen welcome
shot 17-settings light -screen settings
shot 18-new-badge light -badge "Both halves"
shot 19-stamps light -screen stamps
shot 20-globe-dark dark
shot 21-badges-dark dark -tab badges
shot 24-home-country light -screen country -id AU
shot 25-country-dark dark -screen country -id IN
shot 22-trips-dark dark -tab trips
shot 26-trip light -screen trip
shot 27-totals light -screen totals
shot 28-guide light -screen guide
shot 29-facts light -screen food -id IN
shot 30-facts-dark dark -screen food -id JP
WAIT=12 shot 31-find light -screen find -words "papaya beach el nido"
shot 23-passport-dark dark -tab passport
for f in shots/*.png; do sips -Z 1400 -s format jpeg -s formatOptions 80 "$f" --out "${f%.png}.jpg" > /dev/null; rm "$f"; done
