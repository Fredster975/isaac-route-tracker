// swift-tools-version:6.0
import PackageDescription

let package = Package(
    name: "WallTimeStats",
    platforms: [.macOS(.v15)],
    targets: [
        .executableTarget(name: "WallTimeStats", path: "Sources/WallTimeStats")
    ]
)
