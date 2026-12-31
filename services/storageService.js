// services/storageService.js
import AsyncStorage from '@react-native-async-storage/async-storage';

const CONTACTS_KEY = '@resq_contacts';
const PROFILE_KEY = '@resq_profile';
const LAST_LOCATION_KEY = '@resq_last_location';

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