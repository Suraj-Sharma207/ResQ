import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import { layout, useAppTheme } from "../constants/theme";
import {
  SMS_MODES,
  clearLiveSession,
  getLiveSession,
  getLocalProfile,
  getSmsSettings,
  saveSmsSettings,
} from "../services/storageService";

const MS_PER_MINUTE = 60 * 1000;

const setCrashAlertMode = (enabled) => {
  if (Platform.OS !== "android") return;
  const setMode = NativeModules.CrashSensor?.setCrashAlertMode;
  if (typeof setMode !== "function") return;
  try {
    setMode(enabled);
  } catch (err) {
    console.warn("Failed to toggle crash alert mode:", err);
  }
};

const formatRemaining = (remainingMs) => {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins <= 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
};

const EMPTY_PROFILE = {
  name: "ResQ User",
  phone: "",
  address: "",
  bloodGroup: "",
  allergies: "",
  note: "",
};

export default function EmergencyScreen() {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const router = useRouter();
  const headerTopPadding = Math.max(
    insets.top + layout.headerTopOffset,
    Math.round(screenHeight * layout.topMarginRatio)
  );
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [liveSession, setLiveSession] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [stopConfirmVisible, setStopConfirmVisible] = useState(false);
  const [wasStopped, setWasStopped] = useState(false);
  const isMountedRef = useRef(true);

  const loadData = useCallback(async () => {
    const [localProfile, session] = await Promise.all([
      getLocalProfile(),
      getLiveSession(),
    ]);
    if (!isMountedRef.current) return;
    if (localProfile) {
      setProfile({ ...EMPTY_PROFILE, ...localProfile });
    }
    setLiveSession(session);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    loadData();

    return () => {
      isMountedRef.current = false;
      setCrashAlertMode(false);
    };
  }, [loadData]);

  // Refresh remaining countdown & sync with background task updates while active
  useEffect(() => {
    if (!liveSession?.active) return undefined;

    const timer = setInterval(async () => {
      setNowMs(Date.now());
      const latest = await getLiveSession();
      if (!isMountedRef.current) return;
      setLiveSession(latest);
    }, 1000);

    return () => clearInterval(timer);
  }, [liveSession?.active]);

  const confirmStopLive = async () => {
    setStopConfirmVisible(false);
    await clearLiveSession();
    const settings = await getSmsSettings();
    if (settings.mode === SMS_MODES.LIVE) {
      await saveSmsSettings({ ...settings, mode: SMS_MODES.SINGLE });
    }
    setLiveSession(null);
    setWasStopped(true);
  };

  const handleClose = () => {
    setCrashAlertMode(false);
    router.replace("/(tabs)/home");
  };

  const nextUpdateText = useMemo(() => {
    if (!liveSession?.active) return "";
    const intervalMs = liveSession.intervalMinutes * MS_PER_MINUTE;
    const remaining = liveSession.lastSentAt + intervalMs - nowMs;
    if (remaining <= 0) return "Next update due";
    return `Next in ${formatRemaining(remaining)}`;
  }, [liveSession, nowMs]);

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.safeArea} edges={["left", "right"]}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: headerTopPadding,
              paddingBottom: Math.max(24, insets.bottom + 16),
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.title}>Emergency Info</Text>

          {/* Compact Alert / Live SMS Status Card */}
          <View style={styles.statusCard}>
            {liveSession?.active ? (
              <View style={styles.statusRow}>
                <View style={styles.statusTextWrap}>
                  <Text style={styles.statusTitle}>
                    Live SMS • {liveSession.sentCount}/{liveSession.maxUpdates} sent
                  </Text>
                  <Text style={styles.statusSubtitle}>{nextUpdateText}</Text>
                </View>

                <Pressable
                  style={({ pressed }) => [
                    styles.stopBtn,
                    pressed && styles.btnPressed,
                  ]}
                  android_ripple={{ color: colors.borderStrong, borderless: false }}
                  onPress={() => setStopConfirmVisible(true)}
                >
                  <Text style={styles.stopBtnText}>Stop</Text>
                </Pressable>
              </View>
            ) : (
              <View>
                <Text style={styles.statusTitle}>
                  {wasStopped ? "Live SMS stopped" : "Emergency SMS sent"}
                </Text>
                <Text style={styles.statusSubtitle}>
                  {wasStopped
                    ? "Remaining updates cancelled. Mode reset to Single SMS."
                    : "Your saved contacts have been notified."}
                </Text>
              </View>
            )}
          </View>

          {/* Compact Read-Only Medical ID Card */}
          <View style={styles.card}>
            <View style={styles.identityRow}>
              <Text style={styles.userName} numberOfLines={1}>
                {profile.name || "ResQ User"}
              </Text>
              <View style={styles.bloodBadge}>
                <Text style={styles.bloodBadgeText}>
                  {profile.bloodGroup || "Blood N/A"}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.field}>
              <Text style={styles.label}>Parent Phone</Text>
              <Text style={[styles.value, styles.tabularText]}>
                {profile.phone || "Not set"}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.field}>
              <Text style={styles.label}>Address</Text>
              <Text style={styles.value} numberOfLines={2}>
                {profile.address || "Not set"}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.field}>
              <Text style={styles.label}>Allergies</Text>
              <Text style={styles.value} numberOfLines={2}>
                {profile.allergies || "None"}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.field}>
              <Text style={styles.label}>Medical Notes</Text>
              <Text style={styles.value} numberOfLines={3}>
                {profile.note || "No additional medical notes."}
              </Text>
            </View>
          </View>

          {/* Bottom Dismiss Button */}
          <Pressable
            style={({ pressed }) => [
              styles.closeBtn,
              pressed && styles.btnPressed,
            ]}
            android_ripple={{ color: colors.borderStrong, borderless: false }}
            onPress={handleClose}
          >
            <Text style={styles.closeBtnText}>Close</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>

      {/* Stop Live SMS Confirmation Modal */}
      <Modal
        visible={stopConfirmVisible}
        animationType="fade"
        transparent={true}
        statusBarTranslucent={true}
        onRequestClose={() => setStopConfirmVisible(false)}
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
                  pressed && styles.btnPressed,
                ]}
                android_ripple={{ color: colors.borderStrong, borderless: false }}
                onPress={() => setStopConfirmVisible(false)}
              >
                <Text style={styles.confirmSecondaryText}>Keep Sending</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.confirmPrimaryBtn,
                  pressed && styles.btnPressed,
                ]}
                android_ripple={{ color: colors.borderStrong, borderless: false }}
                onPress={confirmStopLive}
              >
                <Text style={styles.confirmPrimaryText}>Stop</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    flex: {
      flex: 1,
    },
    safeArea: {
      flex: 1,
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: layout.gutter,
      justifyContent: "space-between",
    },
    title: {
      ...layout.typography.title,
      color: isDark ? colors.textPrimary : colors.profileNameText,
      marginBottom: 14,
    },

    // Status Card
    statusCard: {
      backgroundColor: colors.surface,
      borderRadius: layout.radii.card,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 14,
      paddingHorizontal: 16,
      marginBottom: 14,
    },
    statusRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    statusTextWrap: {
      flex: 1,
    },
    statusTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    statusSubtitle: {
      fontSize: 12.5,
      color: colors.textMuted,
      marginTop: 2,
      lineHeight: 17,
    },
    stopBtn: {
      height: 36,
      paddingHorizontal: 16,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    stopBtnText: {
      fontSize: 13.5,
      fontWeight: "700",
      color: colors.textPrimary,
    },

    // Medical ID Card
    card: {
      backgroundColor: colors.surface,
      borderRadius: layout.radii.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 18,
      marginBottom: 16,
    },
    identityRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    userName: {
      flex: 1,
      fontSize: 20,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    bloodBadge: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    bloodBadgeText: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: 12,
    },
    field: {
      paddingVertical: 1,
    },
    label: {
      fontSize: 11.5,
      fontWeight: "600",
      color: colors.textMuted,
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    value: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.textPrimary,
      marginTop: 3,
      lineHeight: 20,
    },
    tabularText: {
      fontVariant: ["tabular-nums"],
    },

    // Close Button
    closeBtn: {
      height: layout.controlHeight,
      borderRadius: layout.radii.control,
      backgroundColor: colors.contactsAddBtnBg,
      borderWidth: isDark ? 1 : colors.contactsAddBtnBorderWidth,
      borderColor: isDark ? colors.borderStrong : colors.contactsAddBtnBorder,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
      marginTop: "auto",
    },
    closeBtnText: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.contactsAddBtnText,
    },

    // Confirm Modal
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
      overflow: "hidden",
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
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    confirmPrimaryText: {
      fontSize: 13.5,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    btnPressed: {
      opacity: 0.75,
      transform: [{ scale: 0.95 }],
    },
  });
