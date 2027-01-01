import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

const LOGO_SIZE = 180;
const WORD_W = 280;
const WORD_H = (WORD_W * 1512) / 2688; // Exact aspect ratio of full_ResQ.png (2688x1512)
const BG_COLOR = "#000000";
const SCRIM_COLOR = "rgba(0, 0, 0, 0.72)";

// Pixel-verified transforms matching big_R.png & big_Q.png directly over full_ResQ.png
// (0px jump when full_ResQ.png fades out to leave R & Q moving together).
const R_START_TX = -96.3;
const R_START_TY = -3.5;
const R_START_SCALE = 0.677;
const Q_START_TX = 88.0;
const Q_START_TY = -2.6;
const Q_START_SCALE = 0.551;

// Pixel-verified locked position of big_R.png onto the inner R of resq-logo-mark.png
const R_TARGET_TX = 6.3;
const R_TARGET_TY = 10.1;
const R_TARGET_SCALE = 0.777;

const EARTH_BG = require("../assets/images/splash-earth-bg.webp");
const FULL_WORDMARK = require("../assets/images/full_ResQ.webp");
const BIG_R = require("../assets/images/big_R.webp");
const BIG_Q = require("../assets/images/big_Q.webp");
const FULL_LOGO = require("../assets/images/resq-logo-mark.png");

const WORD_FADE_OUT_MS = 820;
const MERGE_START_MS = 900;
const MERGE_DURATION_MS = 820;
const LOGO_LOCK_MS = MERGE_START_MS + MERGE_DURATION_MS; // 1720ms: R fully settled inside Q
const LOGO_IN_DURATION_MS = 320;
const PARTS_OUT_DELAY_MS = 180; // Wait until full logo is solidly built underneath (zero opacity dip)
const PARTS_OUT_DURATION_MS = 620;
const FADE_OUT_START_MS = 3320; // ~800ms hold on crisp final logo (2520 -> 3320ms)
const FADE_OUT_DURATION_MS = 420;

