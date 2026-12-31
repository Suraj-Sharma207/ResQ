import { useEffect, useState } from "react";
import * as Location from "expo-location";

export default function useLocation(active) {
  const [address, setAddress] = useState("Standby...");
  const [coords, setCoords] = useState(null);

  useEffect(() => {
    if (!active) {
      setAddress("SOS is Off");
      return;
    }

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

        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 5,
          },
          async (location) => {
            if (!isMounted) return;
            const { latitude, longitude } = location.coords;
            setCoords({ latitude, longitude });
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
            } catch (error) {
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