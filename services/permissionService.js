import * as Location from "expo-location";
import { Linking, NativeModules, PermissionsAndroid, Platform } from "react-native";

export const SOS_PERMISSION_ITEMS = [
  {
    key: "sms",
    title: "SMS Alerts",
    description: "Send emergency SMS automatically to your saved contacts.",
    icon: "chatbox-ellipses-outline",
    required: true,
    type: "runtime",
  },
  {
    key: "locationForeground",
    title: "Location Access",
    description: "Attach your GPS coordinates and run crash monitoring.",
    icon: "location-outline",
    required: true,
    type: "runtime",
  },
  {
    key: "locationBackground",
    title: "Background Location",
    description: "Track speed when locked. Choose 'Allow all the time'.",
    icon: "navigate-circle-outline",
    required: false,
    type: "runtime",
  },
  {
    key: "notifications",
    title: "Notifications",
    description: "Show active SOS status and emergency alerts.",
    icon: "notifications-outline",
    required: false,
    type: "runtime",
  },
  {
    key: "fullScreenIntent",
    title: "Full-Screen Alerts",
    description: "Wake the lock screen with the crash countdown.",
    icon: "phone-portrait-outline",
    required: false,
    type: "special",
  },
  {
    key: "overlay",
    title: "Display Over Other Apps",
    description: "Pop up the countdown while using another app.",
    icon: "layers-outline",
    required: false,
    type: "special",
  },
];

const checkAndroidRuntimePermission = async (permission) => {
  if (Platform.OS !== "android" || !permission) return true;
  try {
    return Boolean(await PermissionsAndroid.check(permission));
  } catch (err) {
    console.warn("Permission check failed:", err);
    return false;
  }
};

export const checkSMSPermission = async () => {
  if (Platform.OS !== "android" || !PermissionsAndroid) return true;
  return checkAndroidRuntimePermission(PermissionsAndroid.PERMISSIONS?.SEND_SMS);
};

export const checkNotificationPermission = async () => {
  if (Platform.OS !== "android" || Platform.Version < 33 || !PermissionsAndroid) {
    return true;
  }
  return checkAndroidRuntimePermission(
    PermissionsAndroid.PERMISSIONS?.POST_NOTIFICATIONS
  );
};

export const checkForegroundLocationPermission = async () => {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    return status === "granted";
  } catch (err) {
    console.warn("Foreground location check failed:", err);
    return false;
  }
};

export const checkBackgroundLocationPermission = async () => {
  if (Platform.OS === "android" && Platform.Version < 29) {
    return checkForegroundLocationPermission();
  }
  try {
    const { status } = await Location.getBackgroundPermissionsAsync();
    return status === "granted";
  } catch (err) {
    console.warn("Background location check failed:", err);
    return false;
  }
};

export const checkFullScreenIntentPermission = async () => {
  if (Platform.OS !== "android" || Platform.Version < 34) return true;
  const canUse = NativeModules.CrashSensor?.canUseFullScreenIntent;
  if (typeof canUse !== "function") return true;
  try {
    return Boolean(await canUse());
  } catch (err) {
    console.warn("Full-screen intent check failed:", err);
    return false;
  }
};

export const checkOverlayPermission = async () => {
  if (Platform.OS !== "android" || Platform.Version < 23) return true;
  const canDraw = NativeModules.CrashSensor?.canDrawOverlays;
  if (typeof canDraw !== "function") return true;
  try {
    return Boolean(await canDraw());
  } catch (err) {
    console.warn("Overlay permission check failed:", err);
    return false;
  }
};

