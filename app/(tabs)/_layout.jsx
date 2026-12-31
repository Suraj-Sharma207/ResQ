import { Tabs } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Easing, View, useWindowDimensions } from "react-native";
import AnimatedTabBar from "../../components/AnimatedTabBar";
import { useAppTheme } from "../../constants/theme";

export default function TabsLayout() {
  const { width: screenWidth } = useWindowDimensions();
  const { colors } = useAppTheme();
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(Boolean(enabled));
      })
      .catch(() => { });

    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => setReduceMotion(Boolean(enabled))
    );

    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  const renderTabBar = useCallback(
    (props) => <AnimatedTabBar {...props} />,
    []
  );

  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      lazy: false,
      sceneStyle: {
        backgroundColor: colors.bg,
      },
      tabBarStyle: {
        position: "absolute",
        backgroundColor: "transparent",
        borderTopWidth: 0,
        elevation: 0,
        shadowOpacity: 0,
      },
      transitionSpec: reduceMotion
        ? {
          animation: "timing",
          config: {
            duration: 0,
          },
        }
        : {
          animation: "timing",
          config: {
            duration: 220,
            easing: Easing.out(Easing.cubic),
          },
        },
      sceneStyleInterpolator: ({ current }) => {
        if (reduceMotion) {
          return {
            sceneStyle: {
              opacity: current.progress.interpolate({
                inputRange: [-1, 0, 1],
                outputRange: [0, 1, 0],
              }),
            },
          };
        }

        return {
          sceneStyle: {
            backgroundColor: colors.bg,
            transform: [
              {
                translateX: current.progress.interpolate({
                  inputRange: [-1, 0, 1],
                  outputRange: [-screenWidth, 0, screenWidth],
                }),
              },
            ],
          },
        };
      },
    }),
    [colors.bg, reduceMotion, screenWidth]
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Tabs
        detachInactiveScreens={false}
        screenOptions={screenOptions}
        tabBar={renderTabBar}
      >
        <Tabs.Screen name="home" options={{ title: "Home" }} />
        <Tabs.Screen name="myCircle" options={{ title: "Contacts" }} />
        <Tabs.Screen name="profile" options={{ title: "Profile" }} />
      </Tabs>
    </View>
  );
}