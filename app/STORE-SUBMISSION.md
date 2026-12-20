# Arbor — App Store & Google Play submission pack

**H26 release hold.** The embedded KeepToArbor target needs its own profile and the same dedicated App Group as App. Follow [the native sharing checks](MOBILE.md#ios-share-extension-h26), confirm both signed entitlements and document the Q8 shared-message privacy decision before distribution. The legacy host-only Fastlane lanes stop before provisioning or upload on this H26 branch. Use the local export below. An unsigned compile does not qualify a store build.

## 0. Candidate identity

Verify `com.arborparenting.app` against both consoles and the approved seller before registration. Check existing accounts, agreements, app records, build numbers and testing access before creating anything. Keep all credentials, profiles and private receipts outside this public repository.

## 1. iOS local signing rehearsal

Use a disposable checkout of the reviewed commit on a local Mac with Xcode 26. This path reuses installed assets. It never creates certificates, registers IDs or uploads a binary. It does not prove review readiness.

1. Follow the [identifier and group checks](scripts/ios-pilot/README.md). Install two current [App Store profiles](https://developer.apple.com/help/account/provisioning-profiles/create-an-app-store-provisioning-profile/), one for the host and one for `com.arborparenting.app.KeepToArbor`, under the same team and Apple Distribution identity. Both need only the dedicated shared group `group.com.arborparenting.app.keep` for group access. Enable Sign in with Apple and Associated Domains on the host. Confirm the Q8 decision and review the exact source and dependencies before using the signing machine.
2. From `app/`, build the approved production mobile client using the public client configuration in the iOS workflow. Require the correct backend, Firebase project and RevenueCat configuration. Run `npm ci`, `npm run build`, and `node scripts/native-checkout-scan.mjs`. With xcodeproj installed, a real matching Firebase plist supplied privately via `IOS_GOOGLE_SERVICE_INFO_PLIST_BASE64`, and both `IOS_SIGN_IN_WITH_APPLE` and `IOS_ASSOCIATED_DOMAINS` set to true, run `bash scripts/native-auth-ios.sh` then `npx cap sync ios`. Use no App Store Connect key. Confirm native sign-in configuration and the actual API destination independently.
3. Run `python3 -B scripts/ios-pilot/test_store_export.py -v` in a clean checkout **before** modifying the project. Export in the prepared disposable checkout with a fresh build number and existing private output directory.

```sh
python3 -B scripts/ios-pilot/store_export.py \
  --team "$APPLE_TEAM_ID" --build "$BUILD_NUMBER" \
  --host "$HOST_PROFILE" --share "$SHARE_PROFILE" --output "$PRIVATE_DIR/Arbor.ipa"
```

The helper changes the Release configuration in a temporary sibling copy. It checks installed identity, profile scope and validity, effective settings, matching versions, actual profiles, entitlements and leaf signatures before and after local export. Xcode may download dependencies. A successful export still requires independent review, authorized TestFlight upload and device acceptance in English and Hebrew.

## 2. Google Play — owner steps

1. Confirm the existing [Play Console](https://play.google.com/console) owner or obtain an invitation. If enrollment is necessary, confirm seller identity and account type before proceeding.
2. If the app is absent and registration is approved, **Create app** → name **Arbor**, default language English, app (not game), free/paid.
3. Reuse the authorized upload key. For an approved new app only, generate a key outside the repository and keep the keystore and passwords secure.
   ```
   keytool -genkey -v -keystore upload.keystore -alias arbor \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
4. Add repo **secrets**:
   - `ANDROID_KEYSTORE_BASE64` — `base64 upload.keystore`
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (=`arbor`), `ANDROID_KEY_PASSWORD`
5. Confirm the Android Firebase configuration, native auth, Play signing fingerprint and RevenueCat offering. Verify the release AAB signature and version after **Android build**. The artifact also contains a debug APK. The workflow never uploads to Play. Use the signed AAB for the authorized internal track, then check restore, cancellation, links, account switching and erasure on real devices.

### Local Android artifact checks

Use the JDK 21 tools and an independently trusted [bundletool](https://developer.android.com/tools/bundletool) JAR. Pass the approved **upload** certificate fingerprint, which may differ from the Play App Signing certificate used for installed app links. The shell should have no signing credentials. Run in `app/`.

```sh
python3 -B scripts/play/test_bundle.py -v
java scripts/play/VerifyBundle.java "$SIGNED_AAB" "$UPLOAD_CERT_SHA256" "$VERSION_CODE" "$VERSION_NAME" "$BUNDLETOOL_JAR"
```

The synthetic tests use a disposable JDK signing key and emulate the bundletool CLI. The real check reads every signed payload entry, invokes bundletool validation, checks the base manifest and returns the bundle digest. Record the digest with the approved source revision. Check version availability in Play, then verify an actual internal installation and the Play signing certificate on a device.

## 3. Listing draft for review

**App name:** Arbor Family

**Apple subtitle:** A plan for everyday parenting

**Play short description:** Plan your family’s week, capture observations and explore stories together.

**Description**

> Save a moment from your child’s day, choose a small step to try and return to it later. Move between Today and Week to see what you planned and what changed.
>
> Open Kids Studio together to read illustrated stories and try games. Return to the parent view to manage family settings.
>
> Arbor provides general parenting support. It does not diagnose conditions or replace professional care.

**Support:** https://arborparentingapp.com/support.html

**Privacy:** https://arborparentingapp.com/privacy.html

Verify the English and Hebrew drafts in both Fastlane metadata directories against the actual build, app name availability, console locale codes, support and privacy pages. The English Play icon and feature graphic measure 512 × 512 and 1024 × 500 pixels respectively. Check branding and visual suitability separately. Capture screenshots from the signed candidate with synthetic family data only, including the parent journey and Kids Studio. Verify current format requirements in each console.

## 4. Submission checks

- [ ] Assess the actual audience, including Kids Studio, with both stores’ questionnaires. Confirm age rating, parental gates and any child-directed requirements before submitting.
- [ ] Reconcile the privacy policy and store disclosures against the final SDK inventory, purchases, analytics, AI processing, images, audio, shared messages, retention and any professional sharing.
- [ ] Verify account deletion, child erasure and isolation between profiles on both platforms. Check the external deletion path and review instructions.
- [ ] Provide an authorized synthetic review account through the consoles. Verify sign-in, restore and sandbox purchases in both languages.
- [ ] Record exact candidate, version, signed build, internal track receipt and device results separately for each platform. Submit only the reviewed build and record store status independently of upload.
