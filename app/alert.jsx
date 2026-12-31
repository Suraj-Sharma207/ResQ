import { useAudioPlayer } from "expo-audio";
import { LinearGradient } from "expo-linear-gradient";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  NativeModules,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from "react-native";
import BackgroundTimer from "react-native-background-timer";

import useLocation from "../hooks/useLocation";
import {
  LOCATION_UNAVAILABLE_TEXT,
  SMS_MODES,
  buildEmergencyMessage,
  clearLiveSession,
  getLastLocation,
  getLocalContacts,
  getSmsSettings,
  isValidCoordinate,
  saveLiveSession,
  saveSmsSettings,
} from "../services/storageService";
import { sendSMS } from "../services/smsService";

const COUNTDOWN_SECONDS = 30;
const REDIRECT_DELAY_MS = 3000;
const GPS_FETCH_TIMEOUT_MS = 4000;
const { CrashSensor } = NativeModules;

const setCrashAlertMode = (enabled) => {
  if (Platform.OS !== "android") return;
  if (typeof CrashSensor?.setCrashAlertMode !== "function") return;
  try {
    CrashSensor.setCrashAlertMode(enabled);
  } catch (err) {
    console.warn("Failed to toggle crash alert mode:", err);
  }
};

const getCurrentPositionWithTimeout = async (timeoutMs) => {
  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("GPS timeout")), timeoutMs);
  });

  try {
    return await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      timeoutPromise,
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

export default function Alert() {
  const [time, setTime] = useState(COUNTDOWN_SECONDS);
  const router = useRouter();

  const VIBRATION_PATTERN = [0, 500, 200, 500];
  const sirenPlayer = useAudioPlayer(require('../assets/siren.mp3'));

  const { coords } = useLocation(true);
  const [contacts, setContacts] = useState([]);
  const coordsRef = useRef(coords);
  const contactsRef = useRef(contacts);
  const deadlineRef = useRef(null);
  const hasSentRef = useRef(false);
  const keepLockScreenRef = useRef(false);
  const redirectTimerRef = useRef(null);
  const redirectUsesBgTimerRef = useRef(false);

  const clearRedirectTimer = useCallback(() => {
    if (redirectTimerRef.current == null) return;
    if (
      redirectUsesBgTimerRef.current &&
      typeof BackgroundTimer?.clearTimeout === "function"
    ) {
      BackgroundTimer.clearTimeout(redirectTimerRef.current);
    } else {
      clearTimeout(redirectTimerRef.current);
    }
    redirectTimerRef.current = null;
    redirectUsesBgTimerRef.current = false;
  }, []);

  useEffect(() => {
    coordsRef.current = coords;
  }, [coords]);

  useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);

  // Enable lock-screen alert flags while Alert screen is mounted;
  // keep them enabled only when auto-redirecting to Profile after SMS dispatch.
  useEffect(() => {
    setCrashAlertMode(true);
    return () => {
      if (!keepLockScreenRef.current) {
        setCrashAlertMode(false);
      }
    };
  }, []);

  // Fetch contacts locally while timer ticks.
  useEffect(() => {
    const fetchContacts = async () => {
      const localContacts = await getLocalContacts();
      setContacts(localContacts);
    };
    fetchContacts();
  }, []);

  const safeStopAlert = useCallback(() => {
    Vibration.cancel();
    try {
      sirenPlayer.pause();
    } catch {
      console.log("Player already released, safe to ignore.");
    }
  }, [sirenPlayer]);

  const resolveEmergencyLocation = useCallback(async () => {
    // 1. Live coords from useLocation(true)
    const live = coordsRef.current;
    if (live && isValidCoordinate(live.latitude, live.longitude)) {
      return `https://maps.google.com/?q=${live.latitude},${live.longitude}`;
    }

    // 2. Fresh Balanced GPS fix raced against a 4-second timeout
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status === "granted") {
        try {
          const current = await getCurrentPositionWithTimeout(GPS_FETCH_TIMEOUT_MS);
          const lat = current?.coords?.latitude;
          const lon = current?.coords?.longitude;
          if (isValidCoordinate(lat, lon)) {
            return `https://maps.google.com/?q=${lat},${lon}`;
          }
        } catch (gpsErr) {
          if (__DEV__) {
            console.warn("[Alert] Current GPS fetch timed out/failed:", gpsErr?.message || gpsErr);
          }
        }

        // 3. OS last-known position
        try {
          const lastKnown = await Location.getLastKnownPositionAsync();
          const lat = lastKnown?.coords?.latitude;
          const lon = lastKnown?.coords?.longitude;
          if (isValidCoordinate(lat, lon)) {
            return `Last known: https://maps.google.com/?q=${lat},${lon}`;
          }
        } catch (lastErr) {
          if (__DEV__) {
            console.warn("[Alert] getLastKnownPositionAsync failed:", lastErr?.message || lastErr);
          }
        }
      }
    } catch (permErr) {
      if (__DEV__) {
        console.warn("[Alert] Location permission check failed:", permErr?.message || permErr);
      }
    }

    // 4. Persisted AsyncStorage last valid fix
    const cached = await getLastLocation();
    if (cached && isValidCoordinate(cached.latitude, cached.longitude)) {
      return `Last known: https://maps.google.com/?q=${cached.latitude},${cached.longitude}`;
    }

    // 5. Fallback string
    return LOCATION_UNAVAILABLE_TEXT;
  }, []);

  const triggerEmergencySMS = useCallback(async () => {
    if (hasSentRef.current) return;
    hasSentRef.current = true;

    try {
      const [currentContacts, smsSettings] = await Promise.all([
        contactsRef.current.length > 0 ? contactsRef.current : getLocalContacts(),
        getSmsSettings(),
      ]);

      if (currentContacts.length > 0) {
        const phoneNumbers = currentContacts.map((c) => c.phone);
        const locationText = await resolveEmergencyLocation();
        const isLive = smsSettings.mode === SMS_MODES.LIVE;
        const message = buildEmergencyMessage({
          mode: smsSettings.mode,
          customText: isLive ? smsSettings.liveMessage : smsSettings.singleMessage,
          locationText,
          updateIndex: isLive ? 1 : undefined,
          maxUpdates: isLive ? smsSettings.maxUpdates : undefined,
        });

        if (__DEV__) {
          console.log(`[Alert] Sending Auto-SMS to ${phoneNumbers.length} emergency contact(s)`);
        }
        await sendSMS(phoneNumbers, message);

        if (isLive && smsSettings.maxUpdates > 1) {
          const now = Date.now();
          await saveLiveSession({
            active: true,
            sentCount: 1,
            maxUpdates: smsSettings.maxUpdates,
            intervalMinutes: smsSettings.intervalMinutes,
            lastSentAt: now,
            startedAt: now,
            contactCount: phoneNumbers.length,
          });
        } else {
          await clearLiveSession();
          if (isLive) {
            await saveSmsSettings({ ...smsSettings, mode: SMS_MODES.SINGLE });
          }
        }
      }
    } catch (err) {
      console.error("Failed to trigger emergency SMS:", err);
    } finally {
      clearRedirectTimer();
      const goToEmergency = () => {
        redirectTimerRef.current = null;
        redirectUsesBgTimerRef.current = false;
        safeStopAlert();
        keepLockScreenRef.current = true;
        router.replace("/emergency");
      };
      if (
        Platform.OS === "android" &&
        typeof BackgroundTimer?.setTimeout === "function"
      ) {
        redirectUsesBgTimerRef.current = true;
        redirectTimerRef.current = BackgroundTimer.setTimeout(
          goToEmergency,
          REDIRECT_DELAY_MS
        );
      } else {
        redirectUsesBgTimerRef.current = false;
        redirectTimerRef.current = setTimeout(goToEmergency, REDIRECT_DELAY_MS);
      }
    }
  }, [clearRedirectTimer, resolveEmergencyLocation, router, safeStopAlert]);

  // --- COUNTDOWN TIMER (wall-clock deadline so duplicate ticks can never speed it up) ---
  useEffect(() => {
    BackgroundTimer.stopBackgroundTimer();
    deadlineRef.current = Date.now() + COUNTDOWN_SECONDS * 1000;
    setTime(COUNTDOWN_SECONDS);

    BackgroundTimer.runBackgroundTimer(() => {
      if (deadlineRef.current == null) return;
      const remaining = Math.max(
        0,
        Math.ceil((deadlineRef.current - Date.now()) / 1000)
      );
      setTime(remaining);
    }, 500);

    return () => {
      BackgroundTimer.stopBackgroundTimer();
      deadlineRef.current = null;
      if (!keepLockScreenRef.current) {
        clearRedirectTimer();
      }
    };
  }, [clearRedirectTimer]);

  // --- TRIGGER SMS EXACTLY ONCE WHEN TIMER REACHES 0 ---
  useEffect(() => {
    if (time === 0 && !hasSentRef.current) {
      BackgroundTimer.stopBackgroundTimer();
      triggerEmergencySMS();
    }
  }, [time, triggerEmergencySMS]);

  // --- SIREN & VIBRATION LOGIC ---
  useEffect(() => {
    Vibration.vibrate(VIBRATION_PATTERN, true);
    sirenPlayer.loop = true;
    sirenPlayer.play();

    return () => {
      safeStopAlert();
    };
  }, []);

  // --- MANUAL STOP BUTTON ---
  const handleStopAlert = () => {
    hasSentRef.current = true;
    keepLockScreenRef.current = false;
    BackgroundTimer.stopBackgroundTimer();
    deadlineRef.current = null;
    clearRedirectTimer();
    safeStopAlert();
    setCrashAlertMode(false);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)/home");
    }
  };

  return (
    <View style={styles.container}>
      {/* Alert Card */}
      <LinearGradient colors={["#fd8e63", "#ff5f5f"]} style={styles.card}>
        <Text style={styles.title}>Are you safe?</Text>
        <Text style={styles.subtitle}>We detected unusual movement</Text>
        <Text style={styles.subtitle}>If you don’t respond,</Text>
        <Text style={styles.subtitle}>Help will be alerted automatically within</Text>

        {/* Timer */}
        <Text style={styles.timer}>{time}</Text>
      </LinearGradient>

      {/* Stop Button */}
      <TouchableOpacity style={styles.button} onPress={handleStopAlert}>
        <Text style={styles.buttonText}>Stop Alert</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#eaeaea",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  card: {
    width: "100%",
    height: "55%",
    borderBottomLeftRadius: 35,
    borderBottomRightRadius: 35,
    justifyContent: "center",
    padding: 25,
  },
  title: {
    fontSize: 44,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 10,
    marginTop: 60,
  },
  subtitle: {
    color: "#fff",
    fontSize: 18,
  },
  timer: {
    fontSize: 200,
    fontWeight: "bold",
    color: "#ffd6a5",
    textAlign: "center",
  },
  button: {
    marginTop: 40,
    backgroundColor: "#ff7a45",
    paddingVertical: 16,
    paddingHorizontal: 50,
    borderRadius: 12,
  },
  buttonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
});