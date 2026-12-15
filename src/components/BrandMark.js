import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

export default function BrandMark({ inverse = false, compact = false, header = false, large = false }) {
  return <View style={[styles.frame, compact && styles.compactFrame, large && styles.largeFrame]}>
    <Image
      source={inverse || header
        ? require('../../assets/teamSFM-logo-header.png')
        : require('../../assets/teamSFM-logo-color-transparent.png')}
      resizeMode="contain"
      style={[styles.logo, compact && styles.compact, large && styles.large]}
      accessibilityLabel="teamSFM logo"
    />
  </View>;
}

const styles = StyleSheet.create({
  frame: { width: 150, height: 74, overflow: 'hidden', backgroundColor: 'transparent', borderRadius: 8 },
  compactFrame: { width: 112, height: 48 },
  compact: { width: 112, height: 48 },
  largeFrame: { width: 150, height: 64 },
  large: { width: 150, height: 64 },
  logo: { width: '100%', height: '100%', transform: [{ scale: 1.08 }] },
});
