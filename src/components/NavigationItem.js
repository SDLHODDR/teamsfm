import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, spacing } from '../theme';
import UiIcon from './UiIcon';

export default function NavigationItem({ item, active, compact, iconOnly = false, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      hitSlop={8}
      onPress={onPress}
      style={[styles.item, compact && styles.compact, active && styles.active]}
    >
      <UiIcon name={item.icon} color={active ? colors.white : colors.muted} size={compact ? 19 : 21} />
      {!iconOnly ? <Text style={[styles.label, active && styles.activeText]} numberOfLines={1}>{item.label}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, borderRadius: 12, marginBottom: spacing.xs },
  compact: { flex: 1, flexDirection: 'column', gap: 1, minHeight: 52, paddingHorizontal: spacing.xs, paddingVertical: 2, marginBottom: 0 },
  active: { backgroundColor: colors.green },
  icon: { width: 24, color: colors.muted, fontSize: 20, textAlign: 'center' },
  label: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  activeText: { color: colors.white },
});
