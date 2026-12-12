#!/usr/bin/env bash
set -euo pipefail
: "${ANDROID_SDK_ROOT:?Set Android SDK directory}"
: "${CLAN_ANDROID_SIGNING_SEED:?Release signing secret is required}"
SOURCE=$(realpath "$(dirname "$0")/..")
OUT=${1:-/tmp/clan-android/release}
TOOLS="$ANDROID_SDK_ROOT/android-15"
PLATFORM="$ANDROID_SDK_ROOT/android-35/android.jar"
mkdir -p "$OUT/res/drawable" "$OUT/generated" "$OUT/classes" "$OUT/dex"
cp -R "$SOURCE/android-app/res/." "$OUT/res/"
cp "$SOURCE/public/app-icons/clan-512.png" "$OUT/res/drawable/clan_icon.png"
magick "$SOURCE/public/app-icons/clan-512.png" -resize 340x340 -background "#020000" -gravity center -extent 512x512 "$OUT/res/drawable/clan_splash.png"
"$TOOLS/aapt2" compile --dir "$OUT/res" -o "$OUT/resources.zip"
"$TOOLS/aapt2" link -o "$OUT/base.apk" --manifest "$SOURCE/android-app/AndroidManifest.xml" -I "$PLATFORM" --java "$OUT/generated" "$OUT/resources.zip"
javac -source 8 -target 8 -classpath "$PLATFORM" -d "$OUT/classes" "$OUT/generated/az/clan/game/R.java" "$SOURCE/android-app/src/az/clan/game/MainActivity.java"
java -cp "$TOOLS/lib/d8.jar" com.android.tools.r8.D8 --lib "$PLATFORM" --min-api 23 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
python3 - "$OUT" <<'PY'
import sys, zipfile
from pathlib import Path
p = Path(sys.argv[1])
with zipfile.ZipFile(p/'base.apk', 'a') as z:
    z.write(p/'dex/classes.dex', 'classes.dex')
PY
"$TOOLS/zipalign" -f -p 4 "$OUT/base.apk" "$OUT/aligned.apk"
python3 "$SOURCE/android-app/signing.py" "$OUT/signing.p12"
trap 'rm -f "$OUT/signing.p12"' EXIT
java -jar "$TOOLS/lib/apksigner.jar" sign --ks "$OUT/signing.p12" --ks-type PKCS12 --ks-pass env:CLAN_ANDROID_SIGNING_SEED --key-pass env:CLAN_ANDROID_SIGNING_SEED --ks-key-alias clan --out "$OUT/clan.az.apk" "$OUT/aligned.apk"
java -jar "$TOOLS/lib/apksigner.jar" verify --verbose "$OUT/clan.az.apk"
"$TOOLS/aapt" dump badging "$OUT/clan.az.apk" | head -12