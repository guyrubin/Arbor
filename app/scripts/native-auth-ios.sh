#!/usr/bin/env bash
# B-GA-19 — prepare the iOS project for native Google/Apple sign-in before `cap sync ios`.
# Run from app/. Inputs (all optional; with none set this is a no-op and the build keeps
# the web sign-in path, see capacitor.config.ts):
#   IOS_GOOGLE_SERVICE_INFO_PLIST_BASE64  the Firebase iOS app's GoogleService-Info.plist, base64
#   IOS_SIGN_IN_WITH_APPLE=true           keep Sign in with Apple in App.entitlements and attach it
#   IOS_ASSOCIATED_DOMAINS=true           keep applinks:arborparentingapp.com (B-RESID-02) and attach it
#                                         (each needs the capability on the App ID)
set -euo pipefail
PLIST_OUT=ios/App/App/GoogleService-Info.plist
INFO=ios/App/App/Info.plist
PBX=ios/App/App.xcodeproj/project.pbxproj

if [ -n "${IOS_GOOGLE_SERVICE_INFO_PLIST_BASE64:-}" ]; then
  echo "$IOS_GOOGLE_SERVICE_INFO_PLIST_BASE64" | base64 -d > "$PLIST_OUT"
  plutil -lint "$PLIST_OUT"
  BUNDLE=$(/usr/libexec/PlistBuddy -c "Print :BUNDLE_ID" "$PLIST_OUT")
  if [ "$BUNDLE" != "${IOS_BUNDLE_ID:-com.arborparenting.app}" ]; then
    echo "::error::GoogleService-Info.plist is for $BUNDLE, not ${IOS_BUNDLE_ID:-com.arborparenting.app}"; exit 1
  fi
  # Google Sign-In returns to the app through its reversed client id URL scheme.
  REVERSED=$(/usr/libexec/PlistBuddy -c "Print :REVERSED_CLIENT_ID" "$PLIST_OUT")
  # H26: Info.plist already declares Arbor's own `arbor` scheme; Google's goes in beside it.
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes array" "$INFO" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0 dict" "$INFO"
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" "$INFO"
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string $REVERSED" "$INFO"
  # Add the plist to the App target's resources so it ships in the bundle.
  ruby scripts/native-auth-ios-xcode.rb
  echo "native auth: GoogleService-Info.plist installed for $BUNDLE"
elif [ -z "${ASC_KEY_ID:-}" ]; then
  # Unsigned preflight only: a SYNTHETIC config so the archive compiles and links the plugin.
  # This archive is a compile check; it is never signed or uploaded and cannot sign in natively.
  cat > "$PLIST_OUT" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>API_KEY</key><string>compile-probe</string>
<key>BUNDLE_ID</key><string>${IOS_BUNDLE_ID:-com.arborparenting.app}</string>
<key>CLIENT_ID</key><string>000000000000-compileprobe.apps.googleusercontent.com</string>
<key>REVERSED_CLIENT_ID</key><string>com.googleusercontent.apps.000000000000-compileprobe</string>
<key>GCM_SENDER_ID</key><string>000000000000</string>
<key>GOOGLE_APP_ID</key><string>1:000000000000:ios:0000000000000000</string>
<key>PROJECT_ID</key><string>compile-probe</string>
</dict></plist>
PLIST
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes array" "$INFO" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0 dict" "$INFO"
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" "$INFO"
  /usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string com.googleusercontent.apps.000000000000-compileprobe" "$INFO"
  ruby scripts/native-auth-ios-xcode.rb
  echo "::warning::Compile probe: unsigned archive built with a SYNTHETIC Firebase config (no native sign-in). Set IOS_GOOGLE_SERVICE_INFO_PLIST_BASE64 for real builds (B-GA-19)."
else
  echo "::warning::IOS_GOOGLE_SERVICE_INFO_PLIST_BASE64 not set: this signed binary has no native Google/Apple sign-in (B-GA-19)."
fi

# App.entitlements holds every capability the app can use; each key stays only when its
# capability is switched on for this build (the App ID must have it, or signing fails).
ENT=ios/App/App/App.entitlements
ATTACH=""
if [ "${IOS_SIGN_IN_WITH_APPLE:-}" = "true" ]; then
  ATTACH=1
  echo "native auth: Sign in with Apple entitlement attached"
else
  /usr/libexec/PlistBuddy -c "Delete :com.apple.developer.applesignin" "$ENT" 2>/dev/null || true
fi
# B-RESID-02 (H26): universal links on the product domain (Associated Domains capability).
if [ "${IOS_ASSOCIATED_DOMAINS:-}" = "true" ]; then
  ATTACH=1
  echo "app links: associated domains entitlement attached"
else
  /usr/libexec/PlistBuddy -c "Delete :com.apple.developer.associated-domains" "$ENT" 2>/dev/null || true
fi
if [ -n "$ATTACH" ]; then
  # Both App target configurations (Debug, Release) gain the entitlements file.
  sed -i '' 's#INFOPLIST_FILE = App/Info.plist;#CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\
				INFOPLIST_FILE = App/Info.plist;#' "$PBX"
fi
