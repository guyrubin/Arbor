"""Synthetic fixtures. No network, real identity, provisioning profile or private key."""

from copy import deepcopy
import datetime as dt
import hashlib
import json
from pathlib import Path
import plistlib
import shutil
import tempfile
import unittest
from unittest.mock import patch

import pilot as p


class PilotTests(unittest.TestCase):
    def setUp(self):
        self.web = dict(VITE_API_BASE="https://pilot.example.org",
                        VITE_FIREBASE_PROJECT_ID="synthetic-fixture",
                        VITE_FIREBASE_AUTH_DOMAIN="synthetic-fixture.firebaseapp.com",
                        VITE_FIREBASE_STORAGE_BUCKET="synthetic-fixture.firebasestorage.app",
                        VITE_FIREBASE_API_KEY="test-only", VITE_FIREBASE_MESSAGING_SENDER_ID="123456",
                        VITE_FIREBASE_APP_ID="1:123456:web:abcde")
        self.rev = "e" * 40
        self.team = "FAKETEAM01"
        self.device = "synthetic-phone"
        self.policy = dict(sourceCommit=self.rev, teamID=self.team, deviceSHA256=p.digest(self.device.encode()),
                           environment="isolated-development", provider="mock", productionBlocked=True,
                           syntheticOnly=True, apiOrigin=self.web["VITE_API_BASE"], firebaseProject="synthetic-fixture",
                           firebaseWebApp=self.web["VITE_FIREBASE_APP_ID"])
        self.now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
        self.token = b"synthetic-public-certificate"
        self.cert = hashlib.sha1(self.token).hexdigest().upper()
        self.profiles = {name: self.profile(bundle, index)
                         for index, (name, bundle) in enumerate(p.BUNDLES.items())}
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def profile(self, bundle, index):
        return {"TeamIdentifier": [self.team], "Platform": ["iOS"],
                "UUID": f"00000000-0000-0000-0000-{index:012}",
                "CreationDate": self.now - dt.timedelta(days=1), "ExpirationDate": self.now + dt.timedelta(days=1),
                "ProvisionedDevices": [self.device], "DeveloperCertificates": [self.token],
                "Entitlements": {"application-identifier": self.team + "." + bundle, p.TEAM_KEY: self.team,
                                 p.GROUP_KEY: [p.GROUP], "get-task-allow": True}}

    def checked(self, changes=None, **policy):
        raw = json.dumps({**self.web, **(changes or {})}).encode()
        return p.check_client({**self.policy, "clientSHA256": p.digest(raw), **policy}, raw, self.rev)

    def test_approved(self):
        self.assertEqual(self.checked(), self.web)

    def test_require_independent_approval(self):
        for key, value in [("sourceCommit", "c"*40), ("clientSHA256", "0"*64),
                           ("environment", "production"), ("provider", "paid"), ("productionBlocked", False),
                           ("syntheticOnly", False), ("firebaseProject", "other"), ("firebaseWebApp", "other"),
                           ("apiOrigin", "https://another.example.org"), ("teamID", ""), ("deviceSHA256", "")]:
            with self.subTest(key=key), self.assertRaises(p.Blocked):
                self.checked(**{key: value})

    def test_no_production_or_ambiguous_api_even_if_pinned(self):
        for origin in ("", "http://pilot.example.org", "https://arborparentingapp.com", "https://www.arborparentingapp.com",
                       "https://arborprd-westeu.web.app", "https://arbor-offline.invalid", "https://pilot.example.org/api",
                       "https://pilot.example.org?x", "https://user@pilot.example.org", "https://127.0.0.1"):
            with self.subTest(origin=origin), self.assertRaises(p.Blocked):
                self.checked({"VITE_API_BASE": origin}, apiOrigin=origin)

    def test_mixed_firebase_or_provider_settings(self):
        for key, value in [("PROJECT_ID", "arborprd-westeu"), ("AUTH_DOMAIN", "alternate.firebaseapp.com"),
                           ("API_KEY", ""), ("APP_ID", "1:123456:ios:abcdef"), ("STORAGE_BUCKET", "other.appspot.com"),
                           ("MESSAGING_SENDER_ID", "456789")]:
            with self.subTest(key=key), self.assertRaises(p.Blocked):
                self.checked({"VITE_FIREBASE_" + key: value})
        for key in ("VITE_RC_API_KEY_IOS", "VITE_HAS_GEMINI_API", "VITE_FIREBASE_VAPID_KEY"):
            with self.assertRaises(p.Blocked):
                self.checked({key: "unexpected"})

    def test_both_profiles_require_same_local_developer(self):
        dev = self.cert + ' "Apple Development: synthetic"'
        self.assertEqual(p.identity(self.profiles, self.policy, dev), self.cert)
        with self.assertRaises(p.Blocked):
            p.identity(self.profiles, self.policy, dev.replace("Development", "Distribution"))
        self.profiles["KeepToArbor"]["DeveloperCertificates"] = [b"different"]
        with self.assertRaises(p.Blocked):
            p.identity(self.profiles, self.policy, dev)

    def test_expiry_and_device_scope(self):
        for key, value in [("ExpirationDate", self.now), ("CreationDate", self.now + dt.timedelta(days=1)),
                           ("ProvisionsAllDevices", True), ("ProvisionedDevices", ["other"]),
                           ("TeamIdentifier", ["other"]), ("Platform", ["tvOS"]), ("UUID", "injected;")]:
            with self.subTest(key=key), self.assertRaises(p.Blocked):
                p.check_profile({**self.profiles["App"], key: value}, self.policy, p.HOST, self.now)

    def test_effective_entitlements_are_exact(self):
        for name, bundle in p.BUNDLES.items():
            actual = self.profiles[name]["Entitlements"]
            for key, value in [(p.GROUP_KEY, []), (p.GROUP_KEY, [p.GROUP, "other"]), (p.GROUP_KEY, ["other"]),
                               ("get-task-allow", False), ("application-identifier", self.team + ".*"),
                               ("application-identifier", self.team + ".other"), (p.TEAM_KEY, "other")]:
                with self.subTest(target=name, field=key), self.assertRaises(p.Blocked):
                    p.check_entitlements({**actual, key: value}, self.team, bundle)

    def project(self):
        src = p.APP / "ios/App"
        for path in ("App.xcodeproj/project.pbxproj", "App/KeepToArbor.entitlements",
                     "KeepToArbor/KeepToArbor.entitlements"):
            (self.root / path).parent.mkdir(exist_ok=True)
            shutil.copyfile(src / path, self.root / path)
        return self.root / "App.xcodeproj/project.pbxproj"

    def test_prepare_both_debug_targets_only(self):
        pbx = self.project()
        before = pbx.read_text()
        p.prepare(self.root, (self.team, self.profiles, self.cert))
        after = pbx.read_text()
        self.assertEqual(after.count('CODE_SIGN_STYLE = "Manual"'), 2)
        self.assertEqual(after.count('CODE_SIGN_ENTITLEMENTS = "'), 2)
        for name, profile in self.profiles.items():
            self.assertIn(profile["UUID"], after)
            self.assertIn(name + "/KeepToArbor.entitlements", after)
        for block in before.split("/* Release */ = {")[1:]:
            self.assertIn(block.split("name = Release;")[0], after)
        with self.assertRaises(p.Blocked):
            p.prepare(self.root)
        self.assertEqual(after, pbx.read_text())

    def test_mismatched_template_aborts_before_writing(self):
        pbx = self.project()
        original = pbx.read_bytes()
        (self.root / "KeepToArbor/KeepToArbor.entitlements").write_bytes(plistlib.dumps({p.GROUP_KEY: ["other"]}))
        with self.assertRaises(p.Blocked):
            p.prepare(self.root)
        self.assertEqual(original, pbx.read_bytes())

    def test_xcode_overrides_fail_closed(self):
        rows = [{"target": t, "buildSettings": dict(CONFIGURATION="Debug", PRODUCT_BUNDLE_IDENTIFIER=b,
                 CODE_SIGN_ENTITLEMENTS=t+"/KeepToArbor.entitlements", CODE_SIGN_STYLE="Manual",
                 DEVELOPMENT_TEAM=self.team, CODE_SIGN_IDENTITY=self.cert,
                 PROVISIONING_PROFILE_SPECIFIER=self.profiles[t]["UUID"])} for t, b in p.BUNDLES.items()]
        signing = (self.team, self.profiles, self.cert)
        p.check_settings(rows, signing)
        for key in rows[0]["buildSettings"]:
            bad = deepcopy(rows)
            bad[1]["buildSettings"][key] = "wrong"
            with self.subTest(field=key), self.assertRaises(p.Blocked):
                p.check_settings(bad, signing)

    def test_synced_web_bundle_and_native_config(self):
        root = self.root
        assets = root / "public/assets"
        assets.mkdir(parents=True)
        cap = root / "capacitor.config.json"
        cap.write_text(json.dumps({"appId": p.HOST}))
        data = assets / "main.js"
        data.write_text(json.dumps(self.web))
        p.check_client_bundle(root, self.web)
        for value in ("", "arborprd-westeu" + json.dumps(self.web)):
            data.write_text(value)
            with self.assertRaises(p.Blocked):
                p.check_client_bundle(root, self.web)
        data.write_text(json.dumps(self.web))
        cap.write_text(json.dumps({"appId": p.HOST, "server": {"url": "https://other.example.org"}}))
        with self.assertRaises(p.Blocked):
            p.check_client_bundle(root, self.web)
        cap.write_text(json.dumps({"appId": p.HOST}))
        (root / "GoogleService-Info.plist").touch()
        with self.assertRaises(p.Blocked):
            p.check_client_bundle(root, self.web)

    def test_both_products_must_match_profiles_signatures_and_entitlements(self):
        app = self.root / "App.app"
        ext = app / "PlugIns/KeepToArbor.appex"
        ext.mkdir(parents=True)
        config = app / "capacitor.config.json"
        config.write_text(json.dumps({"appId": p.HOST}))
        assets = app / "public/assets"
        assets.mkdir(parents=True)
        (assets / "main.js").write_text(json.dumps(self.web))
        originals = {}
        for target, path in (("App", app), ("KeepToArbor", ext)):
            info = dict(CFBundleIdentifier=p.BUNDLES[target], CFBundleExecutable=target,
                        CFBundleVersion="1", CFBundleShortVersionString="1.0",
                        NSExtension=dict(NSExtensionPointIdentifier="com.apple.share-services"))
            (path / "Info.plist").write_bytes(plistlib.dumps(info))
            (path / target).touch()
            originals[target] = target.encode()
            (path / "embedded.mobileprovision").write_bytes(originals[target])

        certificates = {"App": self.token, "KeepToArbor": self.token}

        def codesign(args, cwd):
            self.assertEqual(args[0], "/usr/bin/codesign")
            key = "App" if args[-1] == str(app) else "KeepToArbor"
            if "--entitlements" in args:
                return plistlib.dumps(self.profiles[key]["Entitlements"])
            if "--extract-certificates" in args:
                (Path(cwd) / "codesign0").write_bytes(certificates[key])
            else:
                self.assertEqual(args[1:3], ["--verify", "--strict"])
            return b""

        with patch("pilot.command", side_effect=codesign) as run:
            params = app, (self.team, self.profiles, self.cert), originals, self.web
            p.verify(*params)
            self.assertEqual(run.call_count, 6)
            for name in p.BUNDLES:
                certificates[name] = b"different"
                with self.assertRaises(p.Blocked):
                    p.verify(*params)
                certificates[name] = self.token
            self.profiles["KeepToArbor"]["Entitlements"][p.GROUP_KEY] = ["other"]
            with self.assertRaises(p.Blocked):
                p.verify(*params)
            self.profiles["KeepToArbor"]["Entitlements"][p.GROUP_KEY] = [p.GROUP]
            (ext / "embedded.mobileprovision").write_bytes(b"wrong")
            with self.assertRaises(p.Blocked):
                p.verify(*params)

    def test_no_signing_in_ci(self):
        with patch.dict("os.environ", {"CI": "true"}), patch("pilot.command") as execute:
            with self.assertRaises(p.Blocked):
                p.build(self.root, self.root / "output")
            execute.assert_not_called()


if __name__ == "__main__":
    unittest.main()
