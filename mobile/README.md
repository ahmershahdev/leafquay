# Leafquay for Android and iOS

This Flutter client shares the web store's Node service, catalog, sessions, cart, saved books and orders. The server must be running. A separate mobile installation starts with a guest session. Sign in with the same email on web and mobile to share account data. Development verification codes are in the server's local mailbox.

Use Flutter 3.50.4 and Dart 3.14.4. This workspace has a local SDK under .local/flutter. From the mobile directory with Flutter on PATH run the following commands.

```sh
flutter pub get
flutter test --coverage --branch-coverage --concurrency=1
flutter analyze
flutter run --dart-define=STORE_ORIGIN=http://10.0.2.2:3000
```

The last command targets the standard Android emulator using its alias for host loopback. For a physical Android device use adb reverse tcp:3000 tcp:3000 and set STORE_ORIGIN to http://127.0.0.1:3000 in a debug build. For iOS builds use macOS, Xcode and a reachable HTTPS server. Configure platform signing and keychain capabilities for distribution. Use only an HTTPS origin in a release build. Never pass credentials as compile-time settings.

Use the refresh control or pull down after reconnecting. The secure storage plugin holds the session and last catalog, bag and wishlist data. Cover downloads need connectivity. Checkout always goes through the server and uses a request key. Refresh after a network interruption to check whether an order was accepted.

The client includes profile and email changes, written reviews, receipts, returns, inventory, fulfillment, moderation and administrator controls. Use the local arithmetic challenge for Flutter development. Google widget verification is a web flow.

The tests run without a phone. Install the Node dependencies in the repository root first. The service test starts Node on loopback port 3396 with a temporary database. It exercises the actual Dart HTTP client with simulated secure storage. From the repository root run `node scripts/mobile-coverage.js` after the coverage command. Platform storage, the native file picker, launcher assets and device networking still require platform tests.
