# iOS app (Capacitor)

Branch: `feat/ios-capacitor`. The iOS app is a Capacitor shell around the production
frontend build (`frontend/dist`). The native Xcode project lives in `frontend/ios/`.

## How it works

- The app serves the bundled web build from `capacitor://localhost`. There is no Vite dev
  server and no `/api` proxy, so the build needs an absolute backend URL in `VITE_API_URL`
  (HTTPS; the WebSocket URL is derived from it as `wss://`).
- The backend has to allow that origin: `CORS_ORIGIN` takes a comma-separated list, e.g.
  `https://vip.example.com,capacitor://localhost`.
- `Info.plist` has `NSMicrophoneUsageDescription`, so iOS asks for the microphone on
  first use.

## Build and run

From `frontend/`:

```
VITE_API_URL=https://<backend>/api npm run ios
```

This builds the web app, copies it into the iOS project (`cap sync ios`) and opens Xcode.
In Xcode, pick your team under Signing & Capabilities, then run on a simulator or device.
After any web change, rerun `npm run build && npx cap sync ios`.

For a backend on your laptop, run it behind an HTTPS tunnel and use the tunnel URL;
`localhost` on the phone is the phone itself.

## Checklist

- [x] Add Capacitor (`@capacitor/core`, `@capacitor/ios`, `@capacitor/cli`) and
      `capacitor.config.ts`
- [x] Add the iOS platform, microphone permission
- [x] Backend `CORS_ORIGIN` accepts several origins
- [x] Simulator build succeeds (`xcodebuild`, unsigned)
- [ ] Run on a real iPhone: microphone, audio playback (starts only from a tap; the mute
      switch can silence web audio), echo from the speaker into the mic
- [ ] Safe areas and phone layouts (notch, home indicator)
- [ ] App icon and splash screen
- [ ] Merge into `main`