export default function AnimatedSplashScreen({ onFinish }) {
  const { height: screenHeight } = useWindowDimensions();
  const [reduceMotion, setReduceMotion] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const didHideNativeRef = useRef(false);
  const didStartAnimRef = useRef(false);

  const containerOpacity = useSharedValue(1);
  const earthOpacity = useSharedValue(0);
  const earthTY = useSharedValue(screenHeight * 0.55);

  const stageOpacity = useSharedValue(0);
  const wordmarkOpacity = useSharedValue(1);
  const partsOpacity = useSharedValue(0);
  const fullLogoOpacity = useSharedValue(0);

  const rTX = useSharedValue(R_START_TX);
  const rTY = useSharedValue(R_START_TY);
  const rScale = useSharedValue(R_START_SCALE);

  const qTX = useSharedValue(Q_START_TX);
  const qTY = useSharedValue(Q_START_TY);
  const qScale = useSharedValue(Q_START_SCALE);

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
      wordmarkOpacity.value = 0;
      partsOpacity.value = 0;
      fullLogoOpacity.value = 1;
      earthTY.value = 0;
      earthOpacity.value = 1;
      stageOpacity.value = 1;

      const timer = setTimeout(() => {
        containerOpacity.value = withTiming(
          0,
          { duration: 220 },
          (finished) => {
            if (finished) {
              scheduleOnRN(finishSplash);
            }
          }
        );
      }, 450);

      return () => clearTimeout(timer);
    }

    // 1. Frame 1: Full custom "ResQ" wordmark fades in on pure black (0 -> 280ms)
    stageOpacity.value = withTiming(1, {
      duration: 280,
      easing: Easing.out(Easing.cubic),
    });

    // 2. Reveal pre-aligned R & Q directly over full_ResQ.png, then fade "es" out via full_ResQ.png
    const swapTimer = setTimeout(() => {
      partsOpacity.value = 1;
      wordmarkOpacity.value = withTiming(0, {
        duration: 220,
        easing: Easing.in(Easing.cubic),
      });
    }, WORD_FADE_OUT_MS);

    // 3. R glides cleanly and solidly inside Q while Q expands and Earth rises from below (900 -> 1720ms)
    const mergeTimer = setTimeout(() => {
      const mergeConfig = {
        duration: MERGE_DURATION_MS,
        easing: Easing.inOut(Easing.cubic),
      };
      rTX.value = withTiming(R_TARGET_TX, mergeConfig);
      rTY.value = withTiming(R_TARGET_TY, mergeConfig);
      rScale.value = withTiming(R_TARGET_SCALE, mergeConfig);

      qTX.value = withTiming(0, mergeConfig);
      qTY.value = withTiming(0, mergeConfig);
      qScale.value = withTiming(1, mergeConfig);

      earthOpacity.value = withTiming(1, {
        duration: 550,
        easing: Easing.out(Easing.cubic),
      });
      earthTY.value = withTiming(0, {
        duration: MERGE_DURATION_MS,
        easing: Easing.out(Easing.cubic),
      });
    }, MERGE_START_MS);

    // 4. Only after R is fully inside Q (1720ms): bring real logo in underneath,
    // then smoothly dissolve R & Q on top so shared pixels stay 100% solid (zero dip).
    const lockTimer = setTimeout(() => {
      fullLogoOpacity.value = withTiming(1, {
        duration: LOGO_IN_DURATION_MS,
        easing: Easing.out(Easing.cubic),
      });
      partsOpacity.value = withDelay(
        PARTS_OUT_DELAY_MS,
        withTiming(0, {
          duration: PARTS_OUT_DURATION_MS,
          easing: Easing.inOut(Easing.cubic),
        })
      );
    }, LOGO_LOCK_MS);

    // 5. Hold on final logo (2520 -> 3320ms), then fade out smoothly into Home (3320 -> 3740ms)
    const fadeOutTimer = setTimeout(() => {
      containerOpacity.value = withTiming(
        0,
        {
          duration: FADE_OUT_DURATION_MS,
          easing: Easing.out(Easing.cubic),
        },
        (done) => {
          if (done) {
            scheduleOnRN(finishSplash);
          }
        }
      );
    }, FADE_OUT_START_MS);

    return () => {
      clearTimeout(swapTimer);
      clearTimeout(mergeTimer);
      clearTimeout(lockTimer);
      clearTimeout(fadeOutTimer);
    };
  }, [
    assetsReady,
    containerOpacity,
    earthOpacity,
    earthTY,
    finishSplash,
    fullLogoOpacity,
    partsOpacity,
    qScale,
    qTX,
    qTY,
    rScale,
    rTX,
    rTY,
    reduceMotion,
    stageOpacity,
    wordmarkOpacity,
  ]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  const earthWrapStyle = useAnimatedStyle(() => ({
    opacity: earthOpacity.value,
  }));

  const earthStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: earthTY.value }],
  }));

  const stageStyle = useAnimatedStyle(() => ({
    opacity: stageOpacity.value,
  }));

  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmarkOpacity.value,
  }));

  const partsStyle = useAnimatedStyle(() => ({
    opacity: partsOpacity.value,
  }));

  const fullLogoStyle = useAnimatedStyle(() => ({
    opacity: fullLogoOpacity.value,
  }));

  const rStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: rTX.value },
      { translateY: rTY.value },
      { scale: rScale.value },
    ],
  }));

  const qStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: qTX.value },
      { translateY: qTY.value },
      { scale: qScale.value },
    ],
  }));

  return (
    <Animated.View
      style={[styles.container, containerStyle]}
      needsOffscreenAlphaCompositing={true}
      pointerEvents="auto"
    >
      <StatusBar style="light" backgroundColor={BG_COLOR} />

      <Animated.View
        style={[styles.earthLayer, earthWrapStyle]}
        pointerEvents="none"
      >
        <Animated.Image
          source={EARTH_BG}
          style={[styles.background, earthStyle]}
          resizeMode="cover"
          onLoadEnd={handleImageReady}
        />

        <View style={styles.scrim} pointerEvents="none" />
      </Animated.View>

      <Animated.View style={[styles.stage, stageStyle]} pointerEvents="none">
        <Animated.Image
          source={FULL_WORDMARK}
          style={[styles.wordmark, wordmarkStyle]}
          resizeMode="contain"
        />

        {/* Final logo sits underneath so the shared body stays 100% solid during settle */}
        <Animated.Image
          source={FULL_LOGO}
          style={[styles.letterLayer, fullLogoStyle]}
          resizeMode="contain"
        />

        <Animated.View style={[styles.stageInner, partsStyle]}>
          <Animated.Image
            source={BIG_Q}
            style={[styles.letterLayer, qStyle]}
            resizeMode="contain"
          />

          <Animated.Image
            source={BIG_R}
            style={[styles.letterLayer, rStyle]}
            resizeMode="contain"
          />
        </Animated.View>
      </Animated.View>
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
    overflow: "hidden",
  },
  earthLayer: {
    ...StyleSheet.absoluteFillObject,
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
  stageInner: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  wordmark: {
    position: "absolute",
    width: WORD_W,
    height: WORD_H,
  },
  letterLayer: {
    position: "absolute",
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
});
