import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  InteractionManager,
  KeyboardAvoidingView,
  NativeModules,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";

import {
  getLocalContacts,
  getLocalProfile,
  saveLocalProfile,
} from "../../services/storageService";
import { layout, useAppTheme } from "../../constants/theme";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const BLOOD_GROUP_ROWS = [BLOOD_GROUPS.slice(0, 4), BLOOD_GROUPS.slice(4, 8)];
const MAX_NAME_LENGTH = 50;
const MIN_PHONE_DIGITS = 7;
const MAX_PHONE_DIGITS = 15; // ITU-T E.164 max digits
const MAX_PHONE_INPUT_LENGTH = 20; // Allows leading '+' and spacing/hyphens
const MAX_ADDRESS_LENGTH = 150;
const MAX_ALLERGIES_LENGTH = 120;
const MAX_NOTE_LENGTH = 300;
const NAME_REGEX = /^[A-Za-z\s.'-]+$/;
const PHONE_REGEX = /^\+?\d{7,15}$/;

const sanitizePhoneInput = (text) => {
  const cleaned = text.replace(/[^\d+\s-]/g, "");
  const hasLeadingPlus = cleaned.startsWith("+");
  const body = (hasLeadingPlus ? cleaned.slice(1) : cleaned).replace(/\+/g, "");
  let digitCount = 0;
  let limited = "";
  for (const ch of body) {
    if (/\d/.test(ch)) {
      if (digitCount >= MAX_PHONE_DIGITS) continue;
      digitCount += 1;
    }
    limited += ch;
  }
  return hasLeadingPlus ? `+${limited}` : limited;
};

const normalizePhone = (trimmedPhone) => {
  return trimmedPhone.replace(/[\s-]/g, "");
};

const EMPTY_PROFILE = {
  name: "ResQ User",
  phone: "",
  address: "",
  bloodGroup: "",
  allergies: "",
  note: "",
  photo: "",
};

export default function Profile() {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const headerTopPadding = Math.max(
    insets.top + layout.headerTopOffset,
    Math.round(screenHeight * layout.topMarginRatio)
  );
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const router = useRouter();
  const { emergency } = useLocalSearchParams();

  const [contacts, setContacts] = useState([]);
  const [userData, setUserData] = useState(EMPTY_PROFILE);
  const [draft, setDraft] = useState(EMPTY_PROFILE);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [errorField, setErrorField] = useState(null);
  const [focusedField, setFocusedField] = useState(null);

  const isEditingRef = useRef(isEditing);
  const userDataRef = useRef(userData);
  const contactsRef = useRef(contacts);

  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);

  useEffect(() => {
    userDataRef.current = userData;
  }, [userData]);

  useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);

  // Reload profile and contacts after tab transition completes to keep slides smooth
  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      const task = InteractionManager.runAfterInteractions(async () => {
        const [localProfile, localContacts] = await Promise.all([
          getLocalProfile(),
          getLocalContacts(),
        ]);
        if (!isActive) return;

        if (localProfile) {
          const normalized = { ...EMPTY_PROFILE, ...localProfile };
          if (JSON.stringify(normalized) !== JSON.stringify(userDataRef.current)) {
            setUserData(normalized);
            if (!isEditingRef.current) {
              setDraft(normalized);
            }
          }
        }

        const nextContacts = localContacts || [];
        if (JSON.stringify(nextContacts) !== JSON.stringify(contactsRef.current)) {
          setContacts(nextContacts);
        }
      });

      return () => {
        isActive = false;
        task.cancel();

        if (emergency === "true") {
          if (Platform.OS === "android") {
            const setMode = NativeModules.CrashSensor?.setCrashAlertMode;
            if (typeof setMode === "function") {
              try {
                setMode(false);
              } catch (err) {
                console.warn("Failed to clear crash alert mode:", err);
              }
            }
          }
          router.setParams({ emergency: undefined });
        }
      };
    }, [emergency, router])
  );

  const enterEditMode = () => {
    setDraft({
      name: userData.name || "ResQ User",
      phone: userData.phone || "",
      address: userData.address || "",
      bloodGroup: userData.bloodGroup || "",
      allergies: userData.allergies || "",
      note: userData.note || "",
      photo: userData.photo || "",
    });
    setErrorMessage("");
    setErrorField(null);
    setFocusedField(null);
    setIsEditing(true);
  };

  const handleCancel = () => {
    if (isSaving) return;
    setDraft({ ...EMPTY_PROFILE, ...userData });
    setErrorMessage("");
    setErrorField(null);
    setFocusedField(null);
    setIsEditing(false);
  };

  const updateDraft = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    if (errorMessage) {
      setErrorMessage("");
      setErrorField(null);
    }
  };

  const setValidationError = (field, message) => {
    setErrorField(field);
    setErrorMessage(message);
  };

  const handleSave = async () => {
    if (isSaving) return;

    const trimmedName = (draft.name || "").trim();
    const trimmedPhone = (draft.phone || "").trim();
    const trimmedAddress = (draft.address || "").trim();
    const trimmedBloodGroup = (draft.bloodGroup || "").trim();
    const trimmedAllergies = (draft.allergies || "").trim();
    const trimmedNote = (draft.note || "").trim();

    if (!trimmedName) {
      setValidationError("name", "Please enter your name.");
      return;
    }
    if (trimmedName.length < 2) {
      setValidationError("name", "Name must be at least 2 characters.");
      return;
    }
    if (trimmedName.length > MAX_NAME_LENGTH) {
      setValidationError("name", `Name must be ${MAX_NAME_LENGTH} characters or fewer.`);
      return;
    }
    if (!NAME_REGEX.test(trimmedName)) {
      setValidationError("name", "Name can only contain letters, spaces, dots, hyphens, and apostrophes.");
      return;
    }

    let formattedPhone = "";
    if (trimmedPhone) {
      const compactPhone = trimmedPhone.replace(/[\s-]/g, "");
      if (!PHONE_REGEX.test(compactPhone)) {
        setValidationError(
          "phone",
          `Enter a valid phone number (${MIN_PHONE_DIGITS}–${MAX_PHONE_DIGITS} digits, optional + country code).`
        );
        return;
      }
      formattedPhone = normalizePhone(trimmedPhone);
    }

    if (trimmedAddress) {
      if (trimmedAddress.length < 5) {
        setValidationError("address", "Address must be at least 5 characters.");
        return;
      }
      if (trimmedAddress.length > MAX_ADDRESS_LENGTH) {
        setValidationError("address", `Address must be ${MAX_ADDRESS_LENGTH} characters or fewer.`);
        return;
      }
    }

    if (trimmedBloodGroup && !BLOOD_GROUPS.includes(trimmedBloodGroup)) {
      setValidationError("bloodGroup", "Please select a valid blood group.");
      return;
    }

    if (trimmedAllergies.length > MAX_ALLERGIES_LENGTH) {
      setValidationError("allergies", `Allergies must be ${MAX_ALLERGIES_LENGTH} characters or fewer.`);
      return;
    }

    if (trimmedNote.length > MAX_NOTE_LENGTH) {
      setValidationError("note", `Notes must be ${MAX_NOTE_LENGTH} characters or fewer.`);
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    setErrorField(null);
    try {
      const current = (await getLocalProfile()) || {};
      const updated = {
        ...current,
        name: trimmedName,
        photo: draft.photo || "",
        phone: formattedPhone,
        address: trimmedAddress,
        bloodGroup: trimmedBloodGroup,
        allergies: trimmedAllergies,
        note: trimmedNote,
      };
      await saveLocalProfile(updated);
      const normalized = { ...EMPTY_PROFILE, ...updated };
      setUserData(normalized);
      setDraft(normalized);
      setFocusedField(null);
      setIsEditing(false);
    } catch (e) {
      console.error("Failed to save profile", e);
      setValidationError(null, "Could not save changes. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const pickPhoto = async () => {
    if (!isEditing || isSaving) return;
    try {
      const currentPermission = await ImagePicker.getMediaLibraryPermissionsAsync();
      let granted = currentPermission.granted;
      if (!granted) {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        granted = permission.granted;
      }
      if (!granted) {
        Alert.alert(
          "Permission Required",
          "Please allow access to photos to update your profile picture."
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        updateDraft("photo", result.assets[0].uri);
      }
    } catch (err) {
      console.error("Error picking photo", err);
      Alert.alert("Error", "Could not select photo.");
    }
  };

  const displayedPhoto = isEditing ? draft.photo : userData.photo;

  return (
    <LinearGradient colors={colors.profileGradient} style={styles.container}>
      {/* Ambient background watermark shapes */}
      {colors.showDecorativeCircles && (
        <>
          <View style={styles.decorCircleTop1} pointerEvents="none" />
          <View style={styles.decorCircleBottom} pointerEvents="none" />
        </>
      )}

      <SafeAreaView style={styles.safeArea} edges={["left", "right"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingTop: headerTopPadding,
                paddingBottom: 120 + insets.bottom,
              },
            ]}
          >
            {/* Row 1: Dedicated Top Action Bar */}
            <View style={styles.topActionBar}>
              {isEditing ? (
                <>
                  <TouchableOpacity
                    style={styles.cancelAction}
                    onPress={handleCancel}
                    disabled={isSaving}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.cancelActionText}>Cancel</Text>
                  </TouchableOpacity>

                  <View style={styles.editModeTitleWrap} pointerEvents="none">
                    <Text style={styles.editModeTitle} numberOfLines={1}>
                      Edit Profile
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={[styles.saveAction, isSaving && styles.btnDisabled]}
                    onPress={handleSave}
                    disabled={isSaving}
                    activeOpacity={0.82}
                  >
                    {isSaving ? (
                      <ActivityIndicator
                        size="small"
                        color={colors.headerSaveText}
                      />
                    ) : (
                      <Text style={styles.saveActionText}>Save</Text>
                    )}
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.screenTitle}>Profile</Text>

                  <TouchableOpacity
                    style={styles.editPill}
                    onPress={enterEditMode}
                    activeOpacity={0.78}
                  >
                    <Text style={styles.editPillText}>Edit</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>

            {/* Row 2: Clean Identity Block */}
            {isEditing ? (
              <View style={styles.identityEditBlock}>
                <TouchableOpacity
                  style={styles.avatarContainerEdit}
                  onPress={pickPhoto}
                  activeOpacity={0.85}
                  disabled={isSaving}
                >
                  {displayedPhoto ? (
                    <Image
                      source={{ uri: displayedPhoto }}
                      style={styles.avatarImageEdit}
                    />
                  ) : (
                    <View style={styles.avatarPlaceholderEdit}>
                      <Ionicons
                        name="person"
                        size={38}
                        color={colors.avatarIcon}
                      />
                    </View>
                  )}
                  <View style={styles.cameraIconBadge}>
                    <Ionicons
                      name="camera"
                      size={13}
                      color={colors.avatarIcon}
                    />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.changePhotoBtn}
                  onPress={pickPhoto}
                  disabled={isSaving}
                  activeOpacity={0.75}
                >
                  <Text style={styles.changePhotoText}>Change photo</Text>
                </TouchableOpacity>

                {draft.photo ? (
                  <TouchableOpacity
                    style={styles.removePhotoBtn}
                    onPress={() => updateDraft("photo", "")}
                    disabled={isSaving}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.removePhotoText}>Remove photo</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <View style={styles.identityViewRow}>
                <TouchableOpacity
                  style={styles.avatarContainerView}
                  onPress={enterEditMode}
                  activeOpacity={0.85}
                >
                  {displayedPhoto ? (
                    <Image
                      source={{ uri: displayedPhoto }}
                      style={styles.avatarImageView}
                    />
                  ) : (
                    <View style={styles.avatarPlaceholderView}>
                      <Ionicons
                        name="person"
                        size={30}
                        color={colors.avatarIcon}
                      />
                    </View>
                  )}
                </TouchableOpacity>

                <View style={styles.identityTextContainer}>
                  <Text style={styles.userName} numberOfLines={1}>
                    {userData.name || "ResQ User"}
                  </Text>
                  <Text style={styles.userSubtitle}>Safety profile</Text>
                </View>
              </View>
            )}

            {/* Inline validation error banner */}
            {isEditing && errorMessage ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={colors.errorBannerText} />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* --- PERSONAL INFO CARD (Edit Mode only) --- */}
            {isEditing && (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderLeft}>
                    <View style={styles.headerIconBg}>
                      <Ionicons
                        name="person"
                        size={18}
                        color={colors.cardHeaderIcon}
                      />
                    </View>
                    <Text style={styles.cardTitle}>Personal Info</Text>
                  </View>
                </View>

                <View style={styles.itemRow}>
                  <View style={styles.itemIconBg}>
                    <Ionicons
                      name="id-card"
                      size={15}
                      color={colors.itemIcon}
                    />
                  </View>
                  <View style={styles.itemTextContainer}>
                    <Text style={styles.itemLabel}>Full Name</Text>
                    <TextInput
                      style={[
                        styles.inlineInput,
                        focusedField === "name" && styles.inputFocused,
                        errorField === "name" && styles.inputError,
                      ]}
                      value={draft.name}
                      onChangeText={(text) => updateDraft("name", text)}
                      onFocus={() => setFocusedField("name")}
                      onBlur={() => setFocusedField(null)}
                      placeholder="ResQ User"
                      placeholderTextColor={colors.textMuted}
                      maxLength={MAX_NAME_LENGTH}
                      editable={!isSaving}
                    />
                  </View>
                </View>
              </View>
            )}

            {/* --- 1. PARENTS DETAILS CARD --- */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.headerIconBg}>
                    <Ionicons name="people" size={18} color={colors.cardHeaderIcon} />
                  </View>
                  <Text style={styles.cardTitle}>Parents Details</Text>
                </View>
              </View>

              {/* Phone */}
              <View style={styles.itemRow}>
                <View style={styles.itemIconBg}>
                  <Ionicons name="call" size={15} color={colors.itemIcon} />
                </View>
                <View style={styles.itemTextContainer}>
                  <Text style={styles.itemLabel}>Phone</Text>
                  {isEditing ? (
                    <TextInput
                      style={[
                        styles.inlineInput,
                        focusedField === "phone" && styles.inputFocused,
                        errorField === "phone" && styles.inputError,
                      ]}
                      value={draft.phone}
                      onChangeText={(text) => updateDraft("phone", sanitizePhoneInput(text))}
                      onFocus={() => setFocusedField("phone")}
                      onBlur={() => setFocusedField(null)}
                      placeholder="e.g. +91 9876543210"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="phone-pad"
                      maxLength={MAX_PHONE_INPUT_LENGTH}
                      editable={!isSaving}
                    />
                  ) : (
                    <Text style={styles.itemValue}>{userData.phone || "Not set"}</Text>
                  )}
                </View>
              </View>

              <View style={styles.itemDivider} />

              {/* Address */}
              <View style={styles.itemRow}>
                <View style={styles.itemIconBg}>
                  <Ionicons name="location" size={15} color={colors.itemIcon} />
                </View>
                <View style={styles.itemTextContainer}>
                  <Text style={styles.itemLabel}>Address</Text>
                  {isEditing ? (
                    <TextInput
                      style={[
                        styles.inlineInput,
                        focusedField === "address" && styles.inputFocused,
                        errorField === "address" && styles.inputError,
                      ]}
                      value={draft.address}
                      onChangeText={(text) => updateDraft("address", text)}
                      onFocus={() => setFocusedField("address")}
                      onBlur={() => setFocusedField(null)}
                      placeholder="e.g. 123 MG Road, Kolkata"
                      placeholderTextColor={colors.textMuted}
                      maxLength={MAX_ADDRESS_LENGTH}
                      editable={!isSaving}
                    />
                  ) : (
                    <Text style={styles.itemValue}>{userData.address || "Not set"}</Text>
                  )}
                </View>
              </View>
            </View>

            {/* --- 2. MEDICAL INFO CARD --- */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View
                    style={[
                      styles.headerIconBg,
                      { backgroundColor: colors.medicalHeaderIconBg },
                    ]}
                  >
                    <Ionicons
                      name="medical"
                      size={18}
                      color={colors.medicalHeaderIcon}
                    />
                  </View>
                  <Text style={styles.cardTitle}>Medical Info</Text>
                </View>
              </View>

              {/* Blood Group */}
              <View style={styles.itemRowTop}>
                <View style={[styles.itemIconBg, styles.itemIconTop]}>
                  <Ionicons name="water" size={15} color={colors.itemIcon} />
                </View>
                <View style={styles.itemTextContainer}>
                  <Text style={styles.itemLabel}>Blood Group</Text>
                  {isEditing ? (
                    <View style={styles.bloodGroupGrid}>
                      {BLOOD_GROUP_ROWS.map((row, rowIndex) => (
                        <View key={rowIndex} style={styles.bloodGroupRow}>
                          {row.map((bg) => {
                            const isSelected = draft.bloodGroup === bg;
                            return (
                              <TouchableOpacity
                                key={bg}
                                style={[
                                  styles.bloodGroupChip,
                                  isSelected && styles.bloodGroupChipActive,
                                ]}
                                onPress={() =>
                                  updateDraft("bloodGroup", isSelected ? "" : bg)
                                }
                                activeOpacity={0.75}
                                disabled={isSaving}
                              >
                                <Text
                                  style={[
                                    styles.bloodGroupChipText,
                                    isSelected && styles.bloodGroupChipTextActive,
                                  ]}
                                >
                                  {bg}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text
                      style={[
                        styles.itemValue,
                        userData.bloodGroup ? styles.bloodGroupHighlight : null,
                      ]}
                    >
                      {userData.bloodGroup || "-"}
                    </Text>
                  )}
                </View>
              </View>

              <View style={styles.itemDivider} />

              {/* Allergies */}
              <View style={styles.itemRow}>
                <View style={styles.itemIconBg}>
                  <Ionicons name="flower" size={15} color={colors.itemIcon} />
                </View>
                <View style={styles.itemTextContainer}>
                  <Text style={styles.itemLabel}>Allergies</Text>
                  {isEditing ? (
                    <TextInput
                      style={[
                        styles.inlineInput,
                        focusedField === "allergies" && styles.inputFocused,
                        errorField === "allergies" && styles.inputError,
                      ]}
                      value={draft.allergies}
                      onChangeText={(text) => updateDraft("allergies", text)}
                      onFocus={() => setFocusedField("allergies")}
                      onBlur={() => setFocusedField(null)}
                      placeholder="e.g. Peanuts, Penicillin (or None)"
                      placeholderTextColor={colors.textMuted}
                      maxLength={MAX_ALLERGIES_LENGTH}
                      editable={!isSaving}
                    />
                  ) : (
                    <Text style={styles.itemValue}>
                      {userData.allergies || "None"}
                    </Text>
                  )}
                </View>
              </View>

              <View style={styles.itemDivider} />

              {/* Notes */}
              <View style={styles.itemRowTop}>
                <View style={[styles.itemIconBg, styles.itemIconTop]}>
                  <Ionicons name="document-text" size={15} color={colors.itemIcon} />
                </View>
                <View style={styles.itemTextContainer}>
                  <Text style={styles.itemLabel}>Notes</Text>
                  {isEditing ? (
                    <TextInput
                      style={[
                        styles.inlineInput,
                        styles.multilineInput,
                        focusedField === "note" && styles.inputFocused,
                        errorField === "note" && styles.inputError,
                      ]}
                      value={draft.note}
                      onChangeText={(text) => updateDraft("note", text)}
                      onFocus={() => setFocusedField("note")}
                      onBlur={() => setFocusedField(null)}
                      placeholder="e.g. Asthmatic, wears contact lenses..."
                      placeholderTextColor={colors.textMuted}
                      multiline={true}
                      textAlignVertical="top"
                      maxLength={MAX_NOTE_LENGTH}
                      editable={!isSaving}
                    />
                  ) : (
                    <Text style={styles.itemValue}>
                      {userData.note || "No additional medical notes."}
                    </Text>
                  )}
                </View>
              </View>
            </View>

            {/* --- 3. EMERGENCY NETWORK CARD (always read-only) --- */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View
                    style={[
                      styles.headerIconBg,
                      { backgroundColor: colors.networkHeaderIconBg },
                    ]}
                  >
                    <Ionicons
                      name="shield-checkmark"
                      size={18}
                      color={colors.networkHeaderIcon}
                    />
                  </View>
                  <Text style={styles.cardTitle}>Emergency Network</Text>
                </View>
              </View>

              <Text style={styles.networkSubtitle}>
                You have {contacts.length} trusted{" "}
                {contacts.length === 1 ? "contact" : "contacts"} active.
              </Text>

              <TouchableOpacity
                style={styles.manageBtn}
                onPress={() => router.push("/myCircle")}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="people"
                  size={18}
                  color={colors.manageBtnText}
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.manageBtnText}>Manage Contacts</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    flex: {
      flex: 1,
    },
    safeArea: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: layout.gutter,
    },

    // Subtle ambient watermark rings
    decorCircleTop1: {
      position: "absolute",
      top: -60,
      right: -60,
      width: 230,
      height: 230,
      borderRadius: 115,
      borderWidth: 28,
      borderColor: colors.profileDecorBorderTop,
    },
    decorCircleBottom: {
      position: "absolute",
      bottom: 90,
      left: -70,
      width: 200,
      height: 200,
      borderRadius: 100,
      borderWidth: 24,
      borderColor: colors.profileDecorBorderBottom,
    },

    // Row 1: Dedicated Top Action Bar
    topActionBar: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 18,
      position: "relative",
    },
    screenTitle: {
      ...layout.typography.title,
      color: colors.profileNameText,
    },
    editPill: {
      height: layout.iconButtonSize,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.editPillBg,
      borderWidth: colors.editPillBorderWidth,
      borderColor: colors.editPillBorder,
      paddingHorizontal: 16,
      borderRadius: layout.radii.pill,
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: colors.settingsShadowOpacity,
      shadowRadius: 5,
      elevation: isDark ? 0 : 2,
    },
    editPillText: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.editPillText,
    },
    editModeTitleWrap: {
      position: "absolute",
      left: 92,
      right: 92,
      alignItems: "center",
      justifyContent: "center",
    },
    editModeTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: colors.profileNameText,
    },
    cancelAction: {
      minHeight: 38,
      paddingHorizontal: 14,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.headerCancelBg,
      borderWidth: colors.headerCancelBorderWidth,
      borderColor: colors.headerCancelBorder,
      alignItems: "center",
      justifyContent: "center",
    },
    cancelActionText: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.headerCancelText,
    },
    saveAction: {
      minHeight: 38,
      paddingHorizontal: 16,
      minWidth: 72,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.headerSaveBg,
      borderWidth: colors.headerSaveBorderWidth,
      borderColor: colors.headerSaveBorder,
      alignItems: "center",
      justifyContent: "center",
    },
    saveActionText: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.headerSaveText,
    },
    btnDisabled: {
      opacity: 0.65,
    },

    // Row 2: Identity Block (View Mode)
    identityViewRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 20,
    },
    avatarContainerView: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: colors.avatarBg,
      borderWidth: isDark ? 1 : 2,
      borderColor: colors.avatarBorder,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    avatarImageView: {
      width: "100%",
      height: "100%",
    },
    avatarPlaceholderView: {
      width: "100%",
      height: "100%",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.avatarBg,
    },
    identityTextContainer: {
      marginLeft: 14,
      flex: 1,
    },
    userName: {
      fontSize: 20,
      fontWeight: "700",
      color: colors.profileNameText,
    },
    userSubtitle: {
      ...layout.typography.subtitle,
      color: colors.profileSubtitleText,
      marginTop: 2,
    },

    // Row 2: Identity Block (Edit Mode)
    identityEditBlock: {
      alignItems: "center",
      marginTop: 4,
      marginBottom: 20,
    },
    avatarContainerEdit: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: colors.avatarBg,
      borderWidth: isDark ? 1 : 2,
      borderColor: colors.avatarBorder,
      alignItems: "center",
      justifyContent: "center",
      position: "relative",
      overflow: "visible",
    },
    avatarImageEdit: {
      width: "100%",
      height: "100%",
      borderRadius: 40,
    },
    avatarPlaceholderEdit: {
      width: "100%",
      height: "100%",
      borderRadius: 40,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.avatarBg,
    },
    cameraIconBadge: {
      position: "absolute",
      bottom: -2,
      right: -2,
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: colors.cameraBadgeBg,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: colors.cameraBadgeBorder,
    },
    changePhotoBtn: {
      marginTop: 10,
      paddingVertical: 4,
      paddingHorizontal: 10,
    },
    changePhotoText: {
      fontSize: 13.5,
      fontWeight: "600",
      color: colors.profileNameText,
    },
    removePhotoBtn: {
      marginTop: 2,
      paddingVertical: 2,
      paddingHorizontal: 10,
    },
    removePhotoText: {
      fontSize: 12.5,
      fontWeight: "500",
      color: colors.profileSubtitleText,
    },

    // Error Banner
    errorBanner: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.errorBannerBg,
      paddingVertical: 9,
      paddingHorizontal: 12,
      borderRadius: layout.radii.control,
      marginBottom: 14,
    },
    errorText: {
      color: colors.errorBannerText,
      fontSize: 13,
      marginLeft: 6,
      flex: 1,
    },

    // Cards
    card: {
      backgroundColor: colors.cardBg,
      borderRadius: layout.radii.card,
      borderWidth: colors.cardBorderWidth,
      borderColor: colors.cardBorder,
      padding: 16,
      marginBottom: 14,
      shadowColor: colors.shadowColor,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: colors.cardShadowOpacity,
      shadowRadius: 8,
      elevation: isDark ? 0 : 2,
    },
    cardHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    cardHeaderLeft: {
      flexDirection: "row",
      alignItems: "center",
    },
    headerIconBg: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.cardHeaderIconBg,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 10,
    },
    cardTitle: {
      fontSize: 16.5,
      fontWeight: "700",
      color: colors.cardTitle,
    },

    // Items inside card
    itemRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 4,
    },
    itemRowTop: {
      flexDirection: "row",
      alignItems: "flex-start",
      paddingVertical: 4,
    },
    itemIconBg: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.itemIconBg,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 12,
    },
    itemIconTop: {
      marginTop: 4,
    },
    itemTextContainer: {
      flex: 1,
    },
    itemLabel: {
      fontSize: 11.5,
      color: colors.itemLabel,
      fontWeight: "500",
    },
    itemValue: {
      fontSize: 14.5,
      color: colors.itemValue,
      fontWeight: "600",
      marginTop: 2,
    },
    bloodGroupHighlight: {
      color: colors.bloodGroupText,
      fontWeight: "700",
    },
    itemDivider: {
      height: 1,
      backgroundColor: colors.itemDivider,
      marginVertical: 10,
      marginLeft: 42,
    },

    // Inline inputs matching myCircle.jsx
    inlineInput: {
      height: layout.controlHeight,
      backgroundColor: colors.modalInputBg,
      borderWidth: 1,
      borderColor: colors.modalInputBorder,
      borderRadius: layout.radii.control,
      paddingHorizontal: 12,
      color: colors.itemValue,
      fontSize: 14.5,
      marginTop: 6,
    },
    multilineInput: {
      height: 88,
      paddingTop: 12,
      paddingBottom: 12,
    },
    inputFocused: {
      borderColor: colors.borderStrong,
    },
    inputError: {
      borderColor: colors.errorBannerText,
    },

    // Blood Group Chips (4 x 2 balanced grid shown while editing)
    bloodGroupGrid: {
      gap: 8,
      marginTop: 8,
    },
    bloodGroupRow: {
      flexDirection: "row",
      gap: 8,
    },
    bloodGroupChip: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: layout.radii.control,
      backgroundColor: colors.chipBg,
      borderWidth: 1,
      borderColor: colors.chipBorder,
      alignItems: "center",
      justifyContent: "center",
    },
    bloodGroupChipActive: {
      backgroundColor: colors.chipActiveBg,
      borderColor: colors.chipActiveBorder,
    },
    bloodGroupChipText: {
      fontSize: 13.5,
      fontWeight: "600",
      color: colors.chipText,
    },
    bloodGroupChipTextActive: {
      color: colors.chipActiveText,
      fontWeight: "700",
    },

    // Emergency Network Card specific
    networkSubtitle: {
      fontSize: 13,
      color: colors.networkSubtitle,
      marginBottom: 14,
      marginTop: 2,
    },
    manageBtn: {
      backgroundColor: colors.manageBtnBg,
      borderWidth: colors.manageBtnBorderWidth,
      borderColor: colors.manageBtnBorder,
      height: layout.controlHeight,
      borderRadius: layout.radii.control,
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      shadowColor: colors.manageBtnShadowColor,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: colors.manageBtnShadowOpacity,
      shadowRadius: 6,
      elevation: isDark ? 0 : 3,
    },
    manageBtnText: {
      color: colors.manageBtnText,
      fontSize: 15,
      fontWeight: "700",
    },
  });
