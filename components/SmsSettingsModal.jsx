import React, { useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { layout, useAppTheme } from "../constants/theme";
import {
  DEFAULT_SMS_SETTINGS,
  MAX_CUSTOM_SMS_LENGTH,
  SMS_INTERVAL_OPTIONS,
  SMS_MAX_UPDATES_OPTIONS,
  normalizeSmsSettings,
  saveSmsSettings,
} from "../services/storageService";

export default function SmsSettingsModal({
  visible,
  settings,
  onClose,
  onSave,
}) {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [singleMessage, setSingleMessage] = useState(
    DEFAULT_SMS_SETTINGS.singleMessage
  );
  const [liveMessage, setLiveMessage] = useState(
    DEFAULT_SMS_SETTINGS.liveMessage
  );
  const [intervalMinutes, setIntervalMinutes] = useState(
    DEFAULT_SMS_SETTINGS.intervalMinutes
  );
  const [maxUpdates, setMaxUpdates] = useState(DEFAULT_SMS_SETTINGS.maxUpdates);
  const [focusedField, setFocusedField] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const normalized = normalizeSmsSettings(settings);
    setSingleMessage(normalized.singleMessage);
    setLiveMessage(normalized.liveMessage);
    setIntervalMinutes(normalized.intervalMinutes);
    setMaxUpdates(normalized.maxUpdates);
    setFocusedField(null);
  }, [settings, visible]);

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const saved = await saveSmsSettings({
        mode: settings?.mode ?? DEFAULT_SMS_SETTINGS.mode,
        singleMessage,
        liveMessage,
        intervalMinutes,
        maxUpdates,
      });
      if (typeof onSave === "function") {
        onSave(saved);
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const totalMinutes = intervalMinutes * maxUpdates;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      statusBarTranslucent={true}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>SMS Settings</Text>
              <Text style={styles.subtitle}>
                Customize alert messages and periodic timing
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              disabled={isSaving}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Close SMS Settings"
            >
              <Text style={styles.closeBtnText}>Close</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Default (Single) SMS Message */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Default SMS Message</Text>
                <TouchableOpacity
                  onPress={() =>
                    setSingleMessage(DEFAULT_SMS_SETTINGS.singleMessage)
                  }
                  disabled={isSaving}
                  activeOpacity={0.7}
                >
                  <Text style={styles.resetText}>Reset</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={[
                  styles.input,
                  focusedField === "single" && styles.inputFocused,
                ]}
                value={singleMessage}
                onChangeText={setSingleMessage}
                onFocus={() => setFocusedField("single")}
                onBlur={() => setFocusedField(null)}
                placeholder={DEFAULT_SMS_SETTINGS.singleMessage}
                placeholderTextColor={colors.textMuted}
                maxLength={MAX_CUSTOM_SMS_LENGTH}
                multiline={true}
                textAlignVertical="top"
                editable={!isSaving}
              />
            </View>

            {/* Live SMS Message */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Live SMS Message</Text>
                <TouchableOpacity
                  onPress={() =>
                    setLiveMessage(DEFAULT_SMS_SETTINGS.liveMessage)
                  }
                  disabled={isSaving}
                  activeOpacity={0.7}
                >
                  <Text style={styles.resetText}>Reset</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={[
                  styles.input,
                  focusedField === "live" && styles.inputFocused,
                ]}
                value={liveMessage}
                onChangeText={setLiveMessage}
                onFocus={() => setFocusedField("live")}
                onBlur={() => setFocusedField(null)}
                placeholder={DEFAULT_SMS_SETTINGS.liveMessage}
                placeholderTextColor={colors.textMuted}
                maxLength={MAX_CUSTOM_SMS_LENGTH}
                multiline={true}
                textAlignVertical="top"
                editable={!isSaving}
              />
            </View>

            {/* Update Interval */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Update Interval</Text>
              <View style={styles.chipRow}>
                {SMS_INTERVAL_OPTIONS.map((mins) => {
                  const active = intervalMinutes === mins;
                  return (
                    <TouchableOpacity
                      key={mins}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setIntervalMinutes(mins)}
                      disabled={isSaving}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {mins} min
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Max Updates */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Max Updates</Text>
              <View style={styles.chipRow}>
                {SMS_MAX_UPDATES_OPTIONS.map((count) => {
                  const active = maxUpdates === count;
                  return (
                    <TouchableOpacity
                      key={count}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setMaxUpdates(count)}
                      disabled={isSaving}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {count}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.summaryText}>
                {maxUpdates} updates every {intervalMinutes} min ({totalMinutes}{" "}
                min total)
              </Text>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.saveBtn, isSaving && styles.btnDisabled]}
              onPress={handleSave}
              disabled={isSaving}
              activeOpacity={0.85}
            >
              <Text style={styles.saveBtnText}>
                {isSaving ? "Saving..." : "Save Settings"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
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
      paddingTop: 16,
      paddingBottom: 6,
    },
    fieldGroup: {
      marginBottom: 16,
    },
    labelRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
    },
    label: {
      fontSize: 12.5,
      fontWeight: "600",
      color: colors.textMuted,
      marginBottom: 8,
    },
    resetText: {
      fontSize: 12.5,
      fontWeight: "600",
      color: colors.textPrimary,
      marginBottom: 8,
    },
    input: {
      minHeight: 74,
      backgroundColor: colors.modalInputBg,
      borderWidth: 1,
      borderColor: colors.modalInputBorder,
      borderRadius: layout.radii.control,
      paddingHorizontal: 12,
      paddingTop: 10,
      paddingBottom: 10,
      color: colors.textPrimary,
      fontSize: 14.5,
      lineHeight: 20,
    },
    inputFocused: {
      borderColor: colors.borderStrong,
    },
    chipRow: {
      flexDirection: "row",
      gap: 8,
    },
    chip: {
      flex: 1,
      height: 40,
      borderRadius: layout.radii.control,
      backgroundColor: isDark ? colors.modalInputBg : colors.chipBg,
      borderWidth: 1,
      borderColor: colors.chipBorder,
      alignItems: "center",
      justifyContent: "center",
    },
    chipActive: {
      backgroundColor: isDark ? colors.surfaceElevated : colors.chipActiveBg,
      borderColor: isDark ? colors.borderStrong : colors.chipActiveBorder,
    },
    chipText: {
      fontSize: 13.5,
      fontWeight: "600",
      color: isDark ? colors.textMuted : colors.chipText,
    },
    chipTextActive: {
      color: isDark ? colors.textPrimary : colors.chipActiveText,
      fontWeight: "700",
    },
    summaryText: {
      fontSize: 12.5,
      color: colors.textMuted,
      marginTop: 8,
    },
    footer: {
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 16,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    saveBtn: {
      backgroundColor: colors.contactsAddBtnBg,
      borderWidth: colors.contactsAddBtnBorderWidth,
      borderColor: colors.contactsAddBtnBorder,
      height: layout.controlHeight,
      borderRadius: layout.radii.control,
      alignItems: "center",
      justifyContent: "center",
    },
    btnDisabled: {
      opacity: 0.65,
    },
    saveBtnText: {
      color: colors.contactsAddBtnText,
      fontSize: 15,
      fontWeight: "700",
    },
  });
