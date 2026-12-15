fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        build_touch_id();
    }
    tauri_build::build()
}

/// Compile le petit module Swift (Touch ID) en bibliothèque statique pour l'architecture visée.
fn build_touch_id() {
    use std::process::Command;
    println!("cargo:rerun-if-changed=swift/touchid.swift");
    let out = std::env::var("OUT_DIR").unwrap();
    let arch = match std::env::var("CARGO_CFG_TARGET_ARCH").unwrap().as_str() {
        "aarch64" => "arm64",
        _ => "x86_64",
    };
    let status = Command::new("xcrun")
        .args(["--sdk", "macosx", "swiftc", "-O", "-parse-as-library", "-emit-library", "-static"])
        .args(["-module-name", "TouchId", "-target", &format!("{arch}-apple-macosx11.0")])
        .arg("swift/touchid.swift")
        .args(["-o", &format!("{out}/libtouchid.a")])
        .status()
        .expect("swiftc introuvable");
    assert!(status.success(), "compilation de swift/touchid.swift impossible");
    println!("cargo:rustc-link-search=native={out}");
    println!("cargo:rustc-link-lib=static=touchid");
    // Bibliothèques Swift fournies par macOS
    println!("cargo:rustc-link-search=native=/usr/lib/swift");
    let sdk = Command::new("xcrun").args(["--sdk", "macosx", "--show-sdk-path"]).output().expect("SDK macOS introuvable");
    println!("cargo:rustc-link-search=native={}/usr/lib/swift", String::from_utf8_lossy(&sdk.stdout).trim());
    let tool = Command::new("xcrun").args(["--find", "swiftc"]).output().expect("swiftc introuvable");
    let tool = String::from_utf8_lossy(&tool.stdout).trim().replace("/bin/swiftc", "/lib/swift/macosx");
    println!("cargo:rustc-link-search=native={tool}");
    for f in ["CryptoKit", "LocalAuthentication", "Security", "Foundation"] {
        println!("cargo:rustc-link-lib=framework={f}");
    }
}
