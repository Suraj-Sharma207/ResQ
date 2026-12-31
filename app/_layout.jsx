import { useEffect, useState } from "react";
import { Linking } from "react-native";
import { Stack, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import AnimatedSplashScreen from "../components/AnimatedSplashScreen";
import { useAppTheme } from "../constants/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const { colors } = useAppTheme();
  const pathname = usePathname();
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    if (pathname === "/alert") {
      SplashScreen.hideAsync().catch(() => {});
      setShowSplash(false);
    }
  }, [pathname]);

  useEffect(() => {
    let active = true;
    Linking.getInitialURL()
      .then((url) => {
        if (active && url && url.includes("alert")) {
          SplashScreen.hideAsync().catch(() => {});
          setShowSplash(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <StatusBar style={colors.statusBarStyle} backgroundColor={colors.statusBarBg} />
      <Stack
        screenOptions={{
          headerShown: false, // hides header globally
        }}
      />
      {showSplash && pathname !== "/alert" && (
        <AnimatedSplashScreen onFinish={() => setShowSplash(false)} />
      )}
    </>
  );
}