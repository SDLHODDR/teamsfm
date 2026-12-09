import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, spacing } from '../theme';

export default function ModuleCard({ title, description, icon, onPress }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}><Text style={styles.icon}>{icon}</Text><Text style={styles.title}>{title}</Text><Text style={styles.description}>{description}</Text><Text style={styles.action}>Open module  ›</Text></Pressable>;
}

const styles = StyleSheet.create({ card: { flex: 1, minWidth: 210, padding: spacing.md, borderRadius: 16, backgroundColor: colors.white, borderColor: colors.border, borderWidth: 1 }, pressed: { opacity: 0.75 }, icon: { color: colors.green, fontSize: 24 }, title: { color: colors.ink, fontSize: 16, fontWeight: '700', marginTop: spacing.sm }, description: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 }, action: { color: colors.blue, fontSize: 13, fontWeight: '700', marginTop: spacing.md } });
