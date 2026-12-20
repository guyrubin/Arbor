"""Local fixtures only. No private values, providers, signing or uploads."""
import copy
import datetime as dt
import hashlib
import plistlib
import re
import shutil
import tempfile
import unittest
from pathlib import Path

import store_export as s


class ExportTests(unittest.TestCase):
    def setUp(self):
        self.team = "T123456789"
        self.now = dt.datetime(2026, 12, 20)
        self.cert = b"synthetic"
        self.fingerprint = hashlib.sha1(self.cert).hexdigest().upper()
        self.installed = self.fingerprint + ' "Apple Distribution: Test"'
        self.profiles = {}
        for i, (name, bid) in enumerate(s.BUNDLES.items()):
            self.profiles[name] = {
                "Entitlements": {"application-identifier": self.team + "." + bid,
                                 s.TEAM_KEY: self.team, s.GROUP_KEY: [s.GROUP],
                                 "get-task-allow": False, "beta-reports-active": True,
                                 **(s.CAPS if name == "App" else {})},
                "TeamIdentifier": [self.team], "Platform": ["iOS"],
                "UUID": f"00000000-0000-0000-0000-{i:012d}",
                "DeveloperCertificates": [self.cert], "CreationDate": self.now,
                "ExpirationDate": self.now + dt.timedelta(days=1),
            }

    def plan(self):
        return s.resolve(self.profiles, self.team, self.installed, self.now)

    def test_export_only(self):
        opts = self.plan()
        self.assertEqual(opts["destination"], "export")
        self.assertEqual(opts["signingCertificate"], self.fingerprint)
        self.assertFalse(opts["manageAppVersionAndBuildNumber"])
        self.assertEqual(opts["provisioningProfiles"],
                         {b: self.profiles[t]["UUID"] for t, b in s.BUNDLES.items()})

    def test_wrong_profiles(self):
        baseline = copy.deepcopy(self.profiles)
        for k, value in (("ProvisionedDevices", []), ("ProvisionsAllDevices", True),
                         ("ExpirationDate", self.now), ("DeveloperCertificates", [b"other"]),
                         ("UUID", baseline["App"]["UUID"]), ("TeamIdentifier", ["other"])):
            with self.subTest(k=k), self.assertRaises(s.Blocked):
                self.profiles = copy.deepcopy(baseline)
                self.profiles["KeepToArbor"][k] = value
                self.plan()

    def test_bad_entitlements(self):
        baseline = copy.deepcopy(self.profiles)
        for target, k, value in (("KeepToArbor", s.GROUP_KEY, [s.GROUP, "other"]),
                                 ("App", "get-task-allow", True), ("App", s.APPLE, []),
                                 ("App", "application-identifier", self.team + ".*"),
                                 ("App", "beta-reports-active", False),
                                 ("KeepToArbor", s.APPLE, ["Default"])):
            with self.subTest(k=k), self.assertRaises(s.Blocked):
                self.profiles = copy.deepcopy(baseline)
                self.profiles[target]["Entitlements"][k] = value
                self.plan()

    def test_development_identity(self):
        self.installed = self.installed.replace("Distribution", "Development")
        with self.assertRaises(s.Blocked):
            self.plan()

    def test_release_copy(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp)
            pbx = "App.xcodeproj/project.pbxproj"
            for name in (pbx, "App/App.entitlements", "App/KeepToArbor.entitlements",
                         "KeepToArbor/KeepToArbor.entitlements"):
                (project / name).parent.mkdir(exist_ok=True)
                shutil.copy(s.APP / "ios/App" / name, project / name)
            source = (project / pbx).read_text().replace("INFOPLIST_FILE = App/Info.plist;",
                "CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\n\t\t\t\tINFOPLIST_FILE = App/Info.plist;")
            (project / pbx).write_text(source)
            settings = s.configure(project, self.plan())
            output = (project / pbx).read_text()
            debug = r"(?ms)^\t\t[0-9A-F]{24} /\* Debug \*/ = \{\n.*?^\t\t\};"
            self.assertEqual(re.findall(debug, source), re.findall(debug, output))
            for target in s.BUNDLES:
                self.assertEqual(output.count(self.profiles[target]["UUID"]), 1)
                ent = plistlib.loads((project / settings[target]["CODE_SIGN_ENTITLEMENTS"]).read_bytes())
                self.assertEqual(ent, {s.GROUP_KEY: [s.GROUP], **(s.CAPS if target == "App" else {})})
            with self.assertRaises(s.Blocked):
                s.configure(project, self.plan())


if __name__ == "__main__":
    unittest.main()
