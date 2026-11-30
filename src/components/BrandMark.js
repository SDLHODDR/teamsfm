import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

export default function BrandMark({ inverse = false }) {
  return <View style={styles.frame}>
    <Image
      source={inverse ? require('../../assets/teamSFM-logo-sidebar.png') : require('../../assets/teamSFM-logo-transparent.png')}
      resizeMode="contain"
      style={styles.logo}
      accessibilityLabel="teamSFM logo"
    />
  </View>;
}

const styles = StyleSheet.create({
  frame: { width: 150, height: 74, overflow: 'hidden' },
  logo: { width: '100%', height: '100%', transform: [{ scale: 1.08 }] },
});
