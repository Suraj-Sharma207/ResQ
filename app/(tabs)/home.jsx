import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  InteractionManager,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSetSosBackground } from "../../components/AppBackground";
import PermissionsModal from "../../components/PermissionsModal";
import SmsSettingsModal from "../../components/SmsSettingsModal";
import UserGuideModal from "../../components/UserGuideModal";
import { layout, useAppTheme } from "../../constants/theme";
import useLocation from "../../hooks/useLocation";
import useNativeShake from "../../hooks/useNativeShake";
import {
  setupBackgroundService,
  startSOSBackgroundMode,
  stopSOSBackgroundMode
} from "../../services/backgroundService";
import { checkAllSOSPermissions } from "../../services/permissionService";
import {
  DEFAULT_SMS_SETTINGS,
  SMS_MODES,
  clearLiveSession,
  getLiveSession,
  getLocalContacts,
  getSmsSettings,
  saveSmsSettings,
} from "../../services/storageService";


export default function Home() {
  const { colors, isDark } = useAppTheme();
  const setSosBackground = useSetSosBackground();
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
  const [permModalVisible, setPermModalVisible] = useState(false);
  const [permStatus, setPermStatus] = useState(null);
  const [smsSettings, setSmsSettings] = useState({ ...DEFAULT_SMS_SETTINGS });
  const [smsSettingsVisible, setSmsSettingsVisible] = useState(false);
  const [liveConfirmVisible, setLiveConfirmVisible] = useState(false);
  const [stopLiveConfirmVisible, setStopLiveConfirmVisible] = useState(false);
  const [liveSession, setLiveSession] = useState(null);
  const isTogglingRef = useRef(false);
  const skippedOptionalPermsRef = useRef(false);
  const didInitModeRef = useRef(false);
  const liveSessionActiveRef = useRef(false);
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
    setSosBackground(isOn);
    return () => {
      setSosBackground(false);
    };
  }, [isOn, setSosBackground]);

  useEffect(() => {
    if (!isDark || (!isOn && !liveSession?.active)) {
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
  }, [glowAnim, isDark, isOn, liveSession?.active]);

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.04, 0.34],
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
      let active = true;
      const task = InteractionManager.runAfterInteractions(async () => {
        const [localContacts, storedSettings, storedSession] = await Promise.all([
          getLocalContacts(),
          getSmsSettings(),
          getLiveSession(),
        ]);
        if (!active) return;

        // Always start on Single SMS on fresh launch (or when a previous Live session has finished),
        // without resetting an intentional selection while switching tabs.
        let nextSettings = storedSettings;
        if (!didInitModeRef.current) {
          didInitModeRef.current = true;
          if (!storedSession?.active && storedSettings.mode === SMS_MODES.LIVE) {
            nextSettings = await saveSmsSettings({
              ...storedSettings,
              mode: SMS_MODES.SINGLE,
            });
          }
        } else if (
          !storedSession?.active &&
          liveSessionActiveRef.current &&
          storedSettings.mode === SMS_MODES.LIVE
        ) {
          nextSettings = await saveSmsSettings({
            ...storedSettings,
            mode: SMS_MODES.SINGLE,
          });
        }
        liveSessionActiveRef.current = Boolean(storedSession?.active);
        setContacts(localContacts);
        setSmsSettings(nextSettings);
        setLiveSession(storedSession);
      });

      return () => {
        active = false;
        task.cancel();
      };
    }, [])
  );

  const resetToSingleMode = async () => {
    const resetSettings = await saveSmsSettings({
      ...smsSettings,
      mode: SMS_MODES.SINGLE,
    });
    setSmsSettings(resetSettings);
  };

  const handleSelectSmsMode = async (nextMode) => {
    if (smsSettings.mode === nextMode) return;

    if (nextMode === SMS_MODES.LIVE) {
      setLiveConfirmVisible(true);
      return;
    }

    const saved = await saveSmsSettings({
      ...smsSettings,
      mode: SMS_MODES.SINGLE,
    });
    setSmsSettings(saved);
  };

  const confirmEnableLiveMode = async () => {
    setLiveConfirmVisible(false);
    const saved = await saveSmsSettings({
      ...smsSettings,
      mode: SMS_MODES.LIVE,
    });
    setSmsSettings(saved);
  };

  const handleStopLiveUpdates = () => {
    setStopLiveConfirmVisible(true);
  };

  const confirmStopLiveUpdates = async () => {
    setStopLiveConfirmVisible(false);
    await clearLiveSession();
    liveSessionActiveRef.current = false;
    setLiveSession(null);
    await resetToSingleMode();
  };


  const activateSOSMonitoring = async () => {
    // Clear any stale live session so a fresh SOS enable never triggers an immediate SMS
    await clearLiveSession();
    liveSessionActiveRef.current = false;
    setLiveSession(null);

    try {
      await startSOSBackgroundMode();
    } catch (err) {
      console.warn("Error starting SOS background mode:", err);
    }
    setIsOn(true);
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
        await clearLiveSession();
        setLiveSession(null);
        await resetToSingleMode();
        setIsOn(false);
        return;
      }

      if (!checkContacts()) return;

      const perms = await checkAllSOSPermissions();
      if (!perms.requiredGranted || (!perms.allGranted && !skippedOptionalPermsRef.current)) {
        setPermStatus(perms);
        setPermModalVisible(true);
        return;
      }

      await activateSOSMonitoring();
    } finally {
      isTogglingRef.current = false;
    }
  };

  const handlePermissionsContinue = async (latestPerms) => {
    setPermModalVisible(false);
    setPermStatus(latestPerms);
    if (!latestPerms?.requiredGranted) return;

    skippedOptionalPermsRef.current = !latestPerms.allGranted;
    if (isTogglingRef.current) return;
    isTogglingRef.current = true;
    try {
      await activateSOSMonitoring();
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

    router.replace("/alert");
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
    <View style={styles.container}>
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
          {liveSession?.active ? (
            <View style={styles.sosStatusWrapper}>
              {isDark && (
                <Animated.View
                  pointerEvents="none"
                  style={[styles.sosStatusGlow, { opacity: glowOpacity }]}
                />
              )}
              <View style={[styles.sosStatusBox, styles.liveStatusBox]}>
                <Text style={styles.liveStatusText}>
                  Live SMS • {liveSession.sentCount}/{liveSession.maxUpdates} sent
                </Text>
                <TouchableOpacity
                  style={styles.liveStopBtn}
                  onPress={handleStopLiveUpdates}
                  activeOpacity={0.8}
                >
                  <Text style={styles.liveStopText}>Stop</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            isDark && (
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
            )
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

      {/* SMS Alert Mode Quick Switch (no icons) */}
      <View
        style={[
          styles.modeControlsRow,
          { bottom: 108 + insets.bottom },
        ]}
      >
        <View style={styles.segmentedControl}>
          <TouchableOpacity
            style={[
              styles.segmentBtn,
              smsSettings.mode === SMS_MODES.SINGLE && styles.segmentBtnActive,
            ]}
            onPress={() => handleSelectSmsMode(SMS_MODES.SINGLE)}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.segmentText,
                smsSettings.mode === SMS_MODES.SINGLE &&
                  styles.segmentTextActive,
              ]}
            >
              Single SMS
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.segmentBtn,
              smsSettings.mode === SMS_MODES.LIVE && styles.segmentBtnActive,
            ]}
            onPress={() => handleSelectSmsMode(SMS_MODES.LIVE)}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.segmentText,
                smsSettings.mode === SMS_MODES.LIVE && styles.segmentTextActive,
              ]}
            >
              Live SMS
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* SMS Settings Modal */}
      <SmsSettingsModal
        visible={smsSettingsVisible}
        settings={smsSettings}
        onClose={() => setSmsSettingsVisible(false)}
        onSave={(saved) => setSmsSettings(saved)}
      />

      {/* Enable Live SMS Confirmation Modal (cross-platform: Web, Android, iOS) */}
      <Modal
        visible={liveConfirmVisible}
        animationType="fade"
        transparent={true}
        statusBarTranslucent={true}
        onRequestClose={() => setLiveConfirmVisible(false)}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Enable Live SMS?</Text>
            <Text style={styles.confirmMessage}>
              Sends {smsSettings.maxUpdates} updates every {smsSettings.intervalMinutes} min (
              {smsSettings.intervalMinutes * smsSettings.maxUpdates} min total) during an alert.
            </Text>
            <Text style={styles.confirmNote}>
              You can change this in Settings. Mode resets to Single SMS when stopped or finished.
            </Text>

            <View style={styles.confirmActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.confirmSecondaryBtn,
                  pressed && styles.confirmBtnPressed,
                ]}
                android_ripple={{ color: colors.borderStrong, borderless: false }}
                onPress={() => setLiveConfirmVisible(false)}
              >
                <Text style={styles.confirmSecondaryText}>Cancel</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.confirmSecondaryBtn,
                  pressed && styles.confirmBtnPressed,
                ]}
                android_ripple={{ color: colors.borderStrong, borderless: false }}
                onPress={() => {
                  setLiveConfirmVisible(false);
                  setSmsSettingsVisible(true);
                }}
              >
                <Text style={styles.confirmSecondaryText}>Settings</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.confirmPrimaryBtn,
                  pressed && styles.confirmBtnPressed,
                ]}
                android_ripple={{ color: colors.borderStrong, borderless: false }}
                onPress={confirmEnableLiveMode}
              >
                <Text style={styles.confirmPrimaryText}>Enable</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Stop Live SMS Confirmation Modal */}
      <Modal
        visible={stopLiveConfirmVisible}
        animationType="fade"
        transparent={true}
        statusBarTranslucent={true}
        onRequestClose={() => setStopLiveConfirmVisible(false)}
      >
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Stop Live SMS?</Text>
            <Text style={styles.confirmMessage}>
              Remaining periodic location SMS updates will be cancelled and mode will return to Single SMS.
            </Text>

            <View style={styles.confirmActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.confirmSecondaryBtn,
                  pressed && styles.confirmBtnPressed,
                ]}
                android_ripple={{ color: colors.borderStrong, borderless: false }}
                onPress={() => setStopLiveConfirmVisible(false)}
              >
                <Text style={styles.confirmSecondaryText}>Keep Sending</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.confirmDangerBtn,
                  pressed && styles.confirmBtnPressed,
                ]}
                android_ripple={{ color: colors.emergency, borderless: false }}
                onPress={confirmStopLiveUpdates}
              >
                <Text style={styles.confirmDangerText}>Stop</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Structured SOS Permissions Checklist */}
      <PermissionsModal
        visible={permModalVisible}
        initialStatus={permStatus}
        onClose={() => setPermModalVisible(false)}
        onContinue={handlePermissionsContinue}
      />

      {/* User Manual & Safety Guide Pop-up */}
      <UserGuideModal
        visible={guideVisible}
        onClose={() => setGuideVisible(false)}
      />

    </View>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: "transparent",
      paddingBottom: 100, // space for tab bar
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

    liveStatusBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderColor: colors.armed,
      paddingVertical: 6,
      paddingLeft: 14,
      paddingRight: 8,
    },

    liveStatusText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.textPrimary,
    },

    liveStopBtn: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.emergencyTint,
      borderWidth: 1,
      borderColor: colors.emergency,
    },

    liveStopText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.emergency,
    },

    modeControlsRow: {
      position: "absolute",
      left: layout.gutter,
      right: layout.gutter,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },

    segmentedControl: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.tabBarBg,
      borderWidth: colors.tabBarBorderWidth,
      borderColor: colors.tabBarBorder,
      borderRadius: layout.radii.pill,
      padding: 4,
      gap: 4,
    },

    segmentBtn: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: layout.radii.pill,
      borderWidth: 1,
      borderColor: "transparent",
    },

    segmentBtnActive: {
      backgroundColor: colors.tabIndicatorBg,
      borderColor: colors.tabIndicatorBorder,
    },

    segmentText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.tabInactiveTint,
    },

    segmentTextActive: {
      color: colors.tabActiveTint,
      fontWeight: "700",
    },

    confirmOverlay: {
      flex: 1,
      backgroundColor: colors.guideOverlayBg,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: layout.gutter,
    },

    confirmCard: {
      width: "100%",
      maxWidth: 360,
      backgroundColor: colors.surface,
      borderRadius: layout.radii.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
    },

    confirmTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: colors.textPrimary,
      marginBottom: 8,
    },

    confirmMessage: {
      fontSize: 14,
      color: colors.textPrimary,
      lineHeight: 20,
    },

    confirmNote: {
      fontSize: 12.5,
      color: colors.textMuted,
      lineHeight: 18,
      marginTop: 8,
    },

    confirmActions: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 8,
      marginTop: 18,
    },

    confirmSecondaryBtn: {
      height: 38,
      paddingHorizontal: 14,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.surfacePressed,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },

    confirmSecondaryText: {
      fontSize: 13.5,
      fontWeight: "600",
      color: colors.textPrimary,
    },

    confirmPrimaryBtn: {
      height: 38,
      paddingHorizontal: 16,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.contactsAddBtnBg,
      borderWidth: colors.contactsAddBtnBorderWidth,
      borderColor: colors.contactsAddBtnBorder,
      alignItems: "center",
      justifyContent: "center",
    },

    confirmPrimaryText: {
      fontSize: 13.5,
      fontWeight: "700",
      color: colors.contactsAddBtnText,
    },

    confirmDangerBtn: {
      height: 38,
      paddingHorizontal: 16,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.emergencyTint,
      borderWidth: 1,
      borderColor: colors.emergency,
      alignItems: "center",
      justifyContent: "center",
    },

    confirmDangerText: {
      fontSize: 13.5,
      fontWeight: "700",
      color: colors.emergency,
    },

    confirmBtnPressed: {
      opacity: 0.75,
      transform: [{ scale: 0.95 }],
    },
  });