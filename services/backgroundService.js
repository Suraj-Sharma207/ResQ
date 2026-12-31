import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import {
  getLastLocation,
  getLocalContacts,
  isValidCoordinate,
  saveLastLocation,
} from './storageService';
import { sendSMS } from './smsService';

const SOS_TASK_NAME = 'resq-sos-background-task';

// Top-level variables to hold speed memory while app is locked
let prevSpeed = 0;
let isProcessingCrash = false;

// 1. THE AUTONOMOUS BACKGROUND BRAIN
TaskManager.defineTask(SOS_TASK_NAME, async ({ data, error }) => {
  if (error) {
    console.error("Background Task Error:", error);
    return;
  }

  if (data && Array.isArray(data.locations) && data.locations.length > 0) {
    // Get the most recent location data
    const location = data.locations[0];
    if (!location?.coords) return;

    const { latitude: lat, longitude: lon } = location.coords;
    const hasValidFix = isValidCoordinate(lat, lon);
    if (hasValidFix) {
      await saveLastLocation(lat, lon, location.timestamp || Date.now());
    }

    const currentSpeed = location.coords.speed || 0;

    if (__DEV__) {
      console.log(`[Background] Speed: ${currentSpeed.toFixed(2)} m/s`);
    }

    // --- BACKGROUND VEHICLE CRASH DETECTION ---
    // If we were going faster than 8m/s (30km/h) and suddenly stop...
    if (prevSpeed > 8 && currentSpeed < 1 && !isProcessingCrash) {
      isProcessingCrash = true;

      try {
        // 1. Fetch contacts from local phone storage
        const contacts = await getLocalContacts();

        if (contacts.length > 0) {
          let locationText = "Location unavailable";
          if (hasValidFix) {
            locationText = `https://maps.google.com/?q=${lat},${lon}`;
          } else {
            const cached = await getLastLocation();
            if (cached && isValidCoordinate(cached.latitude, cached.longitude)) {
              locationText = `Last known: https://maps.google.com/?q=${cached.latitude},${cached.longitude}`;
            }
          }

          const message = `EMERGENCY (Auto-Detected)! I may have been in a crash. Location: ${locationText}`;

          // Fire the SMS directly from the locked phone!
          const phoneNumbers = contacts.map(c => c.phone);
          await sendSMS(phoneNumbers, message);

          if (__DEV__) {
            console.log(`[Background] Emergency SMS Dispatched to ${phoneNumbers.length} contact(s)`);
          }
        }
      } catch (err) {
        console.error("Failed to send background SMS", err);
      }

      // Reset the crash processor after 2 minutes
      setTimeout(() => {
        isProcessingCrash = false;
      }, 120000);
    }

    // Update the speed memory for the next tick
    prevSpeed = currentSpeed;
  }
});

// Used to prevent Home.jsx from crashing
export const setupBackgroundService = () => {};

// 2. Start the tracking (checks permissions only — requesting is handled by permissionService / PermissionsModal)
export const startSOSBackgroundMode = async () => {
  try {
    const { status: fgStatus } = await Location.getForegroundPermissionsAsync();
    if (fgStatus !== 'granted') {
      return { started: false, reason: 'foreground_denied' };
    }

    const { status: bgStatus } = await Location.getBackgroundPermissionsAsync();
    if (bgStatus !== 'granted') {
      return { started: false, reason: 'background_denied' };
    }

    // Reset memory when starting
    prevSpeed = 0;
    isProcessingCrash = false;

    // We changed distanceInterval to 0 so it updates constantly based on time instead of distance
    await Location.startLocationUpdatesAsync(SOS_TASK_NAME, {
      accuracy: Location.Accuracy.High,
      timeInterval: 2000, 
      distanceInterval: 0, 
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: "ResQ SOS Active",
        notificationBody: "Monitoring vehicle speed in the background.",
        notificationColor: "#ff8a5c",
      },
    });
    
    console.log("Background Service Started!");
    return { started: true };
  } catch (err) {
    console.log("Error starting background service:", err);
    return { started: false, reason: 'error' };
  }
};

// 3. Stop the tracking
export const stopSOSBackgroundMode = async () => {
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(SOS_TASK_NAME);
    if (isRegistered) {
      await Location.stopLocationUpdatesAsync(SOS_TASK_NAME);
      console.log("Background Service Stopped.");
    }
  } catch (err) {
    console.log("Error stopping background service:", err);
  }
};