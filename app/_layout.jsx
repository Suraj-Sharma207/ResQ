import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useAppTheme } from "../constants/theme";

export default function RootLayout() {
  const { colors } = useAppTheme();

  return (
    <>
      <StatusBar style={colors.statusBarStyle} backgroundColor={colors.statusBarBg} />
      <Stack
        screenOptions={{
          headerShown: false, // hides header globally
        }}
      />
    </>
  );
}