"""H26. Development builds for a private test device. No uploads or account writes."""

import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit

APP = Path(__file__).resolve().parents[2]
HOST = "com.arborparenting.app"
BUNDLES = {"App": HOST, "KeepToArbor": HOST + ".KeepToArbor"}
GROUP = "group.com.arborparenting.app.keep"
GROUP_KEY = "com.apple.security.application-groups"
TEAM_KEY = "com.apple.developer.team-identifier"
PRODUCTION = ("arborparentingapp.com", "arborprd-westeu", "628681500167")
WEB = {"VITE_API_BASE", "VITE_FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_API_KEY",
       "VITE_FIREBASE_PROJECT_ID", "VITE_FIREBASE_STORAGE_BUCKET",
       "VITE_FIREBASE_APP_ID", "VITE_FIREBASE_MESSAGING_SENDER_ID"}


class Blocked(Exception):
    """Only fixed, non-identifying reasons reach the console."""


def require(condition, reason):
    if not condition:
        raise Blocked(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def check_client(policy, raw, commit):
    require(policy["sourceCommit"] == commit and re.fullmatch("[0-9a-f]{40}", commit),
            "Use the approved source revision")
    require(policy["environment"] == "isolated-development" and policy["provider"] == "mock"
            and policy["productionBlocked"] is True and policy["syntheticOnly"] is True,
            "Missing independent test environment approval")
    require(re.fullmatch("[A-Z0-9]{10}", policy["teamID"])
            and re.fullmatch("[a-f0-9]{64}", policy["deviceSHA256"]), "Missing team or device scope")
    require(digest(raw) == policy["clientSHA256"], "Client configuration differs from approval")
    web = json.loads(raw)
    require(set(web) == WEB and all(isinstance(x, str) and x and x.strip() == x for x in web.values()),
            "Incomplete client configuration or unexpected switches")
    require(not any(prod in v.lower() for prod in PRODUCTION for v in web.values()),
            "Production settings refused")
    origin = web["VITE_API_BASE"]
    host = urlsplit(origin).hostname or ""
    require(origin == policy["apiOrigin"] == "https://" + host and
            re.fullmatch(r"(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}", host)
            and not host.endswith((".invalid", ".localhost", ".example", ".test")),
            "Expected an approved HTTPS API origin")
    project = web["VITE_FIREBASE_PROJECT_ID"]
    sender = web["VITE_FIREBASE_MESSAGING_SENDER_ID"]
    require(project == policy["firebaseProject"] and re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", project)
            and project != "compile-probe" and re.fullmatch("[0-9]{6,16}", sender)
            and web["VITE_FIREBASE_APP_ID"] == policy["firebaseWebApp"]
            and re.fullmatch("1:" + sender + ":web:[0-9a-f]+", policy["firebaseWebApp"])
            and web["VITE_FIREBASE_AUTH_DOMAIN"] == project + ".firebaseapp.com"
            and web["VITE_FIREBASE_STORAGE_BUCKET"] in {project + ".appspot.com", project + ".firebasestorage.app"}
            and re.fullmatch("[A-Za-z0-9_-]+", web["VITE_FIREBASE_API_KEY"]),
            "Firebase project, app, sender or client fields are inconsistent")
    return web


def check_entitlements(values, team, bundle):
    require(values.get("application-identifier") == team + "." + bundle
            and values.get(TEAM_KEY) == team and values.get(GROUP_KEY) == [GROUP]
            and values.get("get-task-allow") is True,
            "Wrong team, bundle, App Group scope or signing class")


def check_profile(profile, policy, bundle, now):
    team = policy["teamID"]
    check_entitlements(profile["Entitlements"], team, bundle)
    require(profile["TeamIdentifier"] == [team] and "iOS" in profile["Platform"]
            and profile["CreationDate"] <= now < profile["ExpirationDate"]
            and not profile.get("ProvisionsAllDevices")
            and any(digest(x.encode()) == policy["deviceSHA256"] for x in profile["ProvisionedDevices"])
            and re.fullmatch(r"[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}", profile["UUID"]),
            "Expired, incompatible or unapproved device profile")
    # security find-identity names each installed identity by this fingerprint.
    return {hashlib.sha1(cert).hexdigest().upper() for cert in profile["DeveloperCertificates"]}


def identity(profiles, policy, installed):
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    keys = set(re.findall(r'([A-F0-9]{40}) "Apple Development: [^"]+"', installed))
    for target, bundle in BUNDLES.items():
        keys &= check_profile(profiles[target], policy, bundle, now)
    require(len(keys) == 1, "Need one shared installed Apple Development identity")
    return keys.pop()


def prepare(project, signing=None):
    """Only called on a disposable iOS copy. Never change the Release configurations."""
    pbx = project / "App.xcodeproj/project.pbxproj"
    source = pbx.read_text()
    for target, bundle in BUNDLES.items():
        ent = target + "/KeepToArbor.entitlements"
        require(plistlib.loads((project / ent).read_bytes()) == {GROUP_KEY: [GROUP]},
                "Check the two App Group input files")
        # The immutable #276 project has one Debug section per target. Fail if
        # another signing input is already attached instead of replacing it.
        pattern = r"(?ms)^\t\t[0-9A-F]{24} /\* Debug \*/ = \{\n.*?^\t\t\};"
        sections = [b for b in re.findall(pattern, source)
                    if "PRODUCT_BUNDLE_IDENTIFIER = " + bundle + ";" in b]
        require(len(sections) == 1, "Unrecognized Xcode Debug target")
        block = sections[0]
        require(not re.search(r"CODE_SIGN_ENTITLEMENTS|DEVELOPMENT_TEAM|PROVISIONING_PROFILE|CODE_SIGN_IDENTITY", block),
                "Unexpected existing signing inputs")
        settings = {"CODE_SIGN_ENTITLEMENTS": ent}
        new = block
        if signing:
            team, profiles, cert = signing
            new = new.replace("CODE_SIGN_STYLE = Automatic;", "")
            settings.update(CODE_SIGN_STYLE="Manual", DEVELOPMENT_TEAM=team,
                            CODE_SIGN_IDENTITY=cert, PROVISIONING_PROFILE_SPECIFIER=profiles[target]["UUID"])
        additions = "".join('\n\t\t\t\t' + key + ' = "' + value + '";' for key, value in settings.items())
        require(new.count("buildSettings = {") == 1, "Missing Debug settings")
        source = source.replace(block, new.replace("buildSettings = {", "buildSettings = {" + additions))
    pbx.write_text(source)


def check_settings(rows, signing=None):
    by_name = {r["target"]: r["buildSettings"] for r in rows}
    for target, bundle in BUNDLES.items():
        settings = by_name[target]
        require(settings["CONFIGURATION"] == "Debug" and settings["PRODUCT_BUNDLE_IDENTIFIER"] == bundle
                and settings["CODE_SIGN_ENTITLEMENTS"] == target + "/KeepToArbor.entitlements",
                "Unexpected Xcode bundle or effective entitlement path")
        if signing:
            team, profiles, cert = signing
            require(settings["DEVELOPMENT_TEAM"] == team and settings["CODE_SIGN_STYLE"] == "Manual"
                    and settings["CODE_SIGN_IDENTITY"].upper() == cert
                    and settings["PROVISIONING_PROFILE_SPECIFIER"] == profiles[target]["UUID"],
                    "Unapproved effective Xcode signing settings")
        else:
            require(settings["CODE_SIGNING_ALLOWED"] == "NO", "Unsigned check tried to sign")


def check_client_bundle(root, web):
    require(not any(root.rglob("GoogleService-Info*.plist")), "Native Firebase config is outside this pilot")
    config = json.loads((root / "capacitor.config.json").read_text())
    require(config["appId"] == HOST and not config.get("server"), "Unexpected remote webview configuration")
    js = list((root / "public/assets").glob("*.js"))
    remaining = set(web.values())
    for path in js:
        data = path.read_bytes()
        require(not any(x.encode() in data for x in PRODUCTION[1:]), "Production Firebase in built JS")
        remaining = {x for x in remaining if x.encode() not in data}
    require(not remaining, "Built webview is missing approved client settings")


def command(args, cwd, env=None):
    # Keep build output private. Xcode, security and npm can print account
    # names, signing identities, profile UUIDs, settings or user paths.
    clean = {k: os.environ[k] for k in ("HOME", "PATH", "TMPDIR", "LANG", "DEVELOPER_DIR") if k in os.environ}
    res = subprocess.run(args, cwd=cwd, capture_output=True, env={**clean, **(env or {})})
    require(res.returncode == 0, Path(args[0]).name + " failed during " + args[1].split("/")[-1].split("=")[0])
    return res.stdout


def xcode(project, derived, signing=None):
    args = ["xcodebuild", "-project", "App.xcodeproj", "-configuration", "Debug", "-sdk", "iphoneos"]
    if not signing:
        args += ["CODE_SIGNING_ALLOWED=NO", "CODE_SIGNING_REQUIRED=NO"]
    settings = command([*args, "-alltargets", "-showBuildSettings", "-json"], project)
    check_settings(json.loads(settings), signing)
    print("Both Debug targets resolved the expected App Group entitlement paths.", flush=True)
    build = [*args, "-scheme", "App", "-destination", "generic/platform=iOS",
             "-derivedDataPath", str(derived), "build"]
    if signing:
        command(build, project)
    else:
        # Only the synthetic, no-credentials workflow may stream build logs.
        subprocess.run(build, cwd=project, check=True)
    return derived / "Build/Products/Debug-iphoneos/App.app"


def products(app):
    folder = app / "PlugIns"
    extension = folder / "KeepToArbor.appex"
    require(list(folder.glob("*.appex")) == [extension], "Unexpected embedded extension")
    versions = set()
    for target, path in (("App", app), ("KeepToArbor", extension)):
        info = plistlib.loads((path / "Info.plist").read_bytes())
        require(info["CFBundleIdentifier"] == BUNDLES[target] and (path / info["CFBundleExecutable"]).is_file(),
                "Incorrect product identity")
        versions.add((info["CFBundleVersion"], info["CFBundleShortVersionString"]))
        if target == "KeepToArbor":
            require(info["NSExtension"]["NSExtensionPointIdentifier"] == "com.apple.share-services",
                    "Unexpected extension service")
    require(len(versions) == 1, "App and extension versions differ")
    return {"App": app, "KeepToArbor": extension}


def verify(app, signing, original, web):
    team, _, cert = signing
    check_client_bundle(app, web)
    for target, path in products(app).items():
        require((path / "embedded.mobileprovision").read_bytes() == original[target],
                "The embedded profile changed")
        command(["/usr/bin/codesign", "--verify", "--strict", str(path)], path.parent)
        raw = command(["/usr/bin/codesign", "-d", "--entitlements", "-", str(path)], path.parent)
        check_entitlements(plistlib.loads(raw), team, BUNDLES[target])
        with tempfile.TemporaryDirectory() as tmp:
            command(["/usr/bin/codesign", "-d", "--extract-certificates", str(path)], tmp)
            leaf = (Path(tmp) / "codesign0").read_bytes()
            require(hashlib.sha1(leaf).hexdigest().upper() == cert, "Unexpected signer")


def unsigned():
    # Retain the sibling node_modules layout used by Capacitor SwiftPM.
    with tempfile.TemporaryDirectory(dir=APP) as tmp:
        project = Path(tmp) / "App"
        shutil.copytree(APP / "ios", tmp, dirs_exist_ok=True)
        prepare(project)
        app = xcode(project, Path(tmp) / "Derived")
        for path in products(app).values():
            require(not (path / "embedded.mobileprovision").exists(), "Unexpected profile")
        print("Unsigned iPhoneOS build passed. No signed or physical proof.")


def build(inputs, destination):
    require(sys.platform == "darwin" and not os.environ.get("CI"), "Use the authorized local Mac")
    require(not destination.exists() and not destination.is_symlink(), "Output must be new")
    require(not inputs.is_relative_to(APP.parent) and not destination.is_relative_to(APP.parent),
            "Keep inputs and output outside the repository")
    require(not command(["git", "status", "--porcelain"], APP), "Use a clean checkout")
    revision = command(["git", "rev-parse", "HEAD"], APP).decode().strip()
    policy = json.loads((inputs / "approval.json").read_bytes())
    web = check_client(policy, (inputs / "client.json").read_bytes(), revision)
    profiles, original = {}, {}
    for target in BUNDLES:
        name = target + ".mobileprovision"
        original[target] = (inputs / name).read_bytes()
        profiles[target] = plistlib.loads(command(["/usr/bin/security", "cms", "-D", "-i", name], inputs))
    installed = command(["/usr/bin/security", "find-identity", "-v", "-p", "codesigning"], inputs)
    cert = identity(profiles, policy, installed.decode())
    signing = (policy["teamID"], profiles, cert)
    print("Development credentials and client approval matched. Preparing a clean private copy.")
    with tempfile.TemporaryDirectory() as tmp:
        scratch = Path(tmp)
        archive = scratch / "app.tar"
        command(["git", "archive", "-o", str(archive), revision, "app"], APP.parent)
        command(["tar", "-xf", str(archive)], scratch)
        app = scratch / "app"
        require(not any(p.name != ".env.example" for p in app.glob(".env*")), "Unexpected Vite environment")
        require(not any((app / "ios").rglob("GoogleService-Info*.plist")), "Unexpected native Firebase")
        command(["npm", "ci", "--no-audit", "--no-fund"], app)
        env = dict(web, ARBOR_NATIVE_BUILD="1", MODEL_PROVIDER="mock", GITHUB_SHA=revision)
        resolved = command(["node", "--input-type=module", "-e",
                            "import {loadEnv} from 'vite';console.log(JSON.stringify(loadEnv('production', process.cwd())))"],
                           app, env)
        require(json.loads(resolved) == web, "Unexpected Vite environment")
        command(["npm", "run", "build"], app, env)
        command(["npx", "--no-install", "cap", "sync", "ios"], app, env)
        project = app / "ios/App"
        check_client_bundle(project / "App", web)
        prepare(project, signing)
        product = xcode(project, scratch / "Derived", signing)
        verify(product, signing, original, web)
        destination.mkdir(mode=0o700)
        command(["/usr/bin/ditto", str(product), str(destination / "App.app")], scratch)
        verify(destination / "App.app", signing, original, web)
        (destination / "verified.txt").write_text("Development signatures and client configuration matched " + revision + "\n")
    print("Development product verified. No installation, distribution or device test performed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("unsigned")
    signed = sub.add_parser("build")
    signed.add_argument("inputs", type=Path)
    signed.add_argument("destination", type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        if args.command == "unsigned":
            unsigned()
        else:
            build(args.inputs.resolve(), args.destination.resolve())
    except Blocked as error:
        sys.exit("Stopped. " + str(error))
    except (ValueError, KeyError, TypeError, OSError, plistlib.InvalidFileException, subprocess.SubprocessError):
        sys.exit("Stopped. Check required private inputs, product structure and local tooling.")
