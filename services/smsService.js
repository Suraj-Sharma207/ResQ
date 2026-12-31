import { Platform } from "react-native";
import { sendDirectSms } from "../modules/expo-direct-sms"; // Import YOUR module

const sanitizePhoneNumber = (rawNumber) => {
  if (rawNumber == null) return { cleanNumber: "", digits: "" };
  const trimmed = String(rawNumber).trim();
  const hasLeadingPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  return {
    cleanNumber: hasLeadingPlus ? `+${digits}` : digits,
    digits,
  };
};

export const sendSMS = async (contacts, message) => {
  if (Platform.OS !== "android") return;

  if (!contacts || contacts.length === 0) return;

  try {
    const finalMessage =
      typeof message === "string" && message.trim().length > 0
        ? message.trim()
        : "Emergency Alert from ResQ!";

    for (const contact of contacts) {
      const rawNumber = typeof contact === "object" && contact !== null ? contact.phone : contact;
      const { cleanNumber, digits } = sanitizePhoneNumber(rawNumber);

      if (!cleanNumber || digits.length < 7) {
        if (__DEV__) {
          console.warn("[SMS] Skipping empty or invalid phone number.");
        }
        continue;
      }

      try {
        // Call custom native SMS module
        await sendDirectSms(cleanNumber, finalMessage);
        if (__DEV__) {
          const masked = cleanNumber.length > 4
            ? `${cleanNumber.slice(0, 3)}****${cleanNumber.slice(-2)}`
            : "****";
          console.log(`[SMS] Successfully dispatched alert to ${masked}`);
        }
      } catch (err) {
        if (__DEV__) {
          const masked = cleanNumber.length > 4
            ? `${cleanNumber.slice(0, 3)}****${cleanNumber.slice(-2)}`
            : "****";
          console.warn(`[SMS] Dispatch failed for ${masked}:`, err?.message || err);
        }
      }
    }
  } catch (error) {
    if (__DEV__) {
      console.error("SMS Service error:", error);
    }
  }
};