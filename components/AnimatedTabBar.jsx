import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { layout, useAppTheme } from "../constants/theme";

const PILL_SPRING_CONFIG = {
  damping: 24,
  stiffness: 260,
  mass: 0.85,
};

const PRESS_SPRING_CONFIG = {
  damping: 20,
  stiffness: 380,
  mass: 0.6,
};

const INNER_PADDING = 5;

const getTabMeta = (routeName) => {
  const lower = routeName.toLowerCase();
  if (lower === "home") {
    return { iconName: "home", labelText: "Home" };
  }
  if (routeName === "myCircle" || lower === "my circle") {
    return { iconName: "people", labelText: "Contacts" };
  }
  if (lower === "profile") {
    return { iconName: "settings-outline", labelText: "Settings" };
  }
  return { iconName: "ellipse-outline", labelText: routeName };
};

const TabItem = React.memo(function TabItem({
  route,
  isFocused,
  descriptors,
  navigation,
  activeTint,
  inactiveTint,
  reduceMotion,
  labelStyle,
  tabStyle,
}) {
  const scale = useSharedValue(1);
  const { iconName, labelText } = getTabMeta(route.name);
  const tintColor = isFocused ? activeTint : inactiveTint;
  const options = descriptors[route.key]?.options || {};

  const animatedPressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (reduceMotion) return;
    scale.value = withSpring(0.94, PRESS_SPRING_CONFIG);
  };

  const handlePressOut = () => {
    if (reduceMotion) {
      scale.value = 1;
      return;
    }
    scale.value = withSpring(1, PRESS_SPRING_CONFIG);
  };

  const handlePress = () => {
    const event = navigation.emit({
      type: "tabPress",
      target: route.key,
      canPreventDefault: true,
    });

    if (!isFocused && !event.defaultPrevented) {
      navigation.navigate(route.name, route.params);
    }
  };

  const handleLongPress = () => {
    navigation.emit({
      type: "tabLongPress",
      target: route.key,
    });
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={options.tabBarAccessibilityLabel ?? labelText}
      testID={options.tabBarButtonTestID}
      focusable={false}
      android_ripple={null}
      onPress={handlePress}
      onLongPress={handleLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[tabStyle, stylesStatic.tabReset]}
    >
      <Animated.View style={[stylesStatic.tabContent, animatedPressStyle]}>
        <Ionicons name={iconName} size={22} color={tintColor} />
        <Text
          style={[
            labelStyle,
            { color: tintColor, fontWeight: isFocused ? "600" : "500" },
          ]}
          numberOfLines={1}
        >
          {labelText}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

export default function AnimatedTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [trackWidth, setTrackWidth] = useState(0);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  const hasSnappedInitialRef = useRef(false);
  const translateX = useSharedValue(0);

  const routeCount = state.routes.length || 1;
  const tabWidth = trackWidth > 0 ? trackWidth / routeCount : 0;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => setReduceMotion(Boolean(enabled))
    );

    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, () => {
      hasSnappedInitialRef.current = false;
      setKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (tabWidth <= 0) return;

    const targetX = state.index * tabWidth;

    if (!hasSnappedInitialRef.current || reduceMotion) {
      hasSnappedInitialRef.current = true;
      translateX.value = targetX;
      return;
    }

    translateX.value = withSpring(targetX, PILL_SPRING_CONFIG);
  }, [reduceMotion, state.index, tabWidth, translateX]);

  const animatedPillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const handleTrackLayout = (event) => {
    const width = event.nativeEvent.layout.width;
    if (width > 0 && width !== trackWidth) {
      setTrackWidth(width);
    }
  };

  if (keyboardVisible) {
    return null;
  }

  const useBlur = Platform.OS === "ios" && colors.tabBarBlurIntensity > 0;
  const CapsuleContainer = useBlur ? BlurView : View;
  const capsuleProps = useBlur
    ? {
        intensity: colors.tabBarBlurIntensity,
        tint: colors.tabBarBlurTint,
        style: styles.capsule,
      }
    : {
        style: styles.capsule,
      };

  return (
    <View
      style={[
        styles.containerWrapper,
        { paddingBottom: insets.bottom + 15 },
      ]}
      pointerEvents="box-none"
    >
      <CapsuleContainer {...capsuleProps}>
        <View style={styles.track} onLayout={handleTrackLayout}>
          {tabWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.activePill,
                { width: tabWidth },
                animatedPillStyle,
              ]}
            />
          )}

          {state.routes.map((route, index) => (
            <TabItem
              key={route.key}
              route={route}
              isFocused={state.index === index}
              descriptors={descriptors}
              navigation={navigation}
              activeTint={colors.tabActiveTint}
              inactiveTint={colors.tabInactiveTint}
              reduceMotion={reduceMotion}
              labelStyle={styles.label}
              tabStyle={styles.tab}
            />
          ))}
        </View>
      </CapsuleContainer>
    </View>
  );
}

const stylesStatic = StyleSheet.create({
  tabReset: {
    outlineWidth: 0,
  },
  tabContent: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    height: "100%",
  },
});

const createStyles = (colors, isDark) =>
  StyleSheet.create({
    containerWrapper: {
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
      paddingHorizontal: layout.gutter,
      alignItems: "center",
    },
    capsule: {
      width: "100%",
      height: 65,
      borderRadius: layout.radii.pill,
      overflow: "hidden",
      backgroundColor: colors.tabBarBg,
      borderWidth: colors.tabBarBorderWidth,
      borderColor: colors.tabBarBorder,
      padding: INNER_PADDING,
      shadowColor: isDark ? "transparent" : colors.shadowColor,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: colors.tabBarShadowOpacity,
      shadowRadius: 10,
      elevation: 0,
    },
    track: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      position: "relative",
    },
    activePill: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      borderRadius: layout.radii.pill,
      backgroundColor: colors.tabIndicatorBg,
      borderWidth: colors.tabIndicatorBorderWidth,
      borderColor: colors.tabIndicatorBorder,
    },
    tab: {
      flex: 1,
      height: "100%",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 1,
    },
    label: {
      fontSize: 11,
      marginTop: 4,
      textTransform: "capitalize",
    },
  });
