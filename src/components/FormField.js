import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, spacing } from '../theme';

export default function FormField({ label, icon, compact = false, error, secureTextEntry, ...props }) {
  return <View style={styles.field}>
    {label ? <Text style={styles.label}>{label}</Text> : null}
    <View style={[styles.inputShell, compact && styles.compactShell, error && styles.inputError]}>
      {icon ? <Text style={styles.icon}>{icon}</Text> : null}
      <TextInput {...props} secureTextEntry={secureTextEntry} autoCapitalize="none" autoCorrect={false} placeholderTextColor={colors.muted} style={[styles.input, compact && styles.compactInput]} />
      {secureTextEntry ? <Text style={styles.visibility}>eye</Text> : null}
    </View>
    {error ? <Text style={styles.error}>{error}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.md }, label: { color: colors.ink, fontSize: 13, fontWeight: '700', marginBottom: spacing.sm }, inputShell: { minHeight: 50, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 25, paddingHorizontal: spacing.md, backgroundColor: colors.white }, compactShell: { minHeight: 40, borderRadius: 20, paddingHorizontal: spacing.sm }, input: { flex: 1, minHeight: 48, paddingHorizontal: spacing.sm, color: colors.ink, fontSize: 13 }, compactInput: { minHeight: 38, paddingHorizontal: spacing.xs, fontSize: 11 }, inputError: { borderColor: '#C95D5D' }, icon: { color: colors.muted, fontSize: 11, fontWeight: '800', width: 22, textAlign: 'center' }, visibility: { color: colors.muted, fontSize: 9, width: 22, textAlign: 'center' }, error: { color: '#B34242', fontSize: 12, marginTop: 5 },
});
