# BVTech Arcade for Android

This Android application combines a native game library, saved games, and **Circuit Bloom**, a fully offline puzzle. The handset library also opens 32 BVTech skill games and Volt Rush over HTTPS in Android System WebView. Those online games run the deployed web builds. The app has no checkout, advertising SDK, sign-in flow, gambling pages or token economy.

## Build from source

Use JDK 17 or 21, [Gradle 8.13](https://gradle.org/releases/), Android SDK Platform 36, Build Tools 35.0.0 and Platform Tools. Set `ANDROID_HOME` to the SDK location. Use an installed Gradle 8.13 distribution for this standalone project. The project pins [Android Gradle Plugin 8.13.2](https://developer.android.com/build/releases/agp-8-13-0-release-notes). It does not require Node, web build artifacts or a production credential.

Run from this directory.

```sh
gradle :app:testReleaseUnitTest :app:lintRelease :app:assembleRelease :app:bundleRelease
```

Release builds are **unsigned**. Check `app/build/outputs/apk/release/app-release-unsigned.apk` and `app/build/outputs/bundle/release/app-release.aab`. Neither is ready for direct installation. For development on a connected test phone, use Android Studio's Run action or `gradle :app:installDebug` with the local Android development environment. Keep signing credentials outside the repository.

## Play

- Circuit Bloom starts with a board that is one move from completion. Tap any cell to switch it and the adjacent cells above, below, left and right. Light every cell, then advance. The stage, unfinished board and move count stay on this installation. The Hint button identifies one valid step.
- Save a game with the star. The Saved tab filters the library. Back returns to the list, then clears the current filter, then closes the app.
- Online games require an up-to-date Android System WebView and an internet connection. Browser saves are separate from Chrome and portal logins. The native library remembers the last selected game. A process restart can lose an unfinished online round if the individual game does not persist its own state.
- Only each game's fixed, first-party entry URL is eligible for top-level navigation. The app filters asset requests, rejects new windows, external intents, downloads, cleartext and file access, and exposes no JavaScript bridge. It does not offer WebView access to the general website. Links back to the arcade return to the native selector. Volt Connect 4 supports computer and local play here. Online room creation is outside the allowlist.
- Web games may contact BVTech for game files, anonymous arcade presence and live scores. A web session can send normal connection metadata, including the client IP and user agent, and game-specific network play may exchange session data. The app blocks the public score submission endpoint and has no public tag editor. Review all served game content and data disclosures before distribution.

## Android Auto

Use only while parked. The manifest declares a game and the Android Auto parked launcher. Android Auto on supported phones running Android 15 or later controls availability and exits when it detects movement. There is no driving-mode service, distraction-optimized activity, or bypass. This project targets phone projection. It does not declare Android Automotive OS support.

The parked launcher category and non-default displays select a smaller 12-game library. A restored or saved game is checked again before opening. The app mutes, hides and pauses a WebView when leaving the foreground. On providers without guaranteed WebView audio muting, it closes the web player. Resuming requires a deliberate tap. The native puzzle has no audio or background tasks.

[Android Auto parked apps](https://developer.android.com/training/cars/parked/auto) · [Games for cars](https://developer.android.com/training/cars/parked/games) · [Vehicle and installation restrictions](https://developer.android.com/training/cars/platforms/android-auto) · [Car quality checklist](https://developer.android.com/docs/quality-guidelines/car-app-quality)

## Validation before distribution

1. Run the Gradle checks above. Unit tests cover the approved library, projection exclusions, navigation and asset rules, puzzle boundaries and a thousand solvable stages.
2. On a test phone, check touch, keyboard navigation, screen rotation, text scaling, relaunch, WebView interruption, secure connection failures and offline play. Confirm that game links cannot open casino, account or general browsing pages.
3. With the [Desktop Head Unit](https://developer.android.com/training/cars/testing/dhu) and Android 15 or later, test the canonical 800 × 480, wide, and portrait profiles. Inspect touch targets, clipping, bars, focus, orientation, and gameplay on each title. Test the simulated transition out of park and confirm immediate exit, no continued audio, and no relaunch until parked.
4. Physical Android Auto operation requires an eligible trusted store installation. Use the [official distribution process](https://developer.android.com/training/cars/distribute) with the owner's signing and store account after testing. Building locally does not grant vehicle availability, Play approval or store distribution.
