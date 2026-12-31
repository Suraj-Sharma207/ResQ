import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { layout, useAppTheme } from "../constants/theme";
import {
  SOS_PERMISSION_ITEMS,
  checkAllSOSPermissions,
  openPermissionSettings,
  requestBackgroundLocationPermission,
  requestForegroundLocationPermission,
  requestNotificationPermission,
  requestSMSPermission,
} from "../services/permissionService";

const TOGGLE_TRAVEL = 18;

function MonoToggle({ value, busy, colors, styles }) {
  const slideAnim = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: value ? 1 : 0,
      duration: 160,
      useNativeDriver: true,
    }).start();
  }, [slideAnim, value]);

  const translateX = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, TOGGLE_TRAVEL],
  });

  if (busy) {
    return (
      <View style={styles.toggleBusy}>
        <ActivityIndicator size="small" color={colors.textPrimary} />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.toggleTrack,
        value ? styles.toggleTrackOn : styles.toggleTrackOff,
      ]}
    >
      <Animated.View
        style={[
          styles.toggleThumb,
          value ? styles.toggleThumbOn : styles.toggleThumbOff,
          { transform: [{ translateX }] },
        ]}
      />
    </View>
  );
}

export default function PermissionsModal({
  visible,
  initialStatus,
  onClose,
  onContinue,
  ctaLabel,
}) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [status, setStatus] = useState(
    initialStatus || {
      sms: false,
      locationForeground: false,
      locationBackground: false,
      notifications: false,
      fullScreenIntent: false,
      overlay: false,
      requiredGranted: false,
      allGranted: false,
    }
  );
  const [busyKey, setBusyKey] = useState(null);
  const [settingsOnlyKeys, setSettingsOnlyKeys] = useState({});

  const refreshStatus = useCallback(async () => {
    const latest = await checkAllSOSPermissions();
    setStatus(latest);
    return latest;
  }, []);

  useEffect(() => {
    if (!visible) return;
    if (initialStatus) {
      setStatus(initialStatus);
    }
    refreshStatus();
  }, [initialStatus, refreshStatus, visible]);

  // Automatically re-check permission toggles when returning from Android Settings
  useEffect(() => {
    if (!visible) return undefined;
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        refreshStatus();
      }
    });
    return () => sub.remove();
  }, [refreshStatus, visible]);

  const handleToggleItem = async (item) => {
    if (busyKey) return;

    const granted = Boolean(status[item.key]);
    // Apps cannot revoke OS permissions programmatically, so tapping an ON toggle opens Settings
    if (granted || item.type === "special" || settingsOnlyKeys[item.key]) {
      openPermissionSettings(item.key);
      return;
    }

    setBusyKey(item.key);
    try {
      let result = null;
      if (item.key === "sms") {
        result = await requestSMSPermission();
        if (!result.granted && result.neverAskAgain) {
          setSettingsOnlyKeys((prev) => ({ ...prev, sms: true }));
        }
      } else if (item.key === "locationForeground") {
        result = await requestForegroundLocationPermission();
        if (!result.granted && !result.canAskAgain) {
          setSettingsOnlyKeys((prev) => ({ ...prev, locationForeground: true }));
        }
      } else if (item.key === "locationBackground") {
        if (!status.locationForeground) {
          const fgRes = await requestForegroundLocationPermission();
          if (!fgRes.granted) {
            if (!fgRes.canAskAgain) {
              setSettingsOnlyKeys((prev) => ({
                ...prev,
                locationForeground: true,
              }));
            }
            await refreshStatus();
            return;
          }
        }
        result = await requestBackgroundLocationPermission();
        if (!result.granted && !result.canAskAgain) {
          setSettingsOnlyKeys((prev) => ({ ...prev, locationBackground: true }));
        }
      } else if (item.key === "notifications") {
        result = await requestNotificationPermission();
        if (!result.granted && result.neverAskAgain) {
          setSettingsOnlyKeys((prev) => ({ ...prev, notifications: true }));
        }
      }

      await refreshStatus();
    } finally {
      setBusyKey(null);
    }
  };

  const handleContinue = async () => {
    if (busyKey) return;
    if (ctaLabel) {
      onContinue(status);
      return;
    }
    const latest = await refreshStatus();
    if (!latest.requiredGranted) return;
    onContinue(latest);
  };

  const requiredItems = SOS_PERMISSION_ITEMS.filter((item) => item.required);
  const optionalItems = SOS_PERMISSION_ITEMS.filter((item) => !item.required);
  const canSubmit = Boolean(ctaLabel) || status.requiredGranted;

  const renderGroup = (items) => (
    <View style={styles.group}>
      {items.map((item, index) => {
        const granted = Boolean(status[item.key]);
        const isBusy = busyKey === item.key;

        return (
          <View key={item.key}>
            <Pressable
              style={({ pressed }) => [
                styles.row,
                pressed && styles.rowPressed,
              ]}
              onPress={() => handleToggleItem(item)}
              disabled={Boolean(busyKey)}
              accessibilityRole="switch"
              accessibilityState={{ checked: granted }}
              accessibilityLabel={item.title}
            >
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>{item.title}</Text>
                <Text style={styles.rowDesc}>{item.description}</Text>
              </View>
              <MonoToggle
                value={granted}
                busy={isBusy}
                colors={colors}
                styles={styles}
              />
            </Pressable>
            {index < items.length - 1 && <View style={styles.divider} />}
          </View>
        );
      })}
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      statusBarTranslucent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>SOS Permissions</Text>
              <Text style={styles.subtitle}>
                Enable once for crash detection and alerts
              </Text>
            </View>
            <Pressable
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.btnPressed,
              ]}
              android_ripple={{ color: colors.borderStrong, borderless: false }}
              onPress={onClose}
              accessibilityLabel="Close permissions"
              accessibilityRole="button"
            >
              <Text style={styles.closeBtnText}>Close</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.sectionLabel}>Required</Text>
            {renderGroup(requiredItems)}

            <Text style={styles.sectionLabel}>Lock screen & background</Text>
            {renderGroup(optionalItems)}
          </ScrollView>

          <View style={styles.footer}>
            {!ctaLabel && !status.requiredGranted && (
              <Text style={styles.footerHint}>
                Turn on SMS Alerts and Location Access to start SOS.
              </Text>
            )}
            <Pressable
              style={({ pressed }) => [
                styles.ctaBtn,
                canSubmit ? styles.ctaBtnReady : styles.ctaBtnDisabled,
                pressed && canSubmit && styles.btnPressed,
              ]}
              android_ripple={
                canSubmit
                  ? { color: colors.borderStrong, borderless: false }
                  : undefined
              }
              onPress={handleContinue}
              disabled={!canSubmit || Boolean(busyKey)}
            >
              <Text
                style={[
                  styles.ctaText,
                  canSubmit ? styles.ctaTextReady : styles.ctaTextDisabled,
                ]}
              >
                {ctaLabel
                  ? ctaLabel
                  : status.allGranted
                  ? "Turn On SOS"
                  : status.requiredGranted
                  ? "Turn On SOS Anyway"
                  : "Allow Required Permissions"}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.guideOverlayBg,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: layout.gutter,
    },
    card: {
      width: "100%",
      maxWidth: 400,
      maxHeight: "86%",
      backgroundColor: colors.surface,
      borderRadius: layout.radii.card,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: "hidden",
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0 : 0.14,
      shadowRadius: 18,
      elevation: isDark ? 0 : 6,
    },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      paddingHorizontal: 18,
      paddingTop: 18,
      paddingBottom: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 12,
    },
    headerText: {
      flex: 1,
    },
    title: {
      fontSize: 18,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textMuted,
      marginTop: 2,
      lineHeight: 18,
    },
    closeBtn: {
      minHeight: 34,
      paddingHorizontal: 12,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.surfacePressed,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    closeBtnText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.textPrimary,
    },
    scroll: {
      flexGrow: 0,
    },
    scrollContent: {
      paddingHorizontal: 18,
      paddingTop: 14,
      paddingBottom: 8,
    },
    sectionLabel: {
      fontSize: 11.5,
      fontWeight: "700",
      color: colors.textMuted,
      marginBottom: 8,
      marginTop: 4,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    group: {
      marginBottom: 14,
      backgroundColor: isDark ? colors.modalInputBg : colors.surfacePressed,
      borderRadius: layout.radii.control,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: "hidden",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 12,
      paddingHorizontal: 14,
      gap: 12,
    },
    rowPressed: {
      opacity: 0.72,
    },
    rowBody: {
      flex: 1,
    },
    rowTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.textPrimary,
    },
    rowDesc: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
      lineHeight: 16,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginLeft: 14,
    },
    toggleTrack: {
      width: 44,
      height: 26,
      borderRadius: 13,
      padding: 3,
      justifyContent: "center",
      borderWidth: 1,
    },
    toggleTrackOff: {
      backgroundColor: isDark ? colors.surfaceElevated : colors.border,
      borderColor: isDark ? colors.borderStrong : colors.border,
    },
    toggleTrackOn: {
      backgroundColor: colors.textPrimary,
      borderColor: colors.textPrimary,
    },
    toggleThumb: {
      width: 18,
      height: 18,
      borderRadius: 9,
    },
    toggleThumbOff: {
      backgroundColor: isDark ? colors.textMuted : colors.surface,
    },
    toggleThumbOn: {
      backgroundColor: isDark ? colors.surface : colors.surface,
    },
    toggleBusy: {
      width: 44,
      height: 26,
      alignItems: "center",
      justifyContent: "center",
    },
    footer: {
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 16,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    footerHint: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: "center",
      marginBottom: 10,
    },
    ctaBtn: {
      height: layout.controlHeight,
      borderRadius: layout.radii.control,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      overflow: "hidden",
    },
    ctaBtnReady: {
      backgroundColor: colors.contactsAddBtnBg,
      borderColor: isDark ? colors.borderStrong : colors.contactsAddBtnBorder,
    },
    ctaBtnDisabled: {
      backgroundColor: colors.surfacePressed,
      borderColor: colors.border,
    },
    ctaText: {
      fontSize: 15,
      fontWeight: "700",
    },
    ctaTextReady: {
      color: colors.contactsAddBtnText,
    },
    ctaTextDisabled: {
      color: colors.textMuted,
    },
    btnPressed: {
      opacity: 0.75,
      transform: [{ scale: 0.95 }],
    },
  });
