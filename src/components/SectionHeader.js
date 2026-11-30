import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';

export default function SectionHeader({ title, detail }) {
  return <View style={styles.row}><Text style={styles.title}>{title}</Text>{detail ? <Text style={styles.detail}>{detail}</Text> : null}</View>;
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }, title: { color: colors.ink, fontSize: 18, fontWeight: '700' }, detail: { color: colors.muted, fontSize: 12 } });
