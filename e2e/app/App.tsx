/**
 * Fabric/new-architecture test app for @react-native-community/blur.
 *
 * The `navigation-stress` flow drives the scenario the task targets: a BlurView
 * mounted on a screen that is repeatedly pushed/popped under react-native-screens
 * + native-stack on Android Fabric -- a regression guard for transition crashes
 * (e.g. the Yoga layout-ownership assertion
 * `YGNodeGetOwner(childYogaNode) == &yogaNode_`). See e2e/README.md for why that
 * specific assertion is a React Native core issue (facebook/react-native#52349),
 * not a documented blur bug, and does not reproduce on this stack.
 *
 * Driving precise push/pop taps from Maestro proved flaky (this blur library
 * attaches to the window decor view, so per-cycle element visibility is
 * unreliable). Instead the transitions run PROGRAMMATICALLY in-app: pressing
 * "Start stress" loops navigate('Blur') -> goBack() STRESS_ITERATIONS times with
 * a dwell SHORTER than the slide animation, so pops interrupt pushes -- the worst
 * case for shadow-tree consistency. A top-level `stress-done` marker (above the
 * navigator, so it survives remounts) appears only if the app survives the loop.
 *
 * @format
 */

import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';

import HomeScreen from './src/screens/HomeScreen';
import BlurScreen from './src/screens/BlurScreen';
import BlurCrashScreen from './src/screens/BlurCrashScreen';

export type RootStackParamList = {
  Home: undefined;
  Blur: undefined;
  BlurCrash: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

// Trigger provided to HomeScreen via context so the loop lives ABOVE the
// screens (a screen would be unmounted mid-transition).
export const StressContext = React.createContext<() => void>(() => {});

const STRESS_ITERATIONS = 200;
// Dwell shorter than one or two frames so goBack() interrupts the push commit
// while the BlurView subtree is still mounting -- the worst case for Yoga node
// ownership during Fabric's transition commits.
const DWELL_MS = 80;

const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

let running = false;
async function runNavigationStress(onDone: () => void) {
  if (running) return;
  running = true;
  for (let i = 0; i < STRESS_ITERATIONS; i++) {
    if (navigationRef.isReady()) {
      navigationRef.navigate('Blur');
    }
    await delay(DWELL_MS);
    if (navigationRef.isReady() && navigationRef.canGoBack()) {
      navigationRef.goBack();
    }
    await delay(DWELL_MS);
  }
  running = false;
  onDone();
}

function App(): React.JSX.Element {
  const [done, setDone] = React.useState(false);

  const start = React.useCallback(() => {
    setDone(false);
    void runNavigationStress(() => setDone(true));
  }, []);

  return (
    <SafeAreaProvider>
      <StressContext.Provider value={start}>
        <NavigationContainer ref={navigationRef}>
          <Stack.Navigator
            initialRouteName="Home"
            // Default native slide animation kept on purpose (do not set 'none').
            screenOptions={{animation: 'slide_from_right'}}>
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="Blur" component={BlurScreen} />
            <Stack.Screen name="BlurCrash" component={BlurCrashScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      </StressContext.Provider>

      {done && (
        <View style={styles.doneOverlay}>
          <Text testID="stress-done" style={styles.doneText}>
            STRESS DONE
          </Text>
        </View>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  doneOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a7d28',
  },
  doneText: {color: '#fff', fontSize: 28, fontWeight: 'bold'},
});

export default App;
