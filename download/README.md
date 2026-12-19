# WorkGo 移动端安装包

应用指向：https://work.qichen.ink

| 文件 | 说明 |
| --- | --- |
| WorkGo-1.0.0-android.apk | Android 安装包（已签名，可直接安装） |
| WorkGo-1.0.0-ios-unsigned.ipa | iOS 未签名包，需自行重签名后安装 |
| workgo-release.keystore | Android 签名密钥，以后发版需要保留，密码 workgo2026 |
| app-icon-512.png | 应用图标 |

## Android
- 包名：ink.qichen.workgo，应用名：WorkGo
- 最低 Android 8.0（API 26），targetSdk 37
- 签名密钥别名 workgo，密码 workgo2026

## iOS
IPA 不含苹果签名，无法直接在 iPhone 上安装，需要用 Xcode 或 Apple 开发者证书重新签名。
