// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "Displave",
    platforms: [.macOS(.v13)],
    products: [.executable(name: "Displave", targets: ["Displave"])],
    targets: [.executableTarget(name: "Displave")]
)
