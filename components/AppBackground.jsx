import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAppTheme } from "../constants/theme";

const SosBackgroundContext = createContext(() => {});

export const useSetSosBackground = () => useContext(SosBackgroundContext);

export function AppBackgroundProvider({ children }) {
  const { colors, isDark } = useAppTheme();
  const [sosActive, setSosActive] = useState(false);
  const greenOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isDark) {
      greenOpacity.setValue(0);
      return;
    }
    Animated.timing(greenOpacity, {
      toValue: sosActive ? 1 : 0,
      duration: 500,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [greenOpacity, isDark, sosActive]);

  return (
    <SosBackgroundContext.Provider value={setSosActive}>
      <View style={[styles.root, { backgroundColor: colors.bg }]}>
        {!isDark && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {/* Base Light Mode: seamless diagonal sunset coral gradient */}
            <LinearGradient
              colors={[colors.appBgStart, colors.appBgMid, colors.appBgEnd]}
              locations={[0, 0.52, 1]}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.9, y: 1 }}
              style={StyleSheet.absoluteFill}
            />

            {/* Smooth GPU-accelerated green cross-fade layer when SOS is ON */}
            <Animated.View
              style={[StyleSheet.absoluteFill, { opacity: greenOpacity }]}
            >
              <LinearGradient
                colors={[
                  colors.appBgOnStart,
                  colors.appBgOnMid,
                  colors.appBgOnEnd,
                ]}
                locations={[0, 0.52, 1]}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          </View>
        )}

        {children}
      </View>
    </SosBackgroundContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
