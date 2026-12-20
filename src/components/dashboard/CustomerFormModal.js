import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { recordGpsEvent } from '../../services/gpsService';
import { colors, spacing } from '../../theme';

const fieldConfig = [
  ['address', 'Address'], ['state', 'State'], ['city', 'City'], ['landmark', 'Landmark'],
  ['pincode', 'Pincode'], ['location_url', 'Location Link'], ["owner_name", "Owner's Name"],
  ['primary_phone', 'Primary Phone'], ['additional_phone', 'Additional Phone'],
  ['personal_email', 'Email ID'], ['business_email', 'Business Email ID'],
];
const requiredFields = new Set(['address', 'state', 'city', 'pincode', 'primary_phone', 'personal_email']);

function profileFromResponse(response, fallback) {
  return response?.customer || response || fallback;
}

function formatVerifiedDate(value) {
  return value ? String(value) : '';
}

function isTruthyStatus(value) {
  return value === true || value === 1 || ['1', 'true', 'yes', 'y', 'verified'].includes(String(value || '').trim().toLowerCase());
}

function normalizeProfile(profile) {
  if (!profile) return profile;
  return {
    ...profile,
    verified: isTruthyStatus(profile.verified ?? profile.consent_flag ?? profile.consentFlag),
    otp_pending: isTruthyStatus(profile.otp_pending ?? profile.otpPending),
  };
}

function coordinatesFromLocation(value) {
  const match = String(value || '').match(/(-?\d+(?:\.\d+)?)[, ]+(-?\d+(?:\.\d+)?)/);
  return match ? `${match[1]}, ${match[2]}` : '';
}

function locationUrlFromCoordinates(value) {
  const match = String(value || '').match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!match) return '';
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return '';
  return `https://maps.google.com/?q=${latitude},${longitude}`;
}

