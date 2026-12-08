import Foundation

/// Bundled resources (the engine script and the module catalogue). In the app they are in the main bundle;
/// in the macOS host tests (ios/Package.swift) they are in the package's resource bundle.
enum CSCSResources {
    static func url(_ name: String, _ ext: String) -> URL? {
        if let u = Bundle.main.url(forResource: name, withExtension: ext) { return u }
        #if SWIFT_PACKAGE
        return Bundle.module.url(forResource: name, withExtension: ext)
        #else
        return nil
        #endif
    }
}
