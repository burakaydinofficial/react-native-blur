/**
 * Deterministic crash repro for the REAL, documented Android+Fabric bug
 * (margelo/react-native-blur#644).
 *
 * `blurType="regular"` is an iOS-only value. On Android the Fabric codegen spec
 * (src/fabric/BlurViewNativeComponentAndroid.ts) declares
 *   blurType?: WithDefault<'dark' | 'light' | 'xlight', 'dark'>
 * so the generated native enum `AndroidBlurViewBlurType` has no "regular" case.
 * The library's JS wrapper forwards blurType to the native component WITHOUT
 * validating it (src/components/BlurView.android.tsx:97), so the raw string
 * reaches Fabric's C++ prop converter `convertRawProp<…AndroidBlurViewBlurType…>`
 * during `AndroidBlurViewProps` construction, which aborts the process:
 *   Fatal signal 6 (SIGABRT) … in tid … (mqt_v_js)
 *
 * Reaching this screen via navigation therefore crashes the app the moment the
 * BlurView's props are committed -- a genuine crash-during-navigation in this
 * library under the new architecture.
 *
 * @format
 */

import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {BlurView} from '@react-native-community/blur';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootStackParamList} from '../../App';

type Props = NativeStackScreenProps<RootStackParamList, 'BlurCrash'>;

// Intentionally an unsupported-on-Android blurType. Cast around the typed prop;
// this is exactly the misuse that issue #644 reports as crashing.
const INVALID_ANDROID_BLUR_TYPE = 'regular' as never;

export default function BlurCrashScreen(_props: Props): React.JSX.Element {
  return (
    <View style={styles.root} testID="blurcrash-screen">
      <View style={styles.background}>
        <Text style={styles.bgText}>content behind the blur</Text>
      </View>
      <BlurView
        style={StyleSheet.absoluteFill}
        blurType={INVALID_ANDROID_BLUR_TYPE}
        blurAmount={50}
        overlayColor="transparent"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#1d3557'},
  background: {...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center'},
  bgText: {color: '#fff', fontSize: 20},
});