export default function CustomerFormModal({ visible, routeId, customer, onClose, onUpdated }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState(customer || null);
  const [fields, setFields] = useState({});
  const [mapCoordinates, setMapCoordinates] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpSecondsRemaining, setOtpSecondsRemaining] = useState(0);
  const [otp, setOtp] = useState('');
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState('');

  const readOnly = Boolean(profile?.verified);
  const canUseConsent = consent && saved && !readOnly;
  const title = profile?.name || customer?.name || 'Customer details';

  useEffect(() => {
    if (otpSecondsRemaining <= 0) return undefined;
    const timer = setInterval(() => setOtpSecondsRemaining((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [otpSecondsRemaining]);
  const statusLabel = readOnly ? `Verified${formatVerifiedDate(profile?.verified_on) ? ` · ${formatVerifiedDate(profile.verified_on)}` : ''}` : profile?.otp_pending || otpRequested ? 'OTP requested' : 'Unverified';

  useEffect(() => {
    if (!visible || !customer) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return null;
      setLoading(true);
      setMessage('');
      setSaved(false);
      setOtpRequested(isTruthyStatus(customer.otp_pending));
      setOtpSecondsRemaining(0);
      setConsent(false);
      setOtp('');
      return authService.getRouteCustomer(routeId, customer.customer_id);
    })
      .then((response) => {
        if (!active) return;
        const nextProfile = normalizeProfile(profileFromResponse(response, customer));
        setProfile(nextProfile);
        setFields(Object.fromEntries(fieldConfig.map(([key]) => [key, nextProfile?.[key] ?? ''])));
        setMapCoordinates(coordinatesFromLocation(nextProfile?.location_url));
      })
      .catch((error) => { if (active) setMessage(error.message || 'Customer details are temporarily unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [customer, routeId, visible]);

  function updateField(key, value) {
    setFields((current) => ({ ...current, [key]: value }));
    if (saved) setSaved(false);
  }

  async function save() {
    const required = ['address', 'state', 'city', 'pincode', 'primary_phone', 'personal_email'];
    if (required.some((key) => !String(fields[key] || '').trim())) {
      setMessage('Complete the required customer fields before saving.');
      return;
    }
    if (!/^\d{10}$/.test(String(fields.primary_phone || '').trim())) {
      setMessage('Primary Phone must contain 10 digits.');
      return;
    }
    setBusy(true); setMessage('');
    try {
      const coordinateUrl = locationUrlFromCoordinates(mapCoordinates);
      if (mapCoordinates.trim() && !coordinateUrl) {
        setMessage('Enter coordinates as latitude, longitude.');
        setBusy(false);
        return;
      }
      const response = await authService.updateRouteCustomer(routeId, profile.customer_id, { ...fields, ...(coordinateUrl ? { location_url: coordinateUrl } : {}) });
      const nextProfile = normalizeProfile(profileFromResponse(response, { ...profile, ...fields }));
      setProfile(nextProfile); setSaved(true); setOtpRequested(isTruthyStatus(nextProfile.otp_pending));
      onUpdated?.(nextProfile);
      setMessage('Customer details saved.');
    } catch (error) {
      setMessage(error.message || 'Customer details could not be saved.');
    } finally { setBusy(false); }
  }

  async function requestOtp() {
    setBusy(true); setMessage('');
    try {
      const response = await authService.requestRouteCustomerConsentOtp(routeId, profile.customer_id);
      setOtpRequested(true);
      setOtpSecondsRemaining(Number(response?.retry_after_seconds) || 120);
      setMessage('Consent OTP sent to the customer.');
    } catch (error) {
      const retryAfter = Number(error.apiResponse?.data?.retry_after_seconds || error.apiResponse?.retry_after_seconds || 0);
      if (retryAfter > 0) setOtpSecondsRemaining(retryAfter);
      setMessage(error.code === 'otp_cooldown' ? `Please wait ${retryAfter || 120} seconds before requesting another OTP.` : error.message || 'Consent OTP could not be sent.');
    } finally { setBusy(false); }
  }

  async function verifyOtp() {
    if (!/^\d{4}$/.test(otp.trim())) { setMessage('Enter the 4-digit customer OTP.'); return; }
    setBusy(true); setMessage('');
    try {
      await authService.verifyRouteCustomerConsentOtp(routeId, profile.customer_id, otp.trim());
      void recordGpsEvent('verification', user, profile.customer_id);
      const nextProfile = { ...profile, verified: true, verified_on: new Date().toISOString() };
      setProfile(nextProfile); onUpdated?.(nextProfile); setMessage('Customer consent verified.');
    } catch (error) {
      setMessage(error.message || 'The customer OTP could not be verified.');
    } finally { setBusy(false); }
  }

  return <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
    <View style={styles.backdrop}><View style={styles.sheet}>
      <View style={styles.header}><View style={styles.headerCopy}><Text style={styles.title}>{title}</Text><Text style={styles.subtitle}>{profile?.customer_type || 'Customer'} · Route {routeId}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close customer details" onPress={onClose} style={styles.close}><Text style={styles.closeText}>×</Text></Pressable></View>
      {loading ? <View style={styles.loader}><ActivityIndicator color={colors.blue} /><Text style={styles.muted}>Loading customer details…</Text></View> : <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.statusBanner, readOnly ? styles.verifiedBanner : styles.unverifiedBanner]}><View style={[styles.statusDot, readOnly ? styles.verifiedDot : styles.unverifiedDot]} /><View style={styles.statusCopy}><Text style={styles.statusTitle}>{statusLabel}</Text><Text style={styles.statusDetail}>{readOnly ? 'Customer details are read-only.' : 'Save details before requesting consent OTP.'}</Text></View></View>
        {message ? <View style={[styles.messageBanner, /saved|sent|verified/i.test(message) ? styles.successMessage : styles.errorMessage]}><Text style={styles.messageBannerText}>{message}</Text></View> : null}
        {fieldConfig.map(([key, label]) => <View key={key} style={styles.field}>
          <Text style={styles.fieldLabel}>{label}{requiredFields.has(key) ? <Text style={styles.requiredMark}> *</Text> : null}</Text>
          <TextInput value={String(fields[key] || '')} onChangeText={(value) => updateField(key, value)} editable={!readOnly && !busy} maxLength={key === 'address' ? 300 : undefined} multiline={key === 'address'} numberOfLines={key === 'address' ? 4 : 1} textAlignVertical={key === 'address' ? 'top' : 'center'} keyboardType={key.includes('phone') || key === 'pincode' ? 'phone-pad' : key.includes('email') ? 'email-address' : key === 'location_url' ? 'url' : 'default'} style={[styles.input, key === 'address' && styles.addressInput, readOnly && styles.readOnlyInput]} placeholder={`Enter ${label.toLowerCase()}`} placeholderTextColor={colors.muted} />
          {key === 'address' ? <Text style={styles.characterCounter}>{String(fields[key] || '').length}/300</Text> : null}
        </View>)}
        <View style={styles.field}><Text style={styles.fieldLabel}>Latitude, Longitude</Text><TextInput value={mapCoordinates} onChangeText={(value) => { setMapCoordinates(value); if (saved) setSaved(false); }} editable={!readOnly && !busy} keyboardType="numbers-and-punctuation" style={[styles.input, readOnly && styles.readOnlyInput]} placeholder="18.5204, 73.8567" placeholderTextColor={colors.muted} /><Pressable disabled={busy} onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${title}, ${fields.city || ''}, ${fields.state || ''}`)}`).catch(() => null)} style={{ alignSelf: 'flex-start', marginTop: spacing.xs, paddingVertical: 7, paddingHorizontal: spacing.sm, borderRadius: 9, backgroundColor: colors.blueLight }}><Text style={{ color: colors.blue, fontSize: 11, fontWeight: '800' }}>Search this customer in Google Maps</Text></Pressable></View>
        {!readOnly ? <>
          <Pressable accessibilityRole="button" disabled={busy || saved} onPress={save} style={[styles.primaryButton, (busy || saved) && styles.disabledButton]}><Text style={styles.primaryButtonText}>{busy ? 'Saving…' : saved ? 'Saved' : 'Save'}</Text></Pressable>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} disabled={busy} onPress={() => setConsent((value) => !value)} style={styles.consentRow}><View style={[styles.checkbox, consent && styles.checkboxChecked]}>{consent ? <Text style={styles.checkmark}>✓</Text> : null}</View><Text style={styles.consentText}>I confirm the customer consents to registering this information.</Text></Pressable>
          {!otpRequested ? <Pressable accessibilityRole="button" disabled={busy || !canUseConsent} onPress={requestOtp} style={[styles.secondaryButton, (busy || !canUseConsent) && styles.disabledButton]}><Text style={styles.secondaryButtonText}>Send OTP</Text></Pressable> : <View style={styles.otpBlock}>
            <Text style={styles.otpHint}>Enter the 4-digit OTP sent to the customer&apos;s primary phone.</Text>
            <TextInput value={otp} onChangeText={(value) => setOtp(value.replace(/\D/g, '').slice(0, 4))} editable={!busy} keyboardType="number-pad" maxLength={4} style={styles.input} placeholder="4-digit OTP" placeholderTextColor={colors.muted} />
            <Pressable accessibilityRole="button" disabled={busy} onPress={verifyOtp} style={[styles.primaryButton, busy && styles.disabledButton]}><Text style={styles.primaryButtonText}>Verify OTP</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={busy || !canUseConsent || otpSecondsRemaining > 0} onPress={requestOtp} style={[styles.secondaryButton, (busy || !canUseConsent || otpSecondsRemaining > 0) && styles.disabledButton]}><Text style={styles.secondaryButtonText}>{otpSecondsRemaining > 0 ? `Resend OTP in ${Math.floor(otpSecondsRemaining / 60)}:${String(otpSecondsRemaining % 60).padStart(2, '0')}` : 'Resend OTP'}</Text></Pressable>
          </View>}
        </> : null}
      </ScrollView>}
    </View></View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10, 27, 38, 0.5)' },
  sheet: { maxHeight: '92%', backgroundColor: colors.canvas, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, backgroundColor: colors.navy },
  headerCopy: { flex: 1 }, title: { color: colors.white, fontSize: 20, fontWeight: '900' }, subtitle: { color: '#C6D6DD', fontSize: 12, marginTop: 4 }, close: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }, closeText: { color: colors.white, fontSize: 26, lineHeight: 28, fontWeight: '300' }, content: { padding: spacing.lg, paddingBottom: 36 }, loader: { padding: spacing.xl, alignItems: 'center', gap: spacing.sm }, muted: { color: colors.muted, fontSize: 12 }, statusBanner: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, borderRadius: 14, marginBottom: spacing.md }, verifiedBanner: { backgroundColor: '#E5F8F0' }, unverifiedBanner: { backgroundColor: '#FFF4E5' }, statusDot: { width: 12, height: 12, borderRadius: 6, marginRight: spacing.sm }, unverifiedDot: { backgroundColor: '#E39A35' }, verifiedDot: { backgroundColor: '#22B59D' }, statusCopy: { flex: 1 }, statusTitle: { color: colors.ink, fontWeight: '900', fontSize: 13 }, statusDetail: { color: colors.muted, fontSize: 11, marginTop: 3 }, messageBanner: { borderRadius: 12, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1 }, successMessage: { backgroundColor: '#E5F8F0', borderColor: '#22B59D' }, errorMessage: { backgroundColor: '#FFF0EF', borderColor: '#D92D20' }, messageBannerText: { color: colors.ink, fontSize: 13, fontWeight: '800', textAlign: 'center' }, field: { marginBottom: spacing.sm }, fieldLabel: { color: colors.navy, fontSize: 11, fontWeight: '800', marginBottom: 5 }, requiredMark: { color: '#D92D20' }, input: { minHeight: 45, borderWidth: 1, borderColor: colors.border, borderRadius: 11, backgroundColor: colors.white, paddingHorizontal: spacing.md, color: colors.ink, fontSize: 14 }, addressInput: { minHeight: 96, paddingTop: spacing.sm, paddingBottom: spacing.sm }, characterCounter: { color: colors.muted, fontSize: 11, textAlign: 'right', marginTop: 3 }, readOnlyInput: { backgroundColor: '#F1F4F5', color: colors.muted }, primaryButton: { minHeight: 46, borderRadius: 12, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm }, primaryButtonText: { color: colors.white, fontWeight: '900', fontSize: 14 }, secondaryButton: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.blue, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm }, secondaryButtonText: { color: colors.blue, fontWeight: '900', fontSize: 14 }, disabledButton: { opacity: 0.45 }, consentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md }, checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.muted, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }, checkboxChecked: { backgroundColor: colors.blue, borderColor: colors.blue }, checkmark: { color: colors.white, fontWeight: '900' }, consentText: { flex: 1, color: colors.ink, fontSize: 11, lineHeight: 16 }, otpBlock: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }, otpHint: { color: colors.muted, fontSize: 11, lineHeight: 16 },
});
