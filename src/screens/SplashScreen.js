
import React from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { colors } from '../theme';

export default function SplashScreen() {
  return <View style={styles.root}>
    <Image
      source={require('../../assets/teamSFM-splash.jpg')}
      resizeMode="contain"
      style={styles.image}
      accessibilityLabel="teamSFM splash screen"
    />
    <View style={styles.loading}><ActivityIndicator color={colors.white} size="small" /></View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy },
  image: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  loading: { position: 'absolute', left: 0, right: 0, bottom: 34, alignItems: 'center' },
});
