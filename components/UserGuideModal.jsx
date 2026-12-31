import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { layout, useAppTheme } from "../constants/theme";

const USER_GUIDE_SEEN_KEY = "@resq_user_guide_seen";

const STEPS = [
  {
    number: "01",
    title: "Add Contacts & Medical ID",
    description:
      "Save emergency contacts in the Contacts tab and fill your Safety Profile in Settings.",
  },
  {
    number: "02",
    title: "Choose SMS Mode",
    description:
      "Single SMS sends 1 alert. Live SMS sends periodic location updates and resets to Single when stopped.",
  },
  {
    number: "03",
    title: "Enable SOS",
    description:
      "Tap ON on Home and allow SMS, location, and alert permissions once. ResQ monitors while locked.",
  },
  {
    number: "04",
    title: "If a Crash Is Detected",
    description:
      "A 30s alarm starts. Tap Stop Alert if you're safe. Otherwise, SMS alerts send with your location and Emergency Info opens.",
  },
];

export default function UserGuideModal({ visible, onClose }) {
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const handleClose = async () => {
    if (dontShowAgain) {
      try {
        await AsyncStorage.setItem(USER_GUIDE_SEEN_KEY, "true");
      } catch (e) {
        console.error("Error saving user guide preference", e);
      }
    }
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      statusBarTranslucent={true}
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>How ResQ Works</Text>
            </View>
            <Pressable
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.btnPressed,
              ]}
              android_ripple={{ color: colors.borderStrong, borderless: false }}
              onPress={handleClose}
              accessibilityLabel="Close guide"
              accessibilityRole="button"
            >
              <Text style={styles.closeBtnText}>Close</Text>
            </Pressable>
          </View>

          {/* Steps & Privacy */}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {STEPS.map((step, index) => (
              <View key={step.number}>
                <View style={styles.stepRow}>
                  <Text style={styles.stepNumber}>{step.number}</Text>
                  <View style={styles.stepBody}>
                    <Text style={styles.stepTitle}>{step.title}</Text>
                    <Text style={styles.stepDesc}>{step.description}</Text>
                  </View>
                </View>
                {index < STEPS.length - 1 && <View style={styles.divider} />}
              </View>
            ))}

            <View style={styles.divider} />

            <View style={styles.privacyBlock}>
              <Text style={styles.privacyTitle}>Privacy</Text>
              <Text style={styles.stepDesc}>
                Your contacts, Medical ID, and location stay on your device.
              </Text>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.prefRow,
                pressed && styles.prefRowPressed,
              ]}
              onPress={() => setDontShowAgain((prev) => !prev)}
              accessibilityRole="switch"
              accessibilityState={{ checked: dontShowAgain }}
            >
              <Text style={styles.prefLabel}>Don&apos;t show on launch</Text>
              <View
                style={[
                  styles.prefPill,
                  dontShowAgain && styles.prefPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.prefPillText,
                    dontShowAgain && styles.prefPillTextActive,
                  ]}
                >
                  {dontShowAgain ? "On" : "Off"}
                </Text>
              </View>
            </Pressable>
          </ScrollView>

          {/* Footer CTA */}
          <View style={styles.footer}>
            <Pressable
              style={({ pressed }) => [
                styles.ctaBtn,
                pressed && styles.btnPressed,
              ]}
              android_ripple={{ color: colors.borderStrong, borderless: false }}
              onPress={handleClose}
              accessibilityLabel="Got It"
              accessibilityRole="button"
            >
              <Text style={styles.ctaText}>Got It</Text>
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
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 18,
      paddingTop: 16,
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
      paddingBottom: 10,
    },
    stepRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      paddingVertical: 2,
    },
    stepNumber: {
      width: 28,
      fontSize: 12.5,
      fontWeight: "700",
      color: colors.textMuted,
      paddingTop: 2,
      fontVariant: ["tabular-nums"],
    },
    stepBody: {
      flex: 1,
    },
    stepTitle: {
      fontSize: 14.5,
      fontWeight: "700",
      color: colors.textPrimary,
      marginBottom: 2,
    },
    stepDesc: {
      fontSize: 13,
      color: colors.textMuted,
      lineHeight: 18,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: 12,
    },
    privacyBlock: {
      paddingVertical: 2,
    },
    privacyTitle: {
      fontSize: 12.5,
      fontWeight: "700",
      color: colors.textPrimary,
      textTransform: "uppercase",
      letterSpacing: 0.4,
      marginBottom: 3,
    },
    prefRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 14,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: layout.radii.control,
      backgroundColor: isDark ? colors.modalInputBg : colors.surfacePressed,
      borderWidth: 1,
      borderColor: colors.border,
    },
    prefRowPressed: {
      opacity: 0.8,
    },
    prefLabel: {
      fontSize: 13.5,
      fontWeight: "600",
      color: colors.textPrimary,
    },
    prefPill: {
      minWidth: 44,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
    },
    prefPillActive: {
      backgroundColor: isDark ? colors.surfaceElevated : colors.chipActiveBg,
      borderColor: isDark ? colors.borderStrong : colors.chipActiveBorder,
    },
    prefPillText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.textMuted,
    },
    prefPillTextActive: {
      color: isDark ? colors.textPrimary : colors.chipActiveText,
      fontWeight: "700",
    },
    footer: {
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 16,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    ctaBtn: {
      height: layout.controlHeight,
      borderRadius: layout.radii.control,
      backgroundColor: colors.contactsAddBtnBg,
      borderWidth: isDark ? 1 : colors.contactsAddBtnBorderWidth,
      borderColor: isDark ? colors.borderStrong : colors.contactsAddBtnBorder,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    ctaText: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.contactsAddBtnText,
    },
    btnPressed: {
      opacity: 0.75,
      transform: [{ scale: 0.95 }],
    },
  });
