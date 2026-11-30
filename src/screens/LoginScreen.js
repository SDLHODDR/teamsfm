import React, { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import FormField from '../components/FormField';
import { useAuth } from '../context/AuthContext';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { colors, spacing } from '../theme';

export default function LoginScreen() {
  const { signIn, status, error } = useAuth();
  const { width, height } = useResponsiveLayout();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [validation, setValidation] = useState({});
  const isSigningIn = status === 'signing-in';

  async function handleSubmit() {
    const nextValidation = {};
    if (!username.trim()) nextValidation.username = 'Employee ID is required.';
    if (!password) nextValidation.password = 'Password is required.';
    setValidation(nextValidation);
    if (Object.keys(nextValidation).length) return;
    try { await signIn(username, password); } catch { /* AuthContext exposes the message. */ }
  }

  const frameWidth = Math.max(280, Math.min(420, width - spacing.lg, (height - spacing.lg * 2) * (888 / 1771)));
  const frameHeight = frameWidth * (1771 / 888);
  const logoWidth = frameWidth * 0.58;
  const logoHeight = frameWidth * 0.29;
  const logoTop = frameHeight * 0.105;
  const logoLeft = frameWidth * 0.21;

  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={[styles.loginFrame, { width: frameWidth, height: frameHeight }]}>
        <Image
          source={require('../../assets/teamSFM-login-background-clean.png')}
          resizeMode="stretch"
          style={[styles.referenceImage, { width: frameWidth, height: frameHeight }]}
          accessibilityLabel="teamSFM login screen"
        />
        <Image
          source={require('../../assets/teamSFM-logo-blue.png')}
          resizeMode="contain"
          style={[styles.loginLogo, { width: logoWidth, height: logoHeight, top: logoTop, left: logoLeft }]}
          accessibilityLabel="teamSFM logo"
        />
        <View style={styles.formPanel}>
          <FormField compact icon="ID" value={username} onChangeText={setUsername} placeholder="Employee ID" error={validation.username} editable={!isSigningIn} />
          <FormField compact icon="P" value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry error={validation.password} editable={!isSigningIn} />
          <View style={styles.optionsRow}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: rememberMe }} onPress={() => setRememberMe((value) => !value)} style={styles.rememberOption}>
              <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}><Text style={styles.checkmark}>{rememberMe ? String.fromCharCode(10003) : ''}</Text></View>
              <Text style={styles.optionText}>Remember Me</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => {}}><Text style={styles.forgotText}>Forgot Password?</Text></Pressable>
          </View>
          {error ? <Text style={styles.serverError}>{error.message}</Text> : null}
          <Pressable accessibilityRole="button" disabled={isSigningIn} onPress={handleSubmit} style={({ pressed }) => [styles.button, pressed && styles.pressed, isSigningIn && styles.disabled]}>
            {isSigningIn ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>LOGIN</Text>}
          </Pressable>
        </View>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#DCEAF3' },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.md },
  loginFrame: { width: 330, overflow: 'hidden', borderRadius: 18, borderWidth: 1, borderColor: '#C5DCE8', backgroundColor: '#FFFFFF', shadowColor: '#44758D', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 18, elevation: 8 },
  referenceImage: { position: 'absolute', left: 0, top: 0 },
  loginLogo: { position: 'absolute', borderRadius: 12, overflow: 'hidden', backgroundColor: '#2D3980', transform: [{ scale: 1.08 }] },
  formPanel: { position: 'absolute', left: 0, right: 0, top: '43%', paddingHorizontal: '9%', paddingTop: spacing.md },
  optionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -2, marginBottom: spacing.md },
  rememberOption: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  checkbox: { width: 18, height: 18, borderRadius: 4, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  checkboxChecked: { borderColor: colors.green, backgroundColor: colors.green },
  checkmark: { color: colors.white, fontSize: 13, fontWeight: '900', lineHeight: 16 },
  optionText: { color: colors.ink, fontSize: 10, fontWeight: '700' },
  forgotText: { color: colors.blue, fontSize: 10, fontWeight: '800', textDecorationLine: 'underline' },
  serverError: { color: '#B34242', backgroundColor: '#FCEEEE', borderRadius: 8, padding: spacing.xs, fontSize: 10, marginBottom: spacing.sm },
  button: { minHeight: 42, borderRadius: 22, backgroundColor: '#4CAF00', alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  buttonText: { color: colors.white, fontSize: 13, fontWeight: '900', letterSpacing: 0.5 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.6 },
});
