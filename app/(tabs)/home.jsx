import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, usePathname, useRouter } from "expo-router";
import { useCallback, useState, useEffect, useMemo, useRef } from "react";
import {
  Alert,
  Animated,
  Easing,
  Linking,
  NativeModules,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import useLocation from "../../hooks/useLocation";
import { getLocalContacts } from "../../services/storageService";
import { 
  setupBackgroundService, 
  startSOSBackgroundMode, 
  stopSOSBackgroundMode 
} from "../../services/backgroundService";
import useNativeShake from "../../hooks/useNativeShake";
import UserGuideModal from "../../components/UserGuideModal";
import { layout, useAppTheme } from "../../constants/theme";


export default function Home() {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const headerTopPadding = Math.max(
    insets.top + layout.headerTopOffset,
    Math.round(screenHeight * layout.topMarginRatio)
  );
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [isOn, setIsOn] = useState(false);
  const { address, coords } = useLocation(isOn);
  const router = useRouter();
  const pathname = usePathname();
  const [contacts, setContacts] = useState([]);
  const [guideVisible, setGuideVisible] = useState(false);
  const isTogglingRef = useRef(false);
  const pathnameRef = useRef(pathname);
  const contactsRef = useRef(contacts);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);

  // 1 = expanded ("How it works ?"), 0 = collapsed ("?")
  const guideCollapseAnim = useRef(new Animated.Value(1)).current;

  // Dynamic background color animation: transitions smoothly between myCircle coral (#ff7043) and active green (#39d12f)
  const bgAnim = useRef(new Animated.Value(0)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Keep expanded for 3 seconds, then smoothly animate text into the ? button
    const collapseTimer = setTimeout(() => {
      Animated.timing(guideCollapseAnim, {
        toValue: 0,
        duration: 550,
        useNativeDriver: false,
      }).start();
    }, 3000);

    return () => clearTimeout(collapseTimer);
  }, [guideCollapseAnim]);

  useEffect(() => {
    Animated.timing(bgAnim, {
      toValue: isOn ? 1 : 0,
      duration: 350,
      useNativeDriver: false,
    }).start();
  }, [isOn]);

  useEffect(() => {
    if (!isDark || !isOn) {
      glowAnim.stopAnimation();
      glowAnim.setValue(0);
      return undefined;
    }

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glowAnim, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    pulse.start();
    return () => pulse.stop();
  }, [glowAnim, isDark, isOn]);

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.04, 0.34],
  });

  const dynamicBgColor = bgAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.homeBgOff, colors.homeBgOn],
  });

  useEffect(() => {
    setupBackgroundService();

    const checkGuidePref = async () => {
      try {
        const seen = await AsyncStorage.getItem("@resq_user_guide_seen");
        if (seen !== "true") {
          setGuideVisible(true);
        }
      } catch (e) {
        console.error("Error reading guide state", e);
      }
    };
    checkGuidePref();
  }, []);

  useFocusEffect(
    useCallback(() => {
      const fetchContacts = async () => {
        const localContacts = await getLocalContacts();
        setContacts(localContacts);
      };

      fetchContacts();
    }, [])
  );


  const requestSMSPermission = async () => {
    if (Platform.OS !== 'android') return true;

    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.SEND_SMS,
        {
          title: "SMS Permission",
          message: "This app needs permission to send automatic background SMS during emergencies.",
          buttonPositive: "Allow",
        }
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch (err) {
      console.warn(err);
      return false;
    }
  };

  const requestNotificationPermission = async () => {
    if (Platform.OS !== "android" || Platform.Version < 33) return true;
    const postNotifications = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    if (!postNotifications) return true;

    try {
      const result = await PermissionsAndroid.request(postNotifications, {
        title: "Notification Permission",
        message: "Allow notifications so ResQ can show SOS monitoring status and emergency alerts.",
        buttonPositive: "Allow",
      });
      return result === PermissionsAndroid.RESULTS.GRANTED;
    } catch (err) {
      console.warn("Notification permission request failed:", err);
      return false;
    }
  };

  const checkFullScreenIntentPermission = async () => {
    if (Platform.OS !== "android" || Platform.Version < 34) return true;
    const canUse = NativeModules.CrashSensor?.canUseFullScreenIntent;
    if (typeof canUse !== "function") return true;

    try {
      return Boolean(await canUse());
    } catch (err) {
      console.warn("Full-screen intent permission check failed:", err);
      return false;
    }
  };

  const checkOverlayPermission = async () => {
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

  const openLockScreenAlertSettings = (
    needsFullScreenIntent,
    needsNotifications,
    needsOverlay
  ) => {
    try {
      if (
        needsOverlay &&
        !needsNotifications &&
        !needsFullScreenIntent &&
        typeof NativeModules.CrashSensor?.openOverlaySettings === "function"
      ) {
        NativeModules.CrashSensor.openOverlaySettings();
        return;
      }
      if (
        needsFullScreenIntent &&
        !needsNotifications &&
        typeof NativeModules.CrashSensor?.openFullScreenIntentSettings === "function"
      ) {
        NativeModules.CrashSensor.openFullScreenIntentSettings();
        return;
      }
      Linking.openSettings();
    } catch (err) {
      console.warn("Failed to open settings:", err);
      Linking.openSettings();
    }
  };

  const toggleSOS = async () => {
    if (isTogglingRef.current) return;
    isTogglingRef.current = true;

    try {
      if (isOn) {
        try {
          await stopSOSBackgroundMode();
        } catch (err) {
          console.warn("Error stopping SOS background mode:", err);
        }
        setIsOn(false);
        return;
      }

      if (!checkContacts()) return;

      const smsGranted = await requestSMSPermission();
      if (!smsGranted) {
        Alert.alert(
          "Permission Denied",
          "Automatic SOS requires SMS permissions. Please enable them in settings."
        );
        return;
      }

      let locationGranted = false;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        locationGranted = status === "granted";
      } catch (err) {
        console.warn("Error requesting location permission:", err);
      }

      if (!locationGranted) {
        Alert.alert(
          "Location Permission Required",
          "Automatic SOS requires location permission to monitor for crashes. Please enable location access in settings."
        );
        return;
      }

      // Non-blocking alert pop-up permission checks for Android
      const notificationsGranted = await requestNotificationPermission();
      const fullScreenIntentAllowed = await checkFullScreenIntentPermission();
      const overlayAllowed = await checkOverlayPermission();

      if (!notificationsGranted || !fullScreenIntentAllowed || !overlayAllowed) {
        const missingParts = [];
        if (!notificationsGranted) missingParts.push("Notifications");
        if (!fullScreenIntentAllowed) missingParts.push("Full-screen alerts");
        if (!overlayAllowed) missingParts.push("Display over other apps");

        Alert.alert(
          "Alert Pop-Up Permissions Limited",
          `SOS is enabled, but ${missingParts.join(", ")} ${
            missingParts.length === 1 ? "is" : "are"
          } disabled. Enable ${
            missingParts.length === 1 ? "it" : "them"
          } in Settings so the crash countdown can pop up immediately when locked or using another app.`,
          [
            { text: "Continue", style: "cancel" },
            {
              text: "Open Settings",
              onPress: () =>
                openLockScreenAlertSettings(
                  !fullScreenIntentAllowed,
                  !notificationsGranted,
                  !overlayAllowed
                ),
            },
          ]
        );
      }

      try {
        await startSOSBackgroundMode();
      } catch (err) {
        console.warn("Error starting SOS background mode:", err);
      }

      setIsOn(true);
    } finally {
      isTogglingRef.current = false;
    }
  };

  // Passed 'isOn' as the second argument to prevent battery drain
  useNativeShake(() => {
    if (pathnameRef.current === "/alert") return;
    if (!contactsRef.current || contactsRef.current.length === 0) {
      Alert.alert(
        "No Contacts Found",
        "Please add at least one trusted contact before enabling SOS mode."
      );
      return;
    }

    console.log("Collision detected! Routing to Alert Screen for 30-sec countdown.");

    router.push("/alert");
  }, isOn);

  const openMap = () => {
    if (!coords) return;
    // Google Maps Universal Intent URL
    const url = `https://maps.google.com/?q=${coords.latitude},${coords.longitude}`;
    Linking.openURL(url);
  };

  const checkContacts = () => {
    if (!contacts || contacts.length === 0) {
      Alert.alert(
        "No Contacts Found",
        "Please add at least one trusted contact before enabling SOS mode."
      );
      return false;
    }
    return true;
  };

  return (
    <Animated.View style={[styles.container, { backgroundColor: dynamicBgColor }]}>
      {/* Subtle background decorative watermark shapes matching myCircle */}
      {colors.showDecorativeCircles && (
        <>
          <View style={styles.decorCircleTop1} pointerEvents="none" />
          <View style={styles.decorCircleTop2} pointerEvents="none" />
          <View style={styles.decorCircleBottom} pointerEvents="none" />
        </>
      )}

      {/* Location & Guide Header */}
      <View
        style={[
          styles.topSection,
          { paddingTop: headerTopPadding },
        ]}
      >
        <TouchableOpacity style={styles.locationCard} onPress={openMap} activeOpacity={0.85}>
          <View style={styles.row}>
            <Ionicons
              name="flash"
              size={18}
              color={isOn ? colors.locationBoltOn : colors.locationBoltOff}
            />

            {/*FIXED CONTAINER */}
            <View style={styles.textContainer}>
              <Text style={styles.locationTitle}>Current location</Text>
              <Text
                style={styles.locationText}
                numberOfLines={2}   // LIMIT LINES
                ellipsizeMode="tail"
              >
                {address}
              </Text>
            </View>
          </View>

          <Ionicons name="navigate" size={18} color={colors.locationArrow} />
        </TouchableOpacity>

        <View style={styles.guideButtonContainer}>
          <TouchableOpacity
            onPress={() => setGuideVisible(true)}
            activeOpacity={0.8}
            accessibilityLabel="How it works"
            accessibilityRole="button"
          >
            <Animated.View
              style={[
                styles.guideButton,
                {
                  paddingRight: guideCollapseAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [6, 12],
                  }),
                },
              ]}
            >
              <Ionicons name="help-circle-outline" size={20} color={colors.textPrimary} />
              <Animated.View
                style={{
                  width: guideCollapseAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 96],
                  }),
                  opacity: guideCollapseAnim.interpolate({
                    inputRange: [0, 0.3, 1],
                    outputRange: [0, 0, 1],
                  }),
                  overflow: "hidden",
                  justifyContent: "center",
                }}
              >
                <Text style={styles.guideButtonText} numberOfLines={1}>
                  How it works ?
                </Text>
              </Animated.View>
            </Animated.View>
          </TouchableOpacity>
        </View>
      </View>

      {/* SOS */}
      <View style={styles.centerSection}>
        <View style={styles.sosAnchor}>
          {isDark && (
            <View style={styles.sosStatusWrapper}>
              {isOn && (
                <Animated.View
                  pointerEvents="none"
                  style={[styles.sosStatusGlow, { opacity: glowOpacity }]}
                />
              )}
              <View
                style={[
                  styles.sosStatusBox,
                  isOn && styles.sosStatusBoxActive,
                ]}
              >
                <Text style={styles.sosStatusText}>
                  {isOn ? "SOS is On" : "SOS is Off"}
                </Text>
              </View>
            </View>
          )}
          <TouchableOpacity onPress={toggleSOS}
            style={styles.outerCircle}>
            <View
              style={[
                styles.innerCircle,
                {
                  backgroundColor: isOn ? colors.sosInnerOnBg : colors.sosInnerOffBg,
                  borderWidth: isOn ? colors.sosInnerOnBorderWidth : colors.sosInnerOffBorderWidth,
                  borderColor: isOn ? colors.sosInnerOnBorder : colors.sosInnerOffBorder,
                },
              ]}
            >
              <Text style={styles.buttonText}>{isOn ? "OFF" : "ON"}</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity
        style={styles.testButton}
        onPress={() => router.push("/alert")}
      >
        <Text style={styles.testText}>Test Alert</Text>
      </TouchableOpacity>

      {/* User Manual & Safety Guide Pop-up */}
      <UserGuideModal
        visible={guideVisible}
        onClose={() => setGuideVisible(false)}
      />

    </Animated.View>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingBottom: 100, // space for tab bar
    },

    // Subtle background watermark shapes (matching myCircle)
    decorCircleTop1: {
      position: "absolute",
      top: -70,
      right: -70,
      width: 250,
      height: 250,
      borderRadius: 125,
      borderWidth: 32,
      borderColor: colors.decorCircleBorder1,
    },
    decorCircleTop2: {
      position: "absolute",
      top: 75,
      right: 45,
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.decorCircleFill2,
    },
    decorCircleBottom: {
      position: "absolute",
      bottom: 80,
      left: -80,
      width: 220,
      height: 220,
      borderRadius: 110,
      borderWidth: 28,
      borderColor: colors.decorCircleBorderBottom,
    },

    topSection: {
      width: "100%",
      paddingHorizontal: layout.gutter,
    },

    locationCard: {
      width: "100%",
      backgroundColor: colors.locationCardBg,
      borderRadius: layout.radii.card,
      borderWidth: colors.locationCardBorderWidth,
      borderColor: colors.locationCardBorder,
      paddingHorizontal: 14,
      paddingVertical: 12,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },

    guideButtonContainer: {
      width: "100%",
      alignItems: "flex-end",
      marginTop: 8,
    },

    guideButton: {
      flexDirection: "row",
      alignItems: "center",
      height: 34,
      paddingLeft: 6,
      borderRadius: 17,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },

    guideButtonText: {
      color: colors.textPrimary,
      fontSize: 13,
      fontWeight: "600",
      marginLeft: 5,
      width: 95,
    },

    row: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },

    locationTitle: { fontSize: 12, color: colors.locationTitle },
    locationText: { fontSize: 13, color: colors.locationText, flexShrink: 1 },

    textContainer: {
      marginLeft: 8,
      flex: 1,
    },

    centerSection: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },

    sosAnchor: {
      position: "relative",
      alignItems: "center",
      justifyContent: "center",
    },

    sosStatusWrapper: {
      position: "absolute",
      bottom: 250,
      alignItems: "center",
      justifyContent: "center",
    },

    sosStatusGlow: {
      position: "absolute",
      top: -5,
      bottom: -5,
      left: -5,
      right: -5,
      borderRadius: 15,
      backgroundColor: colors.armed,
      shadowColor: colors.armed,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.7,
      shadowRadius: 16,
    },

    sosStatusBox: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 7,
    },

    sosStatusBoxActive: {
      borderColor: colors.armed,
    },

    sosStatusText: {
      fontSize: 13,
      fontWeight: "600",
      letterSpacing: 0.5,
      color: colors.textMuted,
    },

    outerCircle: {
      width: 200,
      height: 200,
      borderRadius: 100,
      backgroundColor: colors.sosOuterBg,
      borderWidth: colors.sosOuterBorderWidth,
      borderColor: colors.sosOuterBorder,
      justifyContent: "center",
      alignItems: "center",
    },

    innerCircle: {
      width: 140,
      height: 140,
      borderRadius: 100,
      justifyContent: "center",
      alignItems: "center",
    },

    buttonText: {
      fontSize: 32,
      fontWeight: "bold",
      color: colors.sosButtonText,
    },

    testButton: {
      position: "absolute",
      bottom: 150,
      backgroundColor: colors.testBtnBg,
      borderWidth: colors.testBtnBorderWidth,
      borderColor: colors.testBtnBorder,
      paddingVertical: 12,
      paddingHorizontal: 22,
      borderRadius: layout.radii.control,
      alignSelf: "center",
    },

    testText: {
      color: colors.testBtnText,
      fontWeight: "bold",
    },
  });