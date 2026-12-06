// swift-tools-version:6.0
import PackageDescription

let package = Package(
    name: "WebUI",
    products: [
        .library(name: "WebUI", targets: ["WebUI"]),
        .executable(name: "Demo", targets: ["Demo"]),
    ],
    dependencies: [
        .package(url: "https://github.com/swiftwasm/JavaScriptKit.git", from: "0.26.0"),
    ],
    targets: [
        // Pure Swift: view graph, state, reconciliation. No JS, no Foundation.
        // Runs natively too, so it can be unit-tested with `swift test`.
        .target(name: "WebUICore"),
        // DOM backend + App/Scene entry point. Re-exports WebUICore.
        .target(
            name: "WebUI",
            dependencies: [
                "WebUICore",
                .product(name: "JavaScriptKit", package: "JavaScriptKit"),
            ]
        ),
        .executableTarget(name: "Demo", dependencies: ["WebUI"]),
        .testTarget(name: "WebUICoreTests", dependencies: ["WebUICore"]),
    ],
    swiftLanguageModes: [.v5]
)
