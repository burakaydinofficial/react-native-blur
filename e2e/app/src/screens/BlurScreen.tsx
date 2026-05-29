/**
 * Screen exercising the library's DOCUMENTED Android usage of BlurView:
 * absolutely positioned, behind the unblurred views, with NO children (per the
 * library README and example/src/App.tsx -- "the BlurView must be absolutely
 * positioned behind your unblurred views, and it cannot contain any child
 * views"). On Android the native view attaches to the window's root content via
 * setupWith(...) and continuously re-blurs it (autoUpdate).
 *
 * The `navigation-stress` flow mounts/unmounts this screen on every push/pop
 * cycle. On RN 0.79.7 + screens 4.11.1 it does NOT crash (see e2e/README.md);
 * the library's real Android navigation symptom here is a blank/white-screen
 * render glitch, and the only reproduced crash is the orthogonal #644 blurType
 * SIGABRT exercised by BlurCrashScreen.
 *
 * @format
 */

import React from 'react';
import {Button, StyleSheet, Text, View} from 'react-native';
import {BlurView} from '@react-native-community/blur';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootStackParamList} from '../../App';

type Props = NativeStackScreenProps<RootStackParamList, 'Blur'>;

// Colorful tiles sit BEHIND the blur (rendered before it) so there is real,
// changing content for the BlurView to sample.
const TILE_COLORS = [
  '#ff595e',
  '#ffca3a',
  '#8ac926',
  '#1982c4',
  '#6a4c93',
  '#ff924c',
  '#ff595e',
  '#1982c4',
  '#8ac926',
];

export default function BlurScreen({navigation}: Props): React.JSX.Element {
  return (
    <View style={styles.root} testID="blur-screen">
      {/* Deep wrapper hierarchy for layout complexity around the blur. */}
      <View style={styles.depth1}>
        <View style={styles.depth2}>
          <View style={styles.depth3}>
            {/* 1) Content to be blurred -- rendered BEFORE the BlurView. */}
            <View style={styles.background}>
              {TILE_COLORS.map((c, i) => (
                <View key={i} style={[styles.tile, {backgroundColor: c}]}>
                  <Text style={styles.tileText}>blurred {i}</Text>
                </View>
              ))}
            </View>

            {/* 2) The BlurView: absolutely positioned, NO children (the only
                   supported Android usage). autoUpdate (default) keeps it
                   re-sampling the window while screens animate. */}
            <BlurView style={styles.blur} blurType="light" blurAmount={14} />

            {/* 3) Sharp content -- rendered AFTER/on top of the BlurView. */}
            <View style={styles.foreground} pointerEvents="box-none">
              <Text style={styles.title} testID="blur-title">
                On top of the blur
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <Button testID="go-back" title="Back" onPress={() => navigation.goBack()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#000'},
  depth1: {flex: 1, padding: 8},
  depth2: {flex: 1, padding: 8},
  depth3: {flex: 1, borderRadius: 16, overflow: 'hidden'},
  background: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tile: {width: '33.34%', height: '34%', alignItems: 'center', justifyContent: 'center'},
  tileText: {color: '#ffffff', fontWeight: 'bold'},
  blur: StyleSheet.absoluteFillObject,
  foreground: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {fontSize: 24, color: '#111', fontWeight: 'bold'},
  footer: {padding: 16, backgroundColor: '#101010'},
});
