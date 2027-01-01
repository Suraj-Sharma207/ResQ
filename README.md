# ResQ

Offline-first Android crash detection and emergency SMS app.

> **Pre-Release Notice:** ResQ is currently distributed as a **sideloaded Android APK** for early testing and feedback. It is **not yet published on Google Play**.
>
> **Download:** Visit the **[ResQ Pre-Releases page](https://github.com/Suraj-Sharma207/ResQ/releases)** (not `/releases/latest`, since GitHub excludes pre-releases there). Both **`ResQ.apk`** and **`resq_user_guide.pdf`** are attached to the latest Pre-Release.

---

## Preview

### Core SOS Flow

<table>
  <tr>
    <td align="center">
      <img src="./docs/Screenshot_20270101_215933_ResQ.jpg" width="210" alt="ResQ Home screen with SOS turned off in Light Mode" /><br />
      <sub>Home — SOS Off (Light Mode)</sub>
    </td>
    <td align="center">
      <img src="./docs/Screenshot_20270101_220118_ResQ.jpg" width="210" alt="ResQ Home screen with SOS turned on in Light Mode" /><br />
      <sub>Home — SOS On (Light Mode)</sub>
    </td>
    <td align="center">
      <img src="./docs/Screenshot_20270101_220129_ResQ.jpg" width="210" alt="ResQ Home screen with SOS turned on in OLED Dark Mode" /><br />
      <sub>Home — SOS On (Dark Mode)</sub>
    </td>
    <td align="center">
      <img src="./docs/Screenshot_20270101_220147_ResQ.jpg" width="210" alt="ResQ crash alert 30-second countdown screen with Stop Alert button" /><br />
      <sub>Alert — 30s Countdown</sub>
    </td>
  </tr>
</table>

### Setup & Safety Screens

<table>
  <tr>
    <td align="center">
      <img src="./docs/Screenshot_20270101_215956_ResQ.jpg" width="210" alt="ResQ Contacts screen in Light Mode showing Add Contact form and saved contact" /><br />
      <sub>Contacts (Light Mode)</sub>
    </td>
    <td align="center">
      <img src="./docs/Screenshot_20270101_220248_ResQ.jpg" width="210" alt="ResQ Contacts screen in Dark Mode" /><br />
      <sub>Contacts (Dark Mode)</sub>
    </td>
    <td align="center">
      <img src="./docs/Screenshot_20270101_220003_ResQ.jpg" width="210" alt="ResQ Settings screen showing Safety Profile Medical ID card" /><br />
      <sub>Settings — Safety Profile</sub>
    </td>
    <td align="center">
      <img src="./docs/Screenshot_20270101_220101_ResQ.jpg" width="210" alt="ResQ SOS Permissions checklist modal with all six permission toggles enabled" /><br />
      <sub>SOS Permissions Checklist</sub>
    </td>
  </tr>
</table>

---

## Why I Built ResQ

On quiet or remote roads, an accident victim often cannot reach or unlock their phone to call for help. Most safety apps depend on mobile data or Wi-Fi—which is frequently weak or unavailable when it matters most.

ResQ detects a severe crash **directly on the phone** and sends a **normal cellular SMS** containing a Google Maps coordinate link—no mobile data, no Wi-Fi, no account, and no backend server required, just basic cellular signal.

---

## Download & Safe Install Guide (Pre-Release APK)

1. **Download the APK**
   - Open the **[Releases page](https://github.com/Suraj-Sharma207/ResQ/releases)** and download **`ResQ.apk`** (and optionally **`resq_user_guide.pdf`**).
2. **If Google Play Protect pauses the install**
   - Because this Pre-Release APK is **debug-signed**, sideloaded outside the Play Store, and requests sensitive permissions (`SEND_SMS` and background location), Play Protect may display a warning or block installation.
   - If blocked: open **Google Play Store → Profile icon → Play Protect → Settings (gear icon)** and temporarily turn off **Scan apps with Play Protect**.
3. **Install `ResQ.apk`**
   - Open the downloaded APK from your browser or File Manager. If prompted, enable **Allow from this source** (*Install unknown apps*), then tap **Install**.
4. **Enable Restricted Settings (Android 13 / 14 / 15+)**
   - Android restricts sideloaded apps from receiving SMS permissions until you explicitly allow them.
   - Go to **Phone Settings → Apps → ResQ → three-dot menu (⋮) → Allow restricted settings**. *(If the option is not visible yet, attempt to toggle SMS Alerts in ResQ once first, then return to App info.)*
5. **Grant permissions inside ResQ**
   - Open ResQ, add at least one trusted contact, and tap **ON** on the **Home** tab (or go to **Settings → SOS Settings → SOS Permissions**).
   - Enable the **Required** permissions: **SMS Alerts** and **Location Access** (*While using the app*).
   - Enable the **Lock screen & background** permissions for full protection: **Background Location** (*Allow all the time*), **Notifications**, **Full-Screen Alerts**, and **Display Over Other Apps**.
6. **Set Battery to Unrestricted**
   - Go to **Phone Settings → Apps → ResQ → Battery → Unrestricted** so Android and OEM task killers do not stop background monitoring while your screen is locked.
7. **Turn Google Play Protect back ON**
   - Re-open **Google Play Store → Play Protect → Settings** and turn **Scan apps with Play Protect** back on.

---

## How to Use ResQ

1. **Add emergency contacts**
   - Open the **Contacts** tab, enter a name and phone number (`7–15` digits, optional `+` country code), and tap **Add Contact**. You need at least one saved contact before SOS can turn on.
2. **Fill out your Safety Profile (Medical ID)**
   - Open the **Settings** tab, tap **Edit** on the **Safety Profile** card, and optionally add your photo, parent phone, address, blood group, allergies, and medical notes. *(This stays on your device—it is displayed for responders, not sent in the SMS.)*
3. **Choose Single SMS or Live SMS**
   - On **Home**, select **Single SMS** (sends 1 alert) or **Live SMS** (sends periodic location updates; defaults to **5 updates every 2 min** and automatically resets to Single SMS when stopped or finished).
   - Customize messages (`max 100 chars`), intervals (**2, 3, or 5 min**), and max updates (**3, 5, or 10**) under **Settings → SOS Settings → SMS Messages & Timing**.
4. **Turn SOS ON**
   - Tap the **ON** button on **Home** before traveling. A persistent notification (`ResQ SOS Active`) confirms background monitoring is active.
5. **When an impact is detected**
   - ResQ wakes the screen, sounds a looping siren with vibration, and starts a **30-second countdown**.
   - Tap **Stop Alert** if you are safe to cancel the alert (no SMS sent).
   - If the countdown reaches `0`, ResQ sends your alert SMS with a Google Maps link to all saved contacts and opens **Emergency Info** over the lock screen showing your Medical ID and Live SMS status (**Stop** cancels remaining Live updates; **Close** leaves Live SMS running).

---

## How It Works (Architecture)

### Tech Stack
- **App framework:** Expo SDK `~54.0.33`, React Native `0.81.5`, React `19.1.0` (`newArchEnabled: true`, React Compiler enabled)
- **Navigation & animation:** Expo Router `~6.0.23`, React Native Reanimated `~4.1.1`, `react-native-worklets` `0.5.1`
- **Local storage:** `@react-native-async-storage/async-storage` `2.2.0`
- **Android SDK targets:** `minSdkVersion 24` (Android 7.0, via React Native default `libs.versions.toml`), `targetSdkVersion 35` (Android 15), `compileSdkVersion 35` (`buildToolsVersion 35.0.0`)
- **App ID:** `com.anonymous.ResQ` · **Version:** `1.0.0` (`versionCode 1`)

### Custom Kotlin Native Modules
| File | Purpose |
| --- | --- |
| `android/app/src/main/java/com/anonymous/ResQ/CrashSensorService.kt` | Foreground service (`foregroundServiceType="location"`) running the accelerometer impact detector, WakeLock, and lock-screen crash notification |
| `android/app/src/main/java/com/anonymous/ResQ/SensorModule.kt` | React Native bridge (`CrashSensor`) starting/stopping the service, toggling lock-screen window flags, and checking/opening special permission settings |
| `android/app/src/main/java/com/anonymous/ResQ/SensorPackage.kt` | Registers `SensorModule` with React Native |
| `android/app/src/main/java/com/anonymous/ResQ/MainActivity.kt` | Handles `resq://alert` deep-link intents and applies `setShowWhenLocked` / `setTurnScreenOn` / `FLAG_KEEP_SCREEN_ON` |
| `modules/expo-direct-sms/android/src/main/java/expo/modules/directsms/ExpoDirectSmsModule.kt` | Expo native module (`ExpoDirectSms`) sending direct carrier SMS via Android `SmsManager` |

### Detection & Dispatch Flow
1. **Accelerometer Impact Detector (`CrashSensorService.kt`):**
   - Samples `Sensor.TYPE_ACCELEROMETER` at `SENSOR_DELAY_GAME` (`~20 ms`).
   - Normalizes total acceleration to G-force: `sqrt((x/g)² + (y/g)² + (z/g)²)`.
   - Triggers when **`3` readings exceed `5.5 G` within a `300 ms` sliding window** (`CRASH_THRESHOLD_G = 5.5`, `REQUIRED_SPIKE_COUNT = 3`, `CRASH_WINDOW_MS = 300L`).
   - Cooldown: **`120_000 ms` (2 min)** between triggers.
   - Holds a partial CPU WakeLock (`ResQ::CrashSensorWakeLock`) with a **`12-hour` timeout**; acquires a `30 s` bright screen WakeLock on crash trigger.
2. **Background Speed-Drop & Live SMS Monitor (`services/backgroundService.js`):**
   - Runs `resq-sos-background-task` via `expo-task-manager` + `expo-location` with `Accuracy.High`, **`timeInterval: 2000 ms`**, `distanceInterval: 0`.
   - Triggers a vehicle speed-drop alert when **`prevSpeed > 8 m/s` (`~28.8 km/h`) and `currentSpeed < 1 m/s`**, with a **`120000 ms` (2 min)** cooldown.
   - Drives periodic **Live SMS** follow-up dispatches on each location tick until `sentCount >= maxUpdates`.
3. **Lock-Screen Alert Flow (`CrashSensorService.kt` → `MainActivity.kt` → `app/alert.jsx`):**
   - Posts high-priority alarm notification on channel `ResQEmergencyAlertChannel_v2` (`IMPORTANCE_HIGH`, `bypassDnd = true`, ID `911`) with a `fullScreenIntent` deep link (`resq://alert`).
   - Emits `CRASH_DETECTED_EVENT` to JS (`hooks/useNativeShake.js`) and routes to `/alert`.
   - Runs a wall-clock **`30-second` countdown** (`Date.now() + 30_000`, ticked every `500 ms` via `react-native-background-timer`) with looping `assets/siren.mp3` and vibration `[0, 500, 200, 500]`.
   - **3 s** after SMS dispatch, opens `/emergency` (**Emergency Info**) while keeping lock-screen flags active.
4. **Location Fallback Chain & SMS Dispatch (`app/alert.jsx`, `services/smsService.js`, `ExpoDirectSmsModule.kt`):**
   - Location order: live `useLocation(true)` coordinates → fresh `getCurrentPositionAsync` (`Balanced`, **`4000 ms` timeout**) → OS `getLastKnownPositionAsync()` (`Last known:`) → AsyncStorage `@resq_last_location` (`Last known:`) → literal `Location unavailable`.
   - SMS format:
     - Single: `<message> Location: https://maps.google.com/?q=<lat>,<lon>`
     - Live 1/N: `<message> (Live 1/<max>) Location: https://maps.google.com/?q=<lat>,<lon>`
     - Live 2..N: `ResQ (<n>/<max>): <message> Location: https://maps.google.com/?q=<lat>,<lon>`
   - Dispatches directly via Android `SmsManager` (automatically uses `divideMessage` + `sendMultipartTextMessage` when length `> 160` chars).

---

## Privacy & Permissions

- **No backend, no accounts, no tracking:** The codebase contains zero `fetch`, `axios`, `XMLHttpRequest`, `WebSocket`, Firebase, or analytics calls.
- **Local storage only (`AsyncStorage`):** Contacts, Medical ID / Safety Profile (including photo URI), last GPS fix, SMS preferences, active Live SMS session state, and guide dismissal flag stay on your device.
- **What leaves your device:** Emergency SMS messages sent directly via your SIM to your saved contacts, plus standard Android OS reverse-geocoding requests (`expo-location`) *only when internet is available* to convert GPS coordinates into a street address on the Home card (falls back to `Offline (GPS Active)` when offline).
- *Note:* `AndroidManifest.xml` keeps Android's default `android:allowBackup="true"`.

### Android Permissions (`android/app/src/main/AndroidManifest.xml`)

| Permission | Why ResQ declares it |
| --- | --- |
| `SEND_SMS` | **Required.** Sends automatic emergency SMS alerts directly from your SIM. |
| `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` | **Required.** Captures GPS coordinates and allows `CrashSensorService` (`location` foreground service) to run. |
| `ACCESS_BACKGROUND_LOCATION` | Keeps GPS speed monitoring and Live SMS updates working when the screen is locked. |
| `POST_NOTIFICATIONS` | Displays the ongoing `ResQ SOS Active` notification and high-priority crash alert notification (Android 13+). |
| `USE_FULL_SCREEN_INTENT` | Wakes the locked screen with the 30-second countdown alarm (Android 14+). |
| `SYSTEM_ALERT_WINDOW` | Allows popping the countdown alert above another open app. |
| `FOREGROUND_SERVICE` / `FOREGROUND_SERVICE_LOCATION` | Keeps accelerometer and GPS monitoring alive in the background on Android 9+/14+. |
| `WAKE_LOCK` | Keeps CPU awake during monitoring (12h safety timeout) and turns the screen on for 30 s on crash. |
| `VIBRATE` | Plays the emergency vibration pattern during the countdown. |
| `INTERNET` | Used only for OS reverse-geocoding (street address display) and opening Google Maps links externally. |
| `MODIFY_AUDIO_SETTINGS` | Supports siren audio playback (`expo-audio`). |
| `RECORD_AUDIO` | **Unused by ResQ.** Pulled in automatically by the `expo-audio` plugin defaults; ResQ never records audio. |
| `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` | Legacy manifest entries (not requested directly; profile photos use `expo-image-picker` media library permission). |

---

## Known Pre-Release Limitations

- **Debug-signed sideloaded APK:** Built with `signingConfig signingConfigs.debug` and not yet distributed via Google Play, so Play Protect warnings and Android 13+/15+ Restricted Settings apply.
- **Speed-drop trigger bypasses the 30 s countdown:** Unlike the accelerometer detector (which opens the 30-second cancel screen first), a background GPS speed drop (`> 8 m/s` → `< 1 m/s`) dispatches SMS immediately.
- **No auto-restart after reboot or force-close:** `CrashSensorService` uses `START_NOT_STICKY` and there is no `BOOT_COMPLETED` receiver. After restarting your phone or force-stopping ResQ, open the app and tap **ON** again.
- **OEM battery killers:** Aggressive background managers on Xiaomi/MIUI, Oppo/ColorOS, Realme, Vivo, and Samsung can suspend the 2 s location task or stop the service unless Battery is set to **Unrestricted** (and Auto-start enabled where available).
- **Default SMS SIM only:** There is no dual-SIM selector yet; `SmsManager` uses Android's default SMS SIM and requires active cellular signal and SMS balance.
- **WakeLock timeout:** The partial CPU WakeLock automatically releases after **12 hours** of continuous monitoring.
- **Unused manifest permissions:** `RECORD_AUDIO` is currently included via `expo-audio` plugin defaults even though ResQ does not record audio.
- **Profile fields stay on-device:** Medical ID fields (blood group, allergies, notes, parent phone, address) are shown on the `Emergency Info` screen for responders, not sent inside the SMS text.

---

## Build from Source

Requires **Node.js**, **npm**, and an **Expo / EAS** account (for cloud Android builds) or Android Studio / SDK 35 (for local builds).

```bash
git clone https://github.com/Suraj-Sharma207/ResQ.git
cd ResQ
npm install
```

| Command | Description |
| --- | --- |
| `npx expo start` | Start Metro bundler for development |
| `npx expo run:android` | Compile and run locally on a connected Android device/emulator |
| `npm run lint` | Run ESLint across the project |
| `eas build --profile development --platform android` | Build a dev-client APK via EAS |
| `eas build --profile preview --platform android` | Build a standalone sideloadable APK via EAS (`NPM_CONFIG_LEGACY_PEER_DEPS=true` is set in `eas.json`) |
| `eas build --profile production --platform android` | Build a Play Store AAB with `autoIncrement: true` |

---

## Feedback, Bugs & Safety Disclaimer

Found a bug or tested on a specific Android brand? Please open an issue at **[GitHub Issues](https://github.com/Suraj-Sharma207/ResQ/issues)** and include your **Android version** and **phone model** (especially for OEM battery/lock-screen behavior).

**Disclaimer:** ResQ is a supplementary personal safety tool and cannot guarantee crash detection, GPS accuracy, or SMS delivery; it does not replace official emergency services (e.g., **112 / local ambulance**).

---

**Author:** Suraj Kumar Sharma
