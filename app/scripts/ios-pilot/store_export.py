"""Local App Store export for H26. Reuse installed profiles. Never upload."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import sys
import tempfile

from pilot import (APP, HOST, BUNDLES, GROUP, GROUP_KEY, TEAM_KEY, Blocked,
                   command, products, require)

APPLE = "com.apple.developer.applesignin"
DOMAINS = "com.apple.developer.associated-domains"
CAPS = {APPLE: ["Default"], DOMAINS: ["applinks:arborparentingapp.com"]}


def validate(values, team, bundle):
    require(values.get("application-identifier") == team + "." + bundle
            and values.get(TEAM_KEY) == team and values.get(GROUP_KEY) == [GROUP]
            and values.get("get-task-allow") is False, "Wrong app, team, group or signing class")
    if bundle == HOST:
        require(values.get(APPLE) == CAPS[APPLE] and
                values.get(DOMAINS) in (CAPS[DOMAINS], "*", ["*"]), "Missing host capabilities")
    else:
        require(APPLE not in values and DOMAINS not in values, "Extension has host privileges")


def resolve(profiles, team, identities, now):
    require(re.fullmatch("[A-Z0-9]{10}", team), "Invalid team")
    keys = set(re.findall(r'([A-F0-9]{40}) "Apple Distribution: [^"]+"', identities))
    mapping = {}
    for target, bundle in BUNDLES.items():
        p = profiles[target]
        validate(p["Entitlements"], team, bundle)
        require(p["TeamIdentifier"] == [team] and "iOS" in p["Platform"]
                and p["CreationDate"] <= now < p["ExpirationDate"]
                and "ProvisionedDevices" not in p and not p.get("ProvisionsAllDevices")
                and p["Entitlements"].get("beta-reports-active") is True
                and len(p["DeveloperCertificates"]) == 1
                and re.fullmatch(r"[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}", p["UUID"]),
                "Expected a current App Store profile")
        keys &= {hashlib.sha1(p["DeveloperCertificates"][0]).hexdigest().upper()}
        mapping[bundle] = p["UUID"]
    require(len(keys) == 1 and len({v.lower() for v in mapping.values()}) == 2,
            "Need two profiles and one matching installed Apple Distribution identity")
    return dict(method="app-store-connect", destination="export", teamID=team, signingStyle="manual",
                signingCertificate=keys.pop(), provisioningProfiles=mapping,
                manageAppVersionAndBuildNumber=False, uploadSymbols=False)


def configure(project, options):
    pbx = project / "App.xcodeproj/project.pbxproj"
    source = pbx.read_text()
    host = project / "App/App.entitlements"
    require(plistlib.loads(host.read_bytes()) == CAPS, "Unexpected host capabilities")
    expected = {}
    for target, bundle in BUNDLES.items():
        share = target + "/KeepToArbor.entitlements"
        require(plistlib.loads((project / share).read_bytes()) == {GROUP_KEY: [GROUP]},
                "Unrecognized group file")
        pattern = r"(?ms)^\t\t[0-9A-F]{24} /\* Release \*/ = \{\n.*?^\t\t\};"
        blocks = [b for b in re.findall(pattern, source)
                  if "PRODUCT_BUNDLE_IDENTIFIER = " + bundle + ";" in b]
        require(len(blocks) == 1, "Unrecognized Release target")
        old = blocks[0]
        new = old.replace("CODE_SIGN_STYLE = Automatic;", "")
        if target == "App":
            new = new.replace("CODE_SIGN_ENTITLEMENTS = App/App.entitlements;", "")
        require(not re.search(r"CODE_SIGN_|DEVELOPMENT_TEAM|PROVISIONING_PROFILE", new)
                and new.count("buildSettings = {") == 1, "Unexpected existing signing settings")
        expected[target] = dict(CODE_SIGN_STYLE="Manual", DEVELOPMENT_TEAM=options["teamID"],
                                CODE_SIGN_IDENTITY=options["signingCertificate"],
                                PROVISIONING_PROFILE_SPECIFIER=options["provisioningProfiles"][bundle],
                                CODE_SIGN_ENTITLEMENTS="App/App.entitlements" if target == "App" else share)
        lines = "".join(f'\n\t\t\t\t{k} = "{v}";' for k, v in expected[target].items())
        source = source.replace(old, new.replace("buildSettings = {", "buildSettings = {" + lines))
    host.write_bytes(plistlib.dumps({**CAPS, GROUP_KEY: [GROUP]}))
    pbx.write_text(source)
    return expected


def verify(app, options, originals, build):
    for target, path in products(app).items():
        require((path / "embedded.mobileprovision").read_bytes() == originals[target],
                "Embedded profile differs")
        require(plistlib.loads((path / "Info.plist").read_bytes())["CFBundleVersion"] == build,
                "Wrong build number")
        command(["/usr/bin/codesign", "--verify", "--strict", str(path)], path.parent)
        raw = command(["/usr/bin/codesign", "-d", "--entitlements", "-", str(path)], path.parent)
        values = plistlib.loads(raw)
        validate(values, options["teamID"], BUNDLES[target])
        if target == "App":
            require(values[DOMAINS] == CAPS[DOMAINS], "Unexpected associated domains")
        with tempfile.TemporaryDirectory() as tmp:
            command(["/usr/bin/codesign", "-d", "--extract-certificates", str(path)], tmp)
            leaf = (Path(tmp) / "codesign0").read_bytes()
            require(hashlib.sha1(leaf).hexdigest().upper() == options["signingCertificate"],
                    "Unexpected leaf signer")


def export(args):
    require(sys.platform == "darwin" and not os.environ.get("CI"), "Use a local Mac")
    require(re.fullmatch("[1-9][0-9]*", args.build), "Expected a positive build number")
    dest = args.output.resolve()
    require(dest.suffix == ".ipa" and APP.parent not in dest.parents and not dest.exists(),
            "Choose a fresh private .ipa outside the repo")
    originals, profiles = {}, {}
    for target, path in (("App", args.host), ("KeepToArbor", args.share)):
        require(APP.parent not in path.resolve().parents, "Keep profiles outside this repository")
        originals[target] = path.read_bytes()
        profiles[target] = plistlib.loads(command(["/usr/bin/security", "cms", "-D", "-i",
                                                   str(path.resolve())], APP))
    identities = command(["/usr/bin/security", "find-identity", "-v", "-p", "codesigning"], APP)
    options = resolve(profiles, args.team, identities.decode(), dt.datetime.now(dt.timezone.utc).replace(tzinfo=None))
    with tempfile.TemporaryDirectory(dir=APP / "ios") as sibling, tempfile.TemporaryDirectory() as tmp:
        project = Path(sibling)
        root = Path(tmp)
        shutil.copytree(APP / "ios/App", project, dirs_exist_ok=True,
                        ignore=shutil.ignore_patterns("build", "DerivedData", "xcuserdata"))
        google = plistlib.loads((project / "App/GoogleService-Info.plist").read_bytes())
        require(google["BUNDLE_ID"] == HOST and google["PROJECT_ID"] == "arborprd-westeu"
                and (project / "App/public/index.html").is_file(), "Prepare release assets first")
        expected = configure(project, options)
        common = ["/usr/bin/xcodebuild", "-project", "App.xcodeproj", "-configuration", "Release",
                  "-sdk", "iphoneos", "CURRENT_PROJECT_VERSION=" + args.build]
        rows = json.loads(command([*common, "-alltargets", "-showBuildSettings", "-json"], project))
        actual = {r["target"]: r["buildSettings"] for r in rows}
        for target, settings in expected.items():
            require(all(actual[target].get(k) == v for k, v in settings.items())
                    and actual[target]["PRODUCT_BUNDLE_IDENTIFIER"] == BUNDLES[target],
                    "Unexpected effective signing settings")
        archive = root / "App.xcarchive"
        command([*common, "-scheme", "App", "-destination", "generic/platform=iOS",
                 "-derivedDataPath", str(root / "derived"), "-archivePath", str(archive), "archive"], project)
        verify(archive / "Products/Applications/App.app", options, originals, args.build)
        plan = root / "ExportOptions.plist"
        plan.write_bytes(plistlib.dumps(options))
        command(["/usr/bin/xcodebuild", "-exportArchive", "-archivePath", str(archive),
                 "-exportOptionsPlist", str(plan), "-exportPath", str(root / "out")], project)
        ipa, = (root / "out").glob("*.ipa")
        command(["/usr/bin/ditto", "-x", "-k", str(ipa), str(root / "unpacked")], root)
        app, = (root / "unpacked/Payload").glob("*.app")
        verify(app, options, originals, args.build)
        with ipa.open("rb") as src, dest.open("xb") as dst:
            shutil.copyfileobj(src, dst)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for key, kind in (("team", str), ("host", Path), ("share", Path), ("build", str), ("output", Path)):
        parser.add_argument("--" + key, type=kind, required=True)
    os.umask(0o077)
    try:
        export(parser.parse_args())
    except Blocked as error:
        sys.exit(str(error))
    except Exception:
        sys.exit("Export failed. Check installed signing inputs and the prepared release project locally.")
    print("Verified both archive and IPA signatures locally. Nothing uploaded.")
