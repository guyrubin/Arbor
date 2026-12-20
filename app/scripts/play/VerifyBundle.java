import java.io.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.util.*;
import java.util.jar.*;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.Element;

/** JDK 21 local check. No Play API, passwords, keystores or signing. */
class VerifyBundle {
    private static final String ANDROID = "http://schemas.android.com/apk/res/android";

    static void require(boolean pass, String message) {
        if (!pass) throw new IllegalArgumentException(message);
    }

    static void verifySigners(Path file, String fingerprint) throws Exception {
        String approved = fingerprint.replace(":", "");
        require(approved.matches("[0-9a-fA-F]{64}"), "Expected the upload certificate SHA-256");
        Set<String> names = new HashSet<>();
        try (JarFile jar = new JarFile(file.toFile(), true)) {
            for (var entry : Collections.list(jar.entries())) {
                String name = entry.getName();
                require(names.add(name), "Duplicate entry");
                if (entry.isDirectory()) continue;
                // Read to EOF for JarVerifier. Only JAR signing metadata may be unsigned.
                try (var in = jar.getInputStream(entry)) {
                    in.transferTo(OutputStream.nullOutputStream());
                }
                if (name.matches("(?i)META-INF/(MANIFEST\\.MF|[A-Z0-9_-]{1,8}\\.(SF|RSA|DSA|EC))")) continue;
                var signers = entry.getCodeSigners();
                require(signers != null && signers.length == 1, "Unsigned or multiply signed entry");
                var leaf = (X509Certificate)signers[0].getSignerCertPath().getCertificates().get(0);
                leaf.checkValidity();
                String actual = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(leaf.getEncoded()));
                require(approved.equalsIgnoreCase(actual), "Wrong upload certificate");
            }
        }
        require(names.containsAll(List.of("BundleConfig.pb", "base/manifest/AndroidManifest.xml",
                "base/assets/public/index.html", "base/dex/classes.dex")), "Incomplete Arbor base module");
    }

    static void checkManifest(byte[] xml, String expectedCode, String expectedName) throws Exception {
        var factory = DocumentBuilderFactory.newInstance();
        factory.setNamespaceAware(true);
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        var manifest = factory.newDocumentBuilder().parse(new ByteArrayInputStream(xml)).getDocumentElement();
        require(manifest.getTagName().equals("manifest") &&
                manifest.getAttribute("package").equals("com.arborparenting.app"), "Unexpected package");
        require(expectedCode.matches("[1-9][0-9]*") && expectedCode.equals(manifest.getAttributeNS(ANDROID, "versionCode"))
                && !expectedName.isBlank() && expectedName.equals(manifest.getAttributeNS(ANDROID, "versionName")),
                "Wrong release version");
        var apps = manifest.getElementsByTagName("application");
        require(apps.getLength() == 1, "Unexpected application count");
        var app = (Element)apps.item(0);
        for (String key : List.of("debuggable", "testOnly")) {
            require(!app.hasAttributeNS(ANDROID, key) || app.getAttributeNS(ANDROID, key).equals("false"),
                    "Debug or test build");
        }
        require(app.getAttributeNS(ANDROID, "allowBackup").equals("false"), "Backup policy changed");
    }

    static byte[] bundletool(Path tool, String action, Path file) throws Exception {
        var process = new ProcessBuilder(Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                "-jar", tool.toString(), action, "--bundle=" + file)
                .redirectError(ProcessBuilder.Redirect.DISCARD);
        if (action.equals("dump")) {
            process.command().add(4, "manifest");
            process.command().add("--module=base");
        }
        process.environment().clear();
        var child = process.start();
        byte[] result;
        try (var in = child.getInputStream()) { result = in.readAllBytes(); }
        require(child.waitFor() == 0, "bundletool rejected the bundle or could not run");
        return result;
    }

    static String digest(Path file) throws Exception {
        var sha = MessageDigest.getInstance("SHA-256");
        try (var in = new java.security.DigestInputStream(Files.newInputStream(file), sha)) {
            in.transferTo(OutputStream.nullOutputStream());
        }
        return HexFormat.of().formatHex(sha.digest());
    }

    public static void main(String[] args) throws Exception {
        require(args.length == 5, "Expected bundle.aab upload-certificate-SHA256 versionCode versionName trusted-bundletool.jar");
        Path file = Path.of(args[0]).toRealPath(), tool = Path.of(args[4]).toRealPath();
        require(file.toString().endsWith(".aab") && tool.toString().endsWith(".jar"), "Wrong file type");
        String initial = digest(file);
        verifySigners(file, args[1]);
        bundletool(tool, "validate", file);
        checkManifest(bundletool(tool, "dump", file), args[2], args[3]);
        require(initial.equals(digest(file)), "Bundle changed while checking");
        System.out.println("Verified local Arbor bundle SHA-256 " + initial + ". No upload.");
    }
}
