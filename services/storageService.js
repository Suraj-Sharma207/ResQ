// services/storageService.js
import AsyncStorage from '@react-native-async-storage/async-storage';

const CONTACTS_KEY = '@resq_contacts';
const PROFILE_KEY = '@resq_profile';
const LAST_LOCATION_KEY = '@resq_last_location';
const SMS_SETTINGS_KEY = '@resq_sms_settings';
const LIVE_SESSION_KEY = '@resq_live_session';

export const SMS_MODES = Object.freeze({
  SINGLE: 'single',
  LIVE: 'live',
});

export const SMS_INTERVAL_OPTIONS = Object.freeze([2, 3, 5]);
export const SMS_MAX_UPDATES_OPTIONS = Object.freeze([3, 5, 10]);
export const MAX_CUSTOM_SMS_LENGTH = 100;
export const SMS_SEGMENT_LIMIT = 160;
export const LOCATION_UNAVAILABLE_TEXT = 'Location unavailable';

export const DEFAULT_SMS_SETTINGS = Object.freeze({
  mode: SMS_MODES.SINGLE,
  singleMessage: 'EMERGENCY! I need help.',
  liveMessage: 'LIVE UPDATE: I still need help.',
  intervalMinutes: SMS_INTERVAL_OPTIONS[0],
  maxUpdates: SMS_MAX_UPDATES_OPTIONS[1],
});

const sanitizeCustomMessage = (value, fallback) => {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, MAX_CUSTOM_SMS_LENGTH);
  return trimmed.length > 0 ? trimmed : fallback;
};

export const normalizeSmsSettings = (raw) => {
  const source = raw && typeof raw === 'object' ? raw : {};
  const validModes = Object.values(SMS_MODES);
  const mode = validModes.includes(source.mode)
    ? source.mode
    : DEFAULT_SMS_SETTINGS.mode;
  const intervalMinutes = SMS_INTERVAL_OPTIONS.includes(source.intervalMinutes)
    ? source.intervalMinutes
    : DEFAULT_SMS_SETTINGS.intervalMinutes;
  const maxUpdates = SMS_MAX_UPDATES_OPTIONS.includes(source.maxUpdates)
    ? source.maxUpdates
    : DEFAULT_SMS_SETTINGS.maxUpdates;

  return {
    mode,
    singleMessage: sanitizeCustomMessage(
      source.singleMessage,
      DEFAULT_SMS_SETTINGS.singleMessage
    ),
    liveMessage: sanitizeCustomMessage(
      source.liveMessage,
      DEFAULT_SMS_SETTINGS.liveMessage
    ),
    intervalMinutes,
    maxUpdates,
  };
};

export const buildEmergencyMessage = ({
  mode = SMS_MODES.SINGLE,
  customText,
  locationText,
  updateIndex,
  maxUpdates,
} = {}) => {
  const isLive = mode === SMS_MODES.LIVE;
  const defaultText = isLive
    ? DEFAULT_SMS_SETTINGS.liveMessage
    : DEFAULT_SMS_SETTINGS.singleMessage;
  const body = sanitizeCustomMessage(customText, defaultText);
  const safeLocation =
    typeof locationText === 'string' && locationText.trim().length > 0
      ? locationText.trim()
      : LOCATION_UNAVAILABLE_TEXT;

  if (
    isLive &&
    Number.isInteger(updateIndex) &&
    Number.isInteger(maxUpdates) &&
    updateIndex > 0 &&
    maxUpdates > 0
  ) {
    if (updateIndex === 1) {
      return `${body} (Live 1/${maxUpdates}) Location: ${safeLocation}`;
    }
    return `ResQ (${updateIndex}/${maxUpdates}): ${body} Location: ${safeLocation}`;
  }

  return `${body} Location: ${safeLocation}`;
};

export const isValidCoordinate = (latitude, longitude) =>
  typeof latitude === 'number' &&
  Number.isFinite(latitude) &&
  typeof longitude === 'number' &&
  Number.isFinite(longitude);

// --- CONTACTS ---
export const getLocalContacts = async () => {
  try {
    const jsonValue = await AsyncStorage.getItem(CONTACTS_KEY);
    return jsonValue != null ? JSON.parse(jsonValue) : [];
  } catch (e) {
    console.error("Error reading local contacts", e);
    return [];
  }
};

export const saveLocalContacts = async (contacts) => {
  try {
    const jsonValue = JSON.stringify(contacts);
    await AsyncStorage.setItem(CONTACTS_KEY, jsonValue);
  } catch (e) {
    console.error("Error saving local contacts", e);
  }
};

