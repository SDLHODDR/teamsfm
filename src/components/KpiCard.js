import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';

export default function KpiCard({ label, value, detail, tone = 'blue' }) {
  return <View style={[styles.card, tone === 'green' ? styles.green : tone === 'purple' ? styles.purple : styles.blue]}><Text style={styles.label}>{label}</Text><Text style={styles.value}>{value}</Text><Text style={styles.detail}>{detail}</Text></View>;
}

const styles = StyleSheet.create({ card: { flex: 1, minWidth: 145, padding: spacing.md, borderRadius: 16, borderWidth: 1 }, blue: { backgroundColor: colors.blueLight, borderColor: '#CBE5EC' }, green: { backgroundColor: colors.greenLight, borderColor: '#CBEBDD' }, purple: { backgroundColor: '#F1ECFF', borderColor: '#DDD1FA' }, label: { color: colors.muted, fontSize: 13, fontWeight: '600' }, value: { color: colors.ink, fontSize: 28, fontWeight: '800', marginTop: 8 }, detail: { color: colors.muted, fontSize: 13, marginTop: 4 } });
