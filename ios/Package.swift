// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "Bere",
    platforms: [.iOS(.v17)],
    products: [.library(name: "Bere", targets: ["Bere"])],
    targets: [.target(name: "Bere", swiftSettings: [.swiftLanguageMode(.v5)])]
)