export const checkAllSOSPermissions = async () => {
  const [
    sms,
    locationForeground,
    locationBackground,
    notifications,
    fullScreenIntent,
    overlay,
  ] = await Promise.all([
    checkSMSPermission(),
    checkForegroundLocationPermission(),
    checkBackgroundLocationPermission(),
    checkNotificationPermission(),
    checkFullScreenIntentPermission(),
    checkOverlayPermission(),
  ]);

  const requiredGranted = sms && locationForeground;
  const allGranted =
    requiredGranted &&
    locationBackground &&
    notifications &&
    fullScreenIntent &&
    overlay;

  return {
    sms,
    locationForeground,
    locationBackground,
    notifications,
    fullScreenIntent,
    overlay,
    requiredGranted,
    allGranted,
  };
};

export const requestSMSPermission = async () => {
  if (Platform.OS !== "android" || !PermissionsAndroid?.PERMISSIONS?.SEND_SMS) {
    return { granted: true, neverAskAgain: false };
  }
  const alreadyGranted = await checkSMSPermission();
  if (alreadyGranted) return { granted: true, neverAskAgain: false };

  try {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.SEND_SMS,
      {
        title: "SMS Permission",
        message:
          "ResQ needs SMS access to send automatic emergency messages to your saved contacts.",
        buttonPositive: "Allow",
      }
    );
    return {
      granted: result === PermissionsAndroid.RESULTS.GRANTED,
      neverAskAgain: result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
    };
  } catch (err) {
    console.warn("SMS permission request failed:", err);
    return { granted: false, neverAskAgain: false };
  }
};

export const requestNotificationPermission = async () => {
  if (
    Platform.OS !== "android" ||
    Platform.Version < 33 ||
    !PermissionsAndroid?.PERMISSIONS?.POST_NOTIFICATIONS
  ) {
    return { granted: true, neverAskAgain: false };
  }
  const alreadyGranted = await checkNotificationPermission();
  if (alreadyGranted) return { granted: true, neverAskAgain: false };

  try {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      {
        title: "Notification Permission",
        message:
          "Allow notifications so ResQ can show SOS monitoring status and emergency alerts.",
        buttonPositive: "Allow",
      }
    );
    return {
      granted: result === PermissionsAndroid.RESULTS.GRANTED,
      neverAskAgain: result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
    };
  } catch (err) {
    console.warn("Notification permission request failed:", err);
    return { granted: false, neverAskAgain: false };
  }
};

export const requestForegroundLocationPermission = async () => {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.status === "granted") {
      return { granted: true, canAskAgain: true };
    }
    const next = await Location.requestForegroundPermissionsAsync();
    return {
      granted: next.status === "granted",
      canAskAgain: next.canAskAgain !== false,
    };
  } catch (err) {
    console.warn("Foreground location request failed:", err);
    return { granted: false, canAskAgain: false };
  }
};

export const requestBackgroundLocationPermission = async () => {
  if (Platform.OS === "android" && Platform.Version < 29) {
    return requestForegroundLocationPermission();
  }
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== "granted") {
      return { granted: false, canAskAgain: true, needsForeground: true };
    }
    const current = await Location.getBackgroundPermissionsAsync();
    if (current.status === "granted") {
      return { granted: true, canAskAgain: true };
    }
    const next = await Location.requestBackgroundPermissionsAsync();
    return {
      granted: next.status === "granted",
      canAskAgain: next.canAskAgain !== false,
    };
  } catch (err) {
    console.warn("Background location request failed:", err);
    return { granted: false, canAskAgain: false };
  }
};

export const openPermissionSettings = (key) => {
  try {
    if (
      key === "fullScreenIntent" &&
      typeof NativeModules.CrashSensor?.openFullScreenIntentSettings === "function"
    ) {
      NativeModules.CrashSensor.openFullScreenIntentSettings();
      return;
    }
    if (
      key === "overlay" &&
      typeof NativeModules.CrashSensor?.openOverlaySettings === "function"
    ) {
      NativeModules.CrashSensor.openOverlaySettings();
      return;
    }
    Linking.openSettings();
  } catch (err) {
    console.warn(`Failed to open settings for ${key}:`, err);
    Linking.openSettings();
  }
};
