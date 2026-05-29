/**
 * @format
 */

import React from 'react';
import {Button, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {StressContext, type RootStackParamList} from '../../App';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

export default function HomeScreen({navigation}: Props): React.JSX.Element {
  const startStress = React.useContext(StressContext);
  return (
    <View style={styles.container} testID="home-screen">
      <Text style={styles.title}>Home</Text>
      <Button
        testID="go-to-blur"
        title="Open Blur Screen"
        onPress={() => navigation.navigate('Blur')}
      />
      <Button
        testID="start-stress"
        title="Start stress (100x push/pop)"
        onPress={startStress}
      />
      <Button
        testID="go-to-blurcrash"
        title="Open invalid-blurType screen (#644)"
        onPress={() => navigation.navigate('BlurCrash')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    backgroundColor: '#202020',
  },
  title: {fontSize: 28, color: '#ffffff'},
});
