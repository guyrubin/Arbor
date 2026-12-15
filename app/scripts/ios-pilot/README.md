# H26 private iPhone pilot

This lane builds a Debug product locally from the approved commit. It cannot register an identifier, create or rotate signing assets, install the app, upload a build or change the release project. It does not call the API, Firebase or a model. Package managers and SwiftPM can download dependencies.

## Apple scope

Use an existing authorized Apple Developer session. Confirm the organization and team owning `com.arborparenting.app` in [Identifiers](https://developer.apple.com/account/resources/identifiers/list). Match both the App ID and team with the organization's project record. Stop on a collision, a different team, a missing permission or a request to accept terms or purchase anything.

| Target | Explicit bundle ID | Dedicated App Group |
| --- | --- | --- |
| App | `com.arborparenting.app` | `group.com.arborparenting.app.keep` |
| KeepToArbor | `com.arborparenting.app.KeepToArbor` | `group.com.arborparenting.app.keep` |

Confirm the group has only those two members in the portal. The local artifact verifier can check only these two targets. Reuse existing matching development records. If absent and authorized, register only the missing extension identifier and dedicated group under the confirmed host team and assign both explicit IDs. Preserve unrelated capabilities. Stop for review if this would invalidate an existing distribution profile. Use the same existing Apple Development identity and approved registered test iPhone for both development profiles. Do not revoke, replace or regenerate an existing distribution asset. Keep all account material private.

## Prepare the isolated target

Use an approved test backend with mock providers, synthetic accounts, a separate Firebase project and production traffic blocked. Verify the API service and Firebase project against independent environment records. The local flag `MODEL_PROVIDER=mock` cannot enforce a remote API's provider choice. A matching configuration file cannot prove DNS, firewall rules or remote service behavior. Without independent evidence, stop before a signed build or device launch.

This minimal lane uses Arbor's existing email sign-in through the Firebase web SDK. It rejects native Firebase plists, native identity providers, extra client switches and billing keys. It leaves Apple sign-in and production associated domains detached as in the starting project. Use a clean test phone with no installed copy or retained production session under these bundle IDs. Do not overwrite a production installation.

Keep these four files in a private folder outside the checkout. Never paste their contents into tickets or chat.

- `App.mobileprovision` and `KeepToArbor.mobileprovision` must match the installed development profiles. The tool checks both before building and requires the embedded copies to match exactly.
- `client.json` is the approved client's seven string settings. Include `VITE_API_BASE` and `VITE_FIREBASE_` with each suffix `PROJECT_ID`, `AUTH_DOMAIN`, `STORAGE_BUCKET`, `APP_ID`, `MESSAGING_SENDER_ID` and `API_KEY`. Use a bare HTTPS origin and the project's standard Firebase auth domain and storage bucket.
- `approval.json` is an independent private record of the approved values below. Obtain it from the test environment owner. Never infer an approval from a candidate binary.

| Field | Value |
| --- | --- |
| `sourceCommit` | Full reviewed Git SHA for this checkout |
| `teamID` | Confirmed Apple team |
| `deviceSHA256` | Lowercase SHA-256 of the exact registered device identifier without a newline |
| `apiOrigin`, `firebaseProject`, `firebaseWebApp` | Approved HTTPS origin, Firebase project ID and web app ID |
| `clientSHA256` | Lowercase SHA-256 of the approved client file bytes |
| `environment`, `provider` | `isolated-development`, `mock` |
| `productionBlocked`, `syntheticOnly` | Both true, verified outside the app |

## Run from app/

Use macOS, Xcode 26, Python 3.10+ and Node 22. The development command requires a clean checkout, a new output directory outside the repository and two matching profiles already installed for Xcode. The key must already be in the authorized local keychain. Set the directory variables locally.

```sh
python3 -B scripts/ios-pilot/test_pilot.py -v
python3 -B scripts/ios-pilot/pilot.py build "$PRIVATE_INPUTS" "$NEW_PRIVATE_OUTPUT"
```

The tool builds a fresh Git archive, checks resolved Vite settings, checks the synced webview, attaches only the group files in the disposable Debug project, requires manual per-target settings and checks both signatures, leaf certificates, embedded profiles and effective entitlements. It repeats verification on the copied product. A failed run can leave an incomplete output. Use only a successful result with `verified.txt` matching the approved SHA. Protect the product because it includes device provisioning information.

The [unsigned PR check](../../../.github/workflows/ios-share-check.yml) uses the offline web bundle and no signing credentials. It exercises the Swift storage tests, simulator build, Debug entitlement paths and iPhoneOS compilation. The simulator and unsigned phone product cannot prove App Group access.

## Physical receipt

Have the operator install the verified development app only on the approved clean device in the restricted network. Verify observed API and Firebase destinations before using synthetic parent accounts. Stop on any remote production or paid provider route. Follow the [English and Hebrew device cases](../../MOBILE.md#ios-share-extension-h26), including switching A → B while B remains on onboarding, then returning to A. Keep the private receipt to SHA, device model, OS, language, result and failure category. Never include account identifiers, device IDs, screenshots or message content. Physical evidence and the privacy decision remain separate release gates.
