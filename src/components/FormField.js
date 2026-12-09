import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import UiIcon from './UiIcon';
import { colors, spacing } from '../theme';

export default function FormField({ label, icon, compact = false, error, secureTextEntry, ...props }) {
  const [isVisible, setIsVisible] = useState(false);
  const isPassword = Boolean(secureTextEntry);

  return <View style={styles.field}>
    {label ? <Text style={styles.label}>{label}</Text> : null}
    <View style={[styles.inputShell, compact && styles.compactShell, error && styles.inputError]}>
      {icon ? <Text style={styles.icon}>{icon}</Text> : null}
      <TextInput {...props} secureTextEntry={isPassword && !isVisible} autoCapitalize="none" autoCorrect={false} placeholderTextColor={colors.muted} style={[styles.input, compact && styles.compactInput]} />
      {isPassword ? <Pressable
        accessibilityRole="button"
        accessibilityLabel={isVisible ? 'Hide password' : 'Show password'}
        accessibilityState={{ expanded: isVisible }}
        hitSlop={8}
        onPress={() => setIsVisible((value) => !value)}
        style={styles.visibilityButton}
      ><UiIcon name={isVisible ? 'eyeOff' : 'eye'} color={colors.muted} size={18} /></Pressable> : null}
    </View>
    {error ? <Text style={styles.error}>{error}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.md }, label: { color: colors.ink, fontSize: 14, fontWeight: '700', marginBottom: spacing.sm }, inputShell: { minHeight: 50, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 25, paddingHorizontal: spacing.md, backgroundColor: colors.white }, compactShell: { minHeight: 40, borderRadius: 20, paddingHorizontal: spacing.sm }, input: { flex: 1, minHeight: 48, paddingHorizontal: spacing.sm, color: colors.ink, fontSize: 14 }, compactInput: { minHeight: 38, paddingHorizontal: spacing.xs, fontSize: 12 }, inputError: { borderColor: '#C95D5D' }, icon: { color: colors.muted, fontSize: 12, fontWeight: '800', width: 22, textAlign: 'center' }, visibilityButton: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }, error: { color: '#B34242', fontSize: 13, marginTop: 5 },
});
