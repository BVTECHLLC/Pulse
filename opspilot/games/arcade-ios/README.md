# BVTech Arcade for iPhone and iPad

The SwiftUI library offers search, favorites, genre filters and an offline puzzle, **Orbit Lock**. Its online catalog includes 32 BVTech skill games and Volt Rush. Online games load the current BVTech releases using a dedicated WKWebView. The selector works in portrait and landscape on iOS and iPadOS 16 or later.

## Build on a Mac

Use Xcode 16 or later and [XcodeGen](https://github.com/yonaskolb/XcodeGen). The app has no third-party Swift dependencies. From this directory, generate the project and list installed simulators.

```sh
xcodegen generate --spec project.yml
xcrun simctl list devices available
open BVArcade.xcodeproj
```

Select the BVArcade scheme and an installed iPhone simulator. Use Product → Test to run the XCTest suite, followed by Product → Run to try the library. Repeat for an iPad. For command-line builds, replace the simulator name below with any name shown by the list command.

```sh
xcodebuild -project BVArcade.xcodeproj -scheme BVArcade \
  -destination 'platform=iOS Simulator,name=iPhone 16' test
```

Generated projects and derived build files are ignored. To run on an actual device, select the appropriate signing team in Xcode and verify the bundle identifier. Review signing, privacy disclosures, served web content and App Store requirements before distributing a build. This source includes no signing certificates or store credentials.

## Play and verify

- In Orbit Lock, use the numbered arrows to move each moon to the top. Each move also turns the next smaller ring. Even-numbered stages turn that ring in the opposite direction. The fourth ring appears at stage five. Hints and undo are unlimited. Verify that progress survives relaunch in airplane mode.
- In the library, search for a game, save it with the heart, reopen the app and check Favorites. Try large text, VoiceOver, reduced motion, landscape and iPad multitasking.
- Test an online game over Wi-Fi, then interrupt it by switching apps. Returning requires a tap to resume media. A live multiplayer race may continue while the app is away. If WebKit terminates a game, the app offers to reopen it. Unsaved rounds may be lost.
- Check Volt Rush steering, its multiplayer socket, the garage and the spectator controls with a second device. Try a daily course, a sound-based game and local Volt Connect 4. External links and public score publishing are restricted in this app. Use the website for the full arcade and global score sharing.
- The app keeps favorites, offline puzzle progress and browser storage on this installation. It does not sync game data from Safari. Online games need an internet connection. BVTech hosts can receive normal network metadata and gameplay requests, including multiplayer sessions and presence. Verify actual network behavior against app privacy disclosures before release.

This is an iPhone and iPad target. It does not include a CarPlay app.