// --- PROFILE ---
export const getLocalProfile = async () => {
  try {
    const jsonValue = await AsyncStorage.getItem(PROFILE_KEY);
    return jsonValue != null ? JSON.parse(jsonValue) : null;
  } catch (e) {
    console.error("Error reading local profile", e);
    return null;
  }
};

export const saveLocalProfile = async (profileData) => {
  try {
    const jsonValue = JSON.stringify(profileData);
    await AsyncStorage.setItem(PROFILE_KEY, jsonValue);
  } catch (e) {
    console.error("Error saving local profile", e);
  }
};

// --- LAST KNOWN LOCATION ---
export const saveLastLocation = async (latitude, longitude, timestamp = Date.now()) => {
  if (!isValidCoordinate(latitude, longitude)) return;
  try {
    const payload = {
      latitude,
      longitude,
      timestamp: typeof timestamp === 'number' && Number.isFinite(timestamp) ? timestamp : Date.now(),
    };
    await AsyncStorage.setItem(LAST_LOCATION_KEY, JSON.stringify(payload));
  } catch (e) {
    console.error("Error saving last location", e);
  }
};

export const getLastLocation = async () => {
  try {
    const jsonValue = await AsyncStorage.getItem(LAST_LOCATION_KEY);
    if (jsonValue == null) return null;
    const parsed = JSON.parse(jsonValue);
    if (!parsed || !isValidCoordinate(parsed.latitude, parsed.longitude)) return null;
    return parsed;
  } catch (e) {
    console.error("Error reading last location", e);
    return null;
  }
};

// --- SMS SETTINGS ---
export const getSmsSettings = async () => {
  try {
    const jsonValue = await AsyncStorage.getItem(SMS_SETTINGS_KEY);
    if (jsonValue == null) return { ...DEFAULT_SMS_SETTINGS };
    return normalizeSmsSettings(JSON.parse(jsonValue));
  } catch (e) {
    console.error("Error reading SMS settings", e);
    return { ...DEFAULT_SMS_SETTINGS };
  }
};

export const saveSmsSettings = async (settings) => {
  const normalized = normalizeSmsSettings(settings);
  try {
    await AsyncStorage.setItem(SMS_SETTINGS_KEY, JSON.stringify(normalized));
  } catch (e) {
    console.error("Error saving SMS settings", e);
  }
  return normalized;
};

// --- LIVE SMS SESSION ---
const normalizeLiveSession = (raw) => {
  if (!raw || typeof raw !== 'object' || raw.active !== true) return null;
  const sentCount = Number.isInteger(raw.sentCount) && raw.sentCount >= 0 ? raw.sentCount : 0;
  const maxUpdates =
    Number.isInteger(raw.maxUpdates) && raw.maxUpdates > 0
      ? raw.maxUpdates
      : DEFAULT_SMS_SETTINGS.maxUpdates;
  const intervalMinutes =
    typeof raw.intervalMinutes === 'number' && Number.isFinite(raw.intervalMinutes) && raw.intervalMinutes > 0
      ? raw.intervalMinutes
      : DEFAULT_SMS_SETTINGS.intervalMinutes;
  const lastSentAt =
    typeof raw.lastSentAt === 'number' && Number.isFinite(raw.lastSentAt)
      ? raw.lastSentAt
      : Date.now();
  const startedAt =
    typeof raw.startedAt === 'number' && Number.isFinite(raw.startedAt)
      ? raw.startedAt
      : lastSentAt;
  const contactCount =
    Number.isInteger(raw.contactCount) && raw.contactCount >= 0 ? raw.contactCount : 0;

  return {
    active: true,
    sentCount,
    maxUpdates,
    intervalMinutes,
    lastSentAt,
    startedAt,
    contactCount,
  };
};

export const getLiveSession = async () => {
  try {
    const jsonValue = await AsyncStorage.getItem(LIVE_SESSION_KEY);
    if (jsonValue == null) return null;
    return normalizeLiveSession(JSON.parse(jsonValue));
  } catch (e) {
    console.error("Error reading live SMS session", e);
    return null;
  }
};

export const saveLiveSession = async (session) => {
  const normalized = normalizeLiveSession(session);
  if (!normalized) {
    await clearLiveSession();
    return null;
  }
  try {
    await AsyncStorage.setItem(LIVE_SESSION_KEY, JSON.stringify(normalized));
  } catch (e) {
    console.error("Error saving live SMS session", e);
  }
  return normalized;
};

export const clearLiveSession = async () => {
  try {
    await AsyncStorage.removeItem(LIVE_SESSION_KEY);
  } catch (e) {
    console.error("Error clearing live SMS session", e);
  }
};