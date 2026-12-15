import CryptoKit
import Foundation
import LocalAuthentication

// Clé de signature créée dans la Secure Enclave du Mac, utilisable seulement avec l'empreinte.
// La clé privée ne sort jamais de la puce : `blob` est illisible ailleurs que sur ce Mac.
// Réponses : "ok:..." ou "err:..." (chaîne à libérer avec tt_free).

private func reply(_ s: String) -> UnsafeMutablePointer<CChar>? { strdup(s) }

@_cdecl("tt_free")
public func ttFree(_ p: UnsafeMutablePointer<CChar>?) { free(p) }

@_cdecl("tt_touchid_available")
public func ttAvailable() -> Bool {
    SecureEnclave.isAvailable && LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
}

@_cdecl("tt_touchid_create")
public func ttCreate() -> UnsafeMutablePointer<CChar>? {
    var error: Unmanaged<CFError>?
    // biometryCurrentSet : ajouter une empreinte sur le Mac invalide la clé
    guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, [.privateKeyUsage, .biometryCurrentSet], &error) else { return reply("err:access") }
    do {
        let key = try SecureEnclave.P256.Signing.PrivateKey(accessControl: access)
        return reply("ok:\(key.dataRepresentation.base64EncodedString()):\(key.publicKey.x963Representation.base64EncodedString())")
    } catch { return reply("err:create") }
}

@_cdecl("tt_touchid_sign")
public func ttSign(_ blob: UnsafePointer<CChar>, _ message: UnsafePointer<CChar>, _ reason: UnsafePointer<CChar>) -> UnsafeMutablePointer<CChar>? {
    guard let data = Data(base64Encoded: String(cString: blob)) else { return reply("err:blob") }
    let context = LAContext()
    context.localizedReason = String(cString: reason)
    do {
        let key = try SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: data, authenticationContext: context)
        let signature = try key.signature(for: Data(String(cString: message).utf8))
        return reply("ok:\(signature.derRepresentation.base64EncodedString())")
    } catch { return reply("err:sign") }
}
