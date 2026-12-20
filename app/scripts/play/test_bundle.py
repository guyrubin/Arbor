"""Sign an ephemeral synthetic fixture with the JDK. The fixture JAR only emulates bundletool CLI output."""
from pathlib import Path
from zipfile import ZipFile
import hashlib
import subprocess
import tempfile
import unittest

SOURCE = Path(__file__).with_name("VerifyBundle.java").resolve()
FIXTURE = """
class Fixture {
  public static void main(String[] args) {
    if (args.length == 2 && args[0].equals("validate") && args[1].startsWith("--bundle=")) return;
    if (args.length != 4 || !args[0].equals("dump") || !args[1].equals("manifest") ||
        !args[2].startsWith("--bundle=") || !args[3].equals("--module=base")) System.exit(2);
    System.out.println("<manifest xmlns:android='http://schemas.android.com/apk/res/android' "
      +"package='com.arborparenting.app' android:versionCode='77' android:versionName='1.0.0'>"
      +"<application android:allowBackup='false'/></manifest>");
  }
}
"""


class PlayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.root = Path(temp.name)
        def run(*args):
            return subprocess.run(args, cwd=cls.root, check=True, capture_output=True).stdout
        (cls.root / "Fixture.java").write_text(FIXTURE)
        run("javac", "-d", ".", str(SOURCE), "Fixture.java")
        run("jar", "--create", "--file", "mock.jar", "--main-class", "Fixture", "Fixture.class")
        args = ("-keystore", "dummy.p12", "-storepass", "synthetic-only")
        run("keytool", "-genkeypair", *args, "-alias", "fixture", "-dname", "CN=Synthetic",
            "-keyalg", "RSA", "-validity", "2")
        cls.pin = hashlib.sha256(run("keytool", "-exportcert", *args, "-alias", "fixture")).hexdigest()
        with ZipFile(cls.root / "fixture.aab", "w") as z:
            for name in ("BundleConfig.pb", "base/manifest/AndroidManifest.xml",
                         "base/assets/public/index.html", "base/dex/classes.dex"):
                z.writestr(name, "synthetic")
        cls.unsigned = (cls.root / "fixture.aab").read_bytes()
        run("jarsigner", *args, "fixture.aab", "fixture")
        cls.signed = (cls.root / "fixture.aab").read_bytes()

    def invoke(self, pin=None, code="77", name="1.0.0"):
        return subprocess.run(["java", "VerifyBundle", "fixture.aab", pin or self.pin, code, name, "mock.jar"],
                              cwd=self.root, capture_output=True, text=True)

    def setUp(self):
        (self.root / "fixture.aab").write_bytes(self.signed)

    def test_valid(self):
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(hashlib.sha256(self.signed).hexdigest(), result.stdout)

    def test_wrong_pin(self):
        self.assertIn("Wrong upload certificate", self.invoke("00"*32).stderr)

    def test_wrong_code(self):
        self.assertIn("Wrong release version", self.invoke(code="78").stderr)

    def test_wrong_name(self):
        self.assertIn("Wrong release version", self.invoke(name="other").stderr)

    def test_unsigned(self):
        (self.root / "fixture.aab").write_bytes(self.unsigned)
        self.assertIn("Unsigned", self.invoke().stderr)

    def test_unsigned_extra(self):
        with ZipFile(self.root / "fixture.aab", "a") as z:
            z.writestr("base/assets/extra", "changed")
        self.assertIn("Unsigned", self.invoke().stderr)

if __name__ == "__main__":
    unittest.main()
