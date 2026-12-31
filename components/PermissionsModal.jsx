import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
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

export default function PermissionsModal({
  visible,
  initialStatus,
  onClose,
  onContinue,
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

  const handleItemAction = async (item) => {
    if (busyKey) return;

    if (item.type === "special" || settingsOnlyKeys[item.key]) {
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
    const latest = await refreshStatus();
    if (!latest.requiredGranted) return;
    onContinue(latest);
  };

  const requiredItems = SOS_PERMISSION_ITEMS.filter((item) => item.required);
  const optionalItems = SOS_PERMISSION_ITEMS.filter((item) => !item.required);

  const renderPermissionRow = (item) => {
    const granted = Boolean(status[item.key]);
    const isBusy = busyKey === item.key;
    const needsSettings = item.type === "special" || Boolean(settingsOnlyKeys[item.key]);

    return (
      <View key={item.key} style={styles.row}>
        <View
          style={[
            styles.iconCircle,
            granted && styles.iconCircleGranted,
          ]}
        >
          <Ionicons
            name={granted ? "checkmark" : item.icon}
            size={18}
            color={granted ? colors.armed : colors.textMuted}
          />
        </View>

        <View style={styles.rowBody}>
          <Text style={styles.rowTitle}>{item.title}</Text>
          <Text style={styles.rowDesc}>{item.description}</Text>
        </View>

        {granted ? (
          <View style={styles.grantedPill}>
            <Text style={styles.grantedText}>Allowed</Text>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => handleItemAction(item)}
            disabled={Boolean(busyKey)}
            activeOpacity={0.8}
          >
            {isBusy ? (
              <ActivityIndicator size="small" color={colors.textPrimary} />
            ) : (
              <Text style={styles.actionBtnText}>
                {needsSettings ? "Settings" : "Allow"}
              </Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    );
  };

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
                Enable access once so ResQ can detect crashes and send alerts reliably.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Close permissions checklist"
              accessibilityRole="button"
            >
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.sectionLabel}>Required for SOS</Text>
            <View style={styles.group}>
              {requiredItems.map(renderPermissionRow)}
            </View>

            <Text style={styles.sectionLabel}>Recommended for lock screen</Text>
            <View style={styles.group}>
              {optionalItems.map(renderPermissionRow)}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            {!status.requiredGranted && (
              <Text style={styles.footerHint}>
                Allow SMS Alerts and Location Access to enable SOS.
              </Text>
            )}
            <TouchableOpacity
              style={[
                styles.ctaBtn,
                status.requiredGranted
                  ? styles.ctaBtnReady
                  : styles.ctaBtnDisabled,
              ]}
              onPress={handleContinue}
              disabled={!status.requiredGranted || Boolean(busyKey)}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.ctaText,
                  status.requiredGranted
                    ? styles.ctaTextReady
                    : styles.ctaTextDisabled,
                ]}
              >
                {status.allGranted
                  ? "Turn On SOS"
                  : status.requiredGranted
                  ? "Turn On SOS Anyway"
                  : "Allow Required Permissions"}
              </Text>
            </TouchableOpacity>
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
    },
    headerText: {
      flex: 1,
      paddingRight: 10,
    },
    title: {
      fontSize: 18,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textMuted,
      marginTop: 3,
      lineHeight: 18,
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.surfacePressed,
      alignItems: "center",
      justifyContent: "center",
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
      fontSize: 12,
      fontWeight: "600",
      color: colors.textMuted,
      marginBottom: 8,
      marginTop: 4,
      textTransform: "uppercase",
      letterSpacing: 0.4,
    },
    group: {
      gap: 8,
      marginBottom: 14,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surfacePressed,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: layout.radii.control,
      paddingVertical: 10,
      paddingHorizontal: 12,
    },
    iconCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surfaceElevated,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 10,
    },
    iconCircleGranted: {
      borderWidth: 1,
      borderColor: colors.armed,
    },
    rowBody: {
      flex: 1,
      paddingRight: 8,
    },
    rowTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.textPrimary,
    },
    rowDesc: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 1,
      lineHeight: 16,
    },
    grantedPill: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: layout.radii.pill,
      borderWidth: 1,
      borderColor: colors.armed,
    },
    grantedText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.armed,
    },
    actionBtn: {
      minWidth: 70,
      height: 34,
      paddingHorizontal: 12,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: "center",
      justifyContent: "center",
    },
    actionBtnText: {
      fontSize: 12.5,
      fontWeight: "700",
      color: colors.textPrimary,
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
    },
    ctaBtnReady: {
      backgroundColor: colors.contactsAddBtnBg,
      borderColor: colors.contactsAddBtnBorder,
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
  });
