import { useEffect, useRef, useState } from "react";
import * as Location from "expo-location";
import { isValidCoordinate, saveLastLocation } from "../services/storageService";

export default function useLocation(active) {
  const [address, setAddress] = useState("Standby...");
  const [coords, setCoords] = useState(null);
  const hasLiveFixRef = useRef(false);

  useEffect(() => {
    if (!active) {
      hasLiveFixRef.current = false;
      setAddress("SOS is Off");
      return;
    }

    hasLiveFixRef.current = false;
    setAddress("Fetching location...");

    let isMounted = true;
    let subscription = null;

    const startTracking = async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (!isMounted) return;
        if (status !== "granted") {
          setAddress("Permission denied");
          return;
        }

        // Seed state immediately from last-known fix while waiting for live GPS.
        try {
          const lastKnown = await Location.getLastKnownPositionAsync();
          if (
            isMounted &&
            !hasLiveFixRef.current &&
            lastKnown?.coords &&
            isValidCoordinate(lastKnown.coords.latitude, lastKnown.coords.longitude)
          ) {
            setCoords({
              latitude: lastKnown.coords.latitude,
              longitude: lastKnown.coords.longitude,
            });
          }
        } catch (lastKnownErr) {
          console.warn("Error reading last known location:", lastKnownErr);
        }

        if (!isMounted) return;

        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 5,
          },
          async (location) => {
            if (!isMounted || !location?.coords) return;
            const { latitude, longitude } = location.coords;
            if (!isValidCoordinate(latitude, longitude)) return;

            hasLiveFixRef.current = true;
            setCoords({ latitude, longitude });
            saveLastLocation(latitude, longitude, location.timestamp || Date.now());

            try {
              const result = await Location.reverseGeocodeAsync({ latitude, longitude });
              if (!isMounted) return;
              if (result.length > 0) {
                const place = result[0];
                const formattedAddress = [place.name, place.street, place.city]
                  .filter(Boolean)
                  .join(", ");
                setAddress(formattedAddress || "Location found");
              }
            } catch {
              if (isMounted) setAddress("Offline (GPS Active)");
            }
          }
        );

        if (!isMounted) {
          try {
            sub.remove();
          } catch (removeErr) {
            console.warn("Error removing location subscription:", removeErr);
          }
          return;
        }

        subscription = sub;
      } catch (error) {
        console.warn("Location tracking error:", error);
        if (isMounted) setAddress("Location unavailable");
      }
    };

    startTracking();

    // CLEANUP
    return () => {
      isMounted = false;
      if (subscription) {
        try {
          subscription.remove();
        } catch (removeErr) {
          console.warn("Error removing location subscription:", removeErr);
        }
        subscription = null;
      }
    };
  }, [active]);

  return { address, coords };
}