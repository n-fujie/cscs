#!/bin/sh
# Archive, sign and upload CSCS to App Store Connect. It NEVER submits for App Review.
# Unsigned archive, signed at export (Apple Distribution, App Store profile made with the API key).
# Requires env ASC_KEY_ID and ASC_ISSUER_ID (not stored in this repo); key file ~/.appstoreconnect/private_keys/AuthKey_<ID>.p8
# Usage: sh ios/AppStore/testflight.sh <build-number>   (never reuse a build number); UPLOAD=0 validates only.
set -e
cd "$(dirname "$0")/.."
BUILD="${1:?give the build number}"
KEY_ID="${ASC_KEY_ID:?set ASC_KEY_ID}"
ISSUER="${ASC_ISSUER_ID:?set ASC_ISSUER_ID}"
KEY="$HOME/.appstoreconnect/private_keys/AuthKey_$KEY_ID.p8"
WORK="${TMPDIR:-/tmp}/cscs-release"
ARCHIVE="$WORK/CSCS-$BUILD.xcarchive"
EXPORT="$WORK/export-$BUILD"
mkdir -p "$WORK"
xcodegen generate
xcodebuild -project CSCS.xcodeproj -scheme CSCS -configuration Release -destination 'generic/platform=iOS' \
    -archivePath "$ARCHIVE" -derivedDataPath "$WORK/dd" CURRENT_PROJECT_VERSION="$BUILD" \
    CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" -quiet archive
sed 's#<string>upload</string>#<string>export</string>#' AppStore/ExportOptions.plist > "$WORK/ExportOptions-local.plist"
xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportOptionsPlist "$WORK/ExportOptions-local.plist" -exportPath "$EXPORT" \
    -allowProvisioningUpdates -authenticationKeyPath "$KEY" -authenticationKeyID "$KEY_ID" -authenticationKeyIssuerID "$ISSUER"
IPA=$(ls "$EXPORT"/*.ipa | head -1)
xcrun altool --validate-app -f "$IPA" -t ios --apiKey "$KEY_ID" --apiIssuer "$ISSUER"
if [ "${UPLOAD:-1}" = "1" ]; then
  xcrun altool --upload-app -f "$IPA" -t ios --apiKey "$KEY_ID" --apiIssuer "$ISSUER"
  echo "uploaded build $BUILD (not submitted for review)"
fi
