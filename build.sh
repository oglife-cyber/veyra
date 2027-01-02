#!/usr/bin/env bash
# Builds and signs Veyra's APK with Debian/Ubuntu's Android tools (no Gradle, no Google downloads).
#   sudo apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk-headless zip
set -euo pipefail
cd "$(dirname "$0")"
TOOLS=/usr/lib/android-sdk/build-tools/debian
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
VERSION_CODE=${VERSION_CODE:-1}
VERSION_NAME=${VERSION_NAME:-1.0.0}
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT/classes" dist

"$TOOLS/aapt2" compile --dir app/res -o "$OUT/res.zip"
"$TOOLS/aapt2" link -I "$JAR" --manifest app/AndroidManifest.xml -A app/assets \
  --min-sdk-version 26 --target-sdk-version 34 \
  --java "$OUT/gen" --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -o "$OUT/base.apk" "$OUT/res.zip"
mkdir -p "$OUT/stubs"
javac -nowarn -encoding utf-8 -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/stubs" stubs/android/webkit/*.java
javac -nowarn -encoding utf-8 -source 8 -target 8 -bootclasspath "$JAR" -classpath "$OUT/stubs" -d "$OUT/classes" app/src/app/veyra/*.java "$OUT/gen/app/veyra/R.java"
"$TOOLS/dx" --dex --min-sdk-version=26 --output="$OUT/classes.dex" "$OUT/classes"
(cd "$OUT" && zip -q base.apk classes.dex)
"$TOOLS/zipalign" -f -p 4 "$OUT/base.apk" "$OUT/aligned.apk"

# Use your own key (KEYSTORE + KEYSTORE_PASS) so updates install over the old app.
if [ -z "${KEYSTORE:-}" ]; then
  KEYSTORE="$OUT/temp.jks"; KEYSTORE_PASS=temporary
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KEYSTORE_PASS" -keypass "$KEYSTORE_PASS" \
    -alias veyra -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Veyra" 2>/dev/null
  echo "warning: signed with a temporary key"
fi
"$TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-key-alias veyra --ks-pass "pass:$KEYSTORE_PASS" --out dist/veyra.apk "$OUT/aligned.apk"
"$TOOLS/apksigner" verify dist/veyra.apk
echo "built dist/veyra.apk ($VERSION_NAME)"
