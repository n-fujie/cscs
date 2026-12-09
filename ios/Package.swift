// swift-tools-version:5.9
// Host tests: the platform-neutral core of the iOS app (engine bridge, records, hashing, server client) built
// for macOS and tested with the same test files as the Xcode test target. Run: cd ios && swift test
// The app itself is built from CSCS.xcodeproj (XcodeGen: project.yml).
import PackageDescription

let package = Package(
    name: "CSCSCore",
    defaultLocalization: "en",
    platforms: [.macOS(.v14)],
    targets: [
        .target(
            name: "CSCSCore",
            path: "CSCS",
            sources: [
                "Engine/Engine.swift", "Engine/Modules.swift", "Engine/Resources.swift",
                "Records/RecordStore.swift", "Records/RecordExport.swift", "Connection/ServerClient.swift",
            ],
            resources: [.copy("Resources/CSCSEngine.js"), .copy("Resources/Modules.json")]
        ),
        .testTarget(name: "CSCSCoreTests", dependencies: ["CSCSCore"], path: "CSCSTests", resources: [.copy("Fixtures")]),
    ]
)
