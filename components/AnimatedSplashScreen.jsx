import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Image,
  StyleSheet,
  View,
} from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

const LOGO_SIZE = 160;
const LOGO_PX = 2048;
const SCALE = LOGO_SIZE / LOGO_PX;

// Exact pixel-matched geometry between resq-logo-mark.png (2048x2048)
// and resq-pin.png.png (616x882, content 500x774 at 1:1 scale).
const PIN_W = 616 * SCALE;
const PIN_H = 882 * SCALE;
const PIN_TARGET_LEFT = (1288 - 58) * SCALE;
const PIN_TARGET_TOP = (1222 - 54) * SCALE;
const PIN_START_TX = LOGO_SIZE / 2 - (PIN_TARGET_LEFT + PIN_W / 2);
const PIN_START_TY = LOGO_SIZE / 2 - (PIN_TARGET_TOP + PIN_H / 2);

const BG_COLOR = "#000000";
const SCRIM_COLOR = "rgba(0, 0, 0, 0.72)";

const EARTH_BG = require("../assets/images/splash-earth-bg.png");
const LOGO_MARK = require("../assets/images/resq-logo-mark.png");
const PIN_MARK = require("../assets/images/resq-pin.png.png");

const GLIDE_DURATION_MS = 750;

export default function AnimatedSplashScreen({ onFinish }) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const didHideNativeRef = useRef(false);
  const didStartAnimRef = useRef(false);

  const containerOpacity = useSharedValue(1);
  const pinOpacity = useSharedValue(0);
  const pinScale = useSharedValue(2.15);
  const pinTX = useSharedValue(PIN_START_TX);
  const pinTY = useSharedValue(PIN_START_TY);

  const logoOpacity = useSharedValue(0);
  const logoScale = useSharedValue(0.94);

  const hideNativeSplash = useCallback(() => {
    if (didHideNativeRef.current) return;
    didHideNativeRef.current = true;
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  const finishSplash = useCallback(() => {
    if (typeof onFinish === "function") {
      onFinish();
    }
  }, [onFinish]);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const fallbackTimer = setTimeout(() => {
      hideNativeSplash();
      setAssetsReady(true);
    }, 350);
    return () => clearTimeout(fallbackTimer);
  }, [hideNativeSplash]);

  const handleImageReady = useCallback(() => {
    hideNativeSplash();
    setAssetsReady(true);
  }, [hideNativeSplash]);

  useEffect(() => {
    if (!assetsReady || didStartAnimRef.current) return;
    didStartAnimRef.current = true;

    if (reduceMotion) {
      logoOpacity.value = 1;
      logoScale.value = 1;
      pinOpacity.value = 0;
      const timer = setTimeout(() => {
        containerOpacity.value = withTiming(
          0,
          { duration: 200 },
          (finished) => {
            if (finished) {
              scheduleOnRN(finishSplash);
            }
          }
        );
      }, 450);

      return () => clearTimeout(timer);
    }

    // 1. Big pin appears at center over dark Earth and holds briefly (~0 -> 750ms)
    pinOpacity.value = withSequence(
      withTiming(1, {
        duration: 280,
        easing: Easing.out(Easing.cubic),
      }),
      withDelay(1370, withTiming(0, { duration: 170 }))
    );
    pinScale.value = withTiming(1.85, {
      duration: 320,
      easing: Easing.out(Easing.cubic),
    });

    // 2. Pin glides slowly and smoothly into its exact spot in the full logo (750 -> 1500ms)
    const glideTimer = setTimeout(() => {
      const glideConfig = {
        duration: GLIDE_DURATION_MS,
        easing: Easing.inOut(Easing.cubic),
      };
      pinTX.value = withTiming(0, glideConfig);
      pinTY.value = withTiming(0, glideConfig);
      pinScale.value = withTiming(1, glideConfig);
    }, 750);

    // 3. Full logo fades in around the settling pin and holds briefly (1320 -> 2050ms)
    logoOpacity.value = withDelay(
      1320,
      withTiming(1, {
        duration: 430,
        easing: Easing.out(Easing.cubic),
      })
    );
    logoScale.value = withDelay(
      1320,
      withTiming(1, {
        duration: 450,
        easing: Easing.out(Easing.cubic),
      })
    );

    // 4. Clean fade out into Home (2050 -> 2500ms)
    const exitTimer = setTimeout(() => {
      containerOpacity.value = withTiming(
        0,
        {
          duration: 450,
          easing: Easing.out(Easing.cubic),
        },
        (done) => {
          if (done) {
            scheduleOnRN(finishSplash);
          }
        }
      );
    }, 2050);

    return () => {
      clearTimeout(glideTimer);
      clearTimeout(exitTimer);
    };
  }, [
    assetsReady,
    containerOpacity,
    finishSplash,
    logoOpacity,
    logoScale,
    pinOpacity,
    pinScale,
    pinTX,
    pinTY,
    reduceMotion,
  ]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const pinStyle = useAnimatedStyle(() => ({
    opacity: pinOpacity.value,
    transform: [
      { translateX: pinTX.value },
      { translateY: pinTY.value },
      { scale: pinScale.value },
    ],
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]} pointerEvents="auto">
      <StatusBar style="light" backgroundColor={BG_COLOR} />

      <Image
        source={EARTH_BG}
        style={styles.background}
        resizeMode="cover"
        onLoadEnd={handleImageReady}
      />

      <View style={styles.scrim} pointerEvents="none" />

      <View style={styles.stage} pointerEvents="none">
        <Animated.Image
          source={LOGO_MARK}
          style={[styles.logo, logoStyle]}
          resizeMode="contain"
        />

        <Animated.Image
          source={PIN_MARK}
          style={[styles.pin, pinStyle]}
          resizeMode="contain"
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: BG_COLOR,
    zIndex: 999,
    justifyContent: "center",
    alignItems: "center",
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: SCRIM_COLOR,
  },
  stage: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  pin: {
    position: "absolute",
    width: PIN_W,
    height: PIN_H,
    left: PIN_TARGET_LEFT,
    top: PIN_TARGET_TOP,
  },
});
