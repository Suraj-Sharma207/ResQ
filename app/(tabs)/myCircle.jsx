import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { getLocalContacts, saveLocalContacts } from "../../services/storageService";
import { layout, useAppTheme } from "../../constants/theme";

const MAX_NAME_LENGTH = 50;
const PHONE_DIGIT_COUNT = 10;

export default function MyCircle() {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const headerTopPadding = Math.max(
    insets.top + layout.headerTopOffset,
    Math.round(screenHeight * layout.topMarginRatio)
  );
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [contacts, setContacts] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [focusedField, setFocusedField] = useState(null);

  // Load contacts when the screen opens
  useEffect(() => {
    fetchContacts();
  }, []);

  // --- 1. FETCH CONTACTS (Local Storage) ---
  const fetchContacts = async () => {
    const localContacts = await getLocalContacts();
    setContacts(localContacts);
  };

  // --- 2. ADD CONTACT (Atomic Read-Modify-Write) ---
  const addContact = async () => {
    if (isProcessing) return;

    const trimmedName = name.trim();
    const digitsOnly = phone.replace(/\D/g, "");

    if (!trimmedName) {
      setErrorMessage("Please enter a contact name.");
      return;
    }

    if (trimmedName.length > MAX_NAME_LENGTH) {
      setErrorMessage(`Name must be ${MAX_NAME_LENGTH} characters or fewer.`);
      return;
    }

    if (digitsOnly.length !== PHONE_DIGIT_COUNT) {
      setErrorMessage(`Phone number must be exactly ${PHONE_DIGIT_COUNT} digits.`);
      return;
    }

    setErrorMessage("");
    setIsProcessing(true);
    try {
      const current = await getLocalContacts();
      const newContact = {
        id: Date.now().toString(),
        name: trimmedName,
        phone: digitsOnly,
      };

      const updated = [...current, newContact];
      await saveLocalContacts(updated);
      setContacts(updated);
      setName("");
      setPhone("");
    } catch (e) {
      console.error("Failed to add contact", e);
      setErrorMessage("Could not save contact. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  // --- 3. DELETE CONTACT (Atomic Read-Modify-Write) ---
  const deleteContact = async (id) => {
    if (isProcessing) return;

    setIsProcessing(true);
    try {
      const current = await getLocalContacts();
      const updated = current.filter((c) => c.id !== id);
      await saveLocalContacts(updated);
      setContacts(updated);
    } catch (e) {
      console.error("Failed to delete contact", e);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <View style={styles.screen}>
      {/* Subtle background decorative shapes matching the reference */}
      {colors.showDecorativeCircles && (
        <>
          <View style={styles.decorCircleTop1} pointerEvents="none" />
          <View style={styles.decorCircleTop2} pointerEvents="none" />
          <View style={styles.decorCircleBottom} pointerEvents="none" />
        </>
      )}

      <SafeAreaView style={styles.safeArea} edges={["left", "right"]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={[
            styles.keyboardAvoid,
            { paddingTop: headerTopPadding },
          ]}
        >
          {/* Header section */}
          <View style={styles.header}>
            <Text style={styles.title}>Add Contact</Text>
            <Text style={styles.subtitle}>
              Save trusted numbers for emergency alerts
            </Text>
          </View>

          {/* Form section */}
          <View style={styles.formContainer}>
            {/* Name Input with icon and divider */}
            <View
              style={[
                styles.inputRow,
                focusedField === "name" && styles.inputRowFocused,
              ]}
            >
              <View style={styles.iconContainer}>
                <Ionicons name="person-outline" size={20} color={colors.contactsInputIcon} />
              </View>
              <View style={styles.divider} />
              <TextInput
                placeholder="Name"
                placeholderTextColor={colors.contactsPlaceholder}
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  if (errorMessage) setErrorMessage("");
                }}
                onFocus={() => setFocusedField("name")}
                onBlur={() => setFocusedField(null)}
                maxLength={MAX_NAME_LENGTH}
                style={styles.textInput}
                editable={!isProcessing}
                autoCapitalize="words"
              />
            </View>

            {/* Phone Input with icon and divider */}
            <View
              style={[
                styles.inputRow,
                focusedField === "phone" && styles.inputRowFocused,
              ]}
            >
              <View style={styles.iconContainer}>
                <Ionicons name="call-outline" size={20} color={colors.contactsInputIcon} />
              </View>
              <View style={styles.divider} />
              <TextInput
                placeholder="Phone (10 digits)"
                placeholderTextColor={colors.contactsPlaceholder}
                value={phone}
                onChangeText={(text) => {
                  setPhone(text.replace(/\D/g, "").slice(0, PHONE_DIGIT_COUNT));
                  if (errorMessage) setErrorMessage("");
                }}
                onFocus={() => setFocusedField("phone")}
                onBlur={() => setFocusedField(null)}
                maxLength={PHONE_DIGIT_COUNT}
                style={[styles.textInput, styles.tabularText]}
                keyboardType="number-pad"
                editable={!isProcessing}
              />
            </View>

            {errorMessage ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={colors.errorBannerText} />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* Add Contact Button */}
            <TouchableOpacity
              style={[styles.addBtn, isProcessing && styles.addBtnDisabled]}
              onPress={addContact}
              disabled={isProcessing}
              activeOpacity={0.88}
            >
              <Text style={styles.addBtnText}>
                {isProcessing ? "Saving..." : "Add Contact"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Saved Contacts Section */}
          {contacts.length > 0 && (
            <View style={styles.contactsSection}>
              <Text style={styles.contactsSectionTitle}>
                Saved Contacts ({contacts.length})
              </Text>
              <FlatList
                data={contacts}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                  styles.listContent,
                  { paddingBottom: 120 + insets.bottom },
                ]}
                renderItem={({ item }) => (
                  <View style={styles.contactCard}>
                    <View style={styles.avatarMini}>
                      <Ionicons name="person" size={16} color={colors.contactAvatarIcon} />
                    </View>
                    <View style={styles.contactInfo}>
                      <Text style={styles.contactName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={[styles.contactPhone, styles.tabularText]}>
                        {item.phone}
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => deleteContact(item.id)}
                      disabled={isProcessing}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={styles.deleteBtn}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={17}
                        color={colors.contactDeleteIcon}
                      />
                    </TouchableOpacity>
                  </View>
                )}
              />
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.contactsBg,
    },
    safeArea: {
      flex: 1,
    },
    keyboardAvoid: {
      flex: 1,
      paddingHorizontal: layout.gutter,
    },

    // Subtle background watermark shapes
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

    // Header styles
    header: {
      marginBottom: 20,
    },
    title: {
      ...layout.typography.title,
      color: colors.contactsTitle,
      marginBottom: 4,
    },
    subtitle: {
      ...layout.typography.subtitle,
      color: colors.contactsSubtitle,
    },

    // Form card (shared dynamic layout across Light and Dark Mode)
    formContainer: {
      backgroundColor: colors.cardBg,
      borderRadius: layout.radii.card,
      borderWidth: colors.cardBorderWidth,
      borderColor: colors.cardBorder,
      padding: 16,
      marginBottom: 20,
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0 : colors.cardShadowOpacity,
      shadowRadius: 8,
      elevation: isDark ? 0 : 2,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      height: layout.controlHeight,
      backgroundColor: colors.contactsInputBg,
      borderWidth: 1,
      borderColor: colors.contactsInputBorder,
      borderRadius: layout.radii.control,
      paddingHorizontal: 14,
      marginBottom: 14,
    },
    inputRowFocused: {
      borderColor: colors.borderStrong,
    },
    iconContainer: {
      width: 26,
      alignItems: "center",
      justifyContent: "center",
    },
    divider: {
      width: 1,
      height: 20,
      backgroundColor: colors.contactsInputDivider,
      marginHorizontal: 10,
    },
    textInput: {
      flex: 1,
      height: "100%",
      color: colors.contactsInputText,
      fontSize: 15,
      paddingVertical: 0,
    },
    tabularText: {
      fontVariant: ["tabular-nums"],
    },

    errorBanner: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.errorBannerBg,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 10,
      marginBottom: 10,
    },
    errorText: {
      color: colors.errorBannerText,
      fontSize: 13,
      marginLeft: 6,
      flex: 1,
    },

    // Add Contact Button
    addBtn: {
      backgroundColor: colors.contactsAddBtnBg,
      borderWidth: colors.contactsAddBtnBorderWidth,
      borderColor: colors.contactsAddBtnBorder,
      height: layout.controlHeight,
      borderRadius: layout.radii.control,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 6,
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: colors.contactsAddBtnShadowOpacity,
      shadowRadius: 6,
      elevation: isDark ? 0 : 2,
    },
    addBtnDisabled: {
      opacity: 0.75,
    },
    addBtnText: {
      color: colors.contactsAddBtnText,
      fontSize: 15,
      fontWeight: "700",
      letterSpacing: 0.2,
    },

    // Contacts List Section
    contactsSection: {
      flex: 1,
      marginTop: 10,
    },
    contactsSectionTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.contactsSectionTitle,
      marginBottom: 10,
      letterSpacing: 0.2,
    },
    listContent: {
      paddingTop: 2,
    },
    contactCard: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.contactCardBg,
      borderWidth: 1,
      borderColor: colors.contactCardBorder,
      borderRadius: layout.radii.card,
      paddingVertical: 12,
      paddingHorizontal: 14,
      marginBottom: 10,
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0 : colors.cardShadowOpacity,
      shadowRadius: 8,
      elevation: isDark ? 0 : 2,
    },
    avatarMini: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.contactAvatarBg,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 12,
    },
    contactInfo: {
      flex: 1,
    },
    contactName: {
      color: colors.contactName,
      fontSize: 15,
      fontWeight: "600",
    },
    contactPhone: {
      color: colors.contactPhone,
      fontSize: 13,
      marginTop: 2,
    },
    deleteBtn: {
      width: 34,
      height: 34,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 10,
      backgroundColor: colors.contactDeleteBg,
    },
  });