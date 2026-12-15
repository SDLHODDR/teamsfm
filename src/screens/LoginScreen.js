import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import FormField from '../components/FormField';
import { useAuth } from '../context/AuthContext';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { authService } from '../services/authService';
import { colors, spacing } from '../theme';

export default function LoginScreen() {
  const { signIn, status, error } = useAuth();
  const { width, height } = useResponsiveLayout();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotStatus, setForgotStatus] = useState(null);
  const [isRequestingReset, setIsRequestingReset] = useState(false);
  const [validation, setValidation] = useState({});
  const [dbHealth, setDbHealth] = useState(null);
  const [isCheckingDb, setIsCheckingDb] = useState(false);
  const isSigningIn = status === 'signing-in';

  useEffect(() => {
    authService.getRememberedUsername().then((rememberedUsername) => {
      if (rememberedUsername) setUsername(rememberedUsername);
    }).catch(() => {});
  }, []);

  async function handleSubmit() {
    const nextValidation = {};
    if (!username.trim()) nextValidation.username = 'Employee ID is required.';
    if (!password) nextValidation.password = 'Password is required.';
    setValidation(nextValidation);
    if (Object.keys(nextValidation).length) return;
    try { await signIn(username, password, rememberMe); } catch { /* AuthContext exposes the message. */ }
  }

  async function handlePasswordReset() {
    const employeeCode = username.trim();
    if (!employeeCode) {
      setForgotStatus({ type: 'error', message: 'Employee ID is required.' });
      return;
    }
    setIsRequestingReset(true);
    setForgotStatus(null);
    try {
      await authService.requestPasswordReset(employeeCode);
      setForgotStatus({ type: 'success', message: 'If the employee code is registered, a password reset link has been sent to the registered email address.' });
    } catch (resetError) {
      setForgotStatus({ type: 'error', message: resetError.message || 'Unable to request a password reset.' });
    } finally {
      setIsRequestingReset(false);
    }
  }

  async function handleDatabaseHealthCheck() {
    setIsCheckingDb(true);
    setDbHealth({ type: 'checking', message: 'Checking database connection...' });
    try {
      const result = await authService.checkDatabaseHealth();
      setDbHealth({ type: 'success', message: result.status === 'connected' ? 'Database connection is healthy.' : 'API responded, but database status is unknown.' });
    } catch (healthError) {
      setDbHealth({ type: 'error', message: healthError.message || 'Database health check failed.' });
    } finally {
      setIsCheckingDb(false);
    }
  }

  const frameWidth = Math.max(280, Math.min(420, width - spacing.lg, (height - spacing.lg * 2) * (888 / 1771)));
  const frameHeight = frameWidth * (1771 / 888);
  const logoWidth = frameWidth * 0.58;
  const logoHeight = frameWidth * 0.29;
  const logoTop = frameHeight * 0.105;
  const logoLeft = frameWidth * 0.21;

  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <ScrollView contentContainerStyle={[styles.scroll, { minHeight: height }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
      <View style={[styles.loginFrame, { width: frameWidth, height: frameHeight }]}>
        <Image
          source={require('../../assets/teamSFM-login-background-clean.png')}
          resizeMode="stretch"
          style={[styles.referenceImage, { width: frameWidth, height: frameHeight }]}
          accessibilityLabel="teamSFM login screen"
        />
        <Image
          source={require('../../assets/teamSFM-logo-color-transparent.png')}
          resizeMode="contain"
          style={[styles.loginLogo, { width: logoWidth, height: logoHeight, top: logoTop, left: logoLeft }]}
          accessibilityLabel="teamSFM logo"
        />
        <View style={[styles.formPanel, showForgotPassword && styles.forgotPanel]}>
          {showForgotPassword ? <>
            <Text style={styles.formTitle}>Forgot Password</Text>
            <Text style={styles.formHint}>Enter your employee ID and we’ll send a reset link to your registered email.</Text>
            <FormField compact icon="ID" value={username} onChangeText={setUsername} placeholder="Employee ID" editable={!isRequestingReset} />
            {forgotStatus ? <Text style={[styles.serverError, forgotStatus.type === 'success' && styles.healthSuccess]}>{forgotStatus.message}</Text> : null}
            <Pressable accessibilityRole="button" disabled={isRequestingReset} onPress={handlePasswordReset} style={({ pressed }) => [styles.button, pressed && styles.pressed, isRequestingReset && styles.disabled]}>
              {isRequestingReset ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>SEND RESET LINK</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => { setShowForgotPassword(false); setForgotStatus(null); }} style={styles.backButton}><Text style={styles.forgotText}>Back to Login</Text></Pressable>
          </> : <>
            <FormField compact icon="ID" value={username} onChangeText={setUsername} placeholder="Employee ID" error={validation.username} editable={!isSigningIn} />
            <FormField compact icon="P" value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry error={validation.password} editable={!isSigningIn} />
            <View style={styles.optionsRow}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: rememberMe }} onPress={() => setRememberMe((value) => !value)} style={styles.rememberOption}>
                <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}><Text style={styles.checkmark}>{rememberMe ? String.fromCharCode(10003) : ''}</Text></View>
                <Text style={styles.optionText}>Remember Me</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setShowForgotPassword(true)}><Text style={styles.forgotText}>Forgot Password?</Text></Pressable>
            </View>
            {error ? <Text style={styles.serverError}>{error.message}</Text> : null}
            <Pressable accessibilityRole="button" disabled={isSigningIn} onPress={handleSubmit} style={({ pressed }) => [styles.button, pressed && styles.pressed, isSigningIn && styles.disabled]}>
              {isSigningIn ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>LOGIN</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={isCheckingDb || isSigningIn} onPress={handleDatabaseHealthCheck} style={({ pressed }) => [styles.healthButton, pressed && styles.pressed, (isCheckingDb || isSigningIn) && styles.disabled]}>
              {isCheckingDb ? <ActivityIndicator color={colors.blue} /> : <Text style={styles.healthButtonText}>CHECK DB CONNECTION</Text>}
            </Pressable>
            {dbHealth ? <Text style={[styles.healthStatus, dbHealth.type === 'success' && styles.healthSuccess, dbHealth.type === 'error' && styles.healthError]}>{dbHealth.message}</Text> : null}
          </>}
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
  loginLogo: { position: 'absolute', borderRadius: 12, overflow: 'hidden', backgroundColor: 'transparent', transform: [{ scale: 1.08 }] },
  formPanel: { position: 'absolute', left: 0, right: 0, top: '43%', paddingHorizontal: '9%', paddingTop: spacing.md },
  forgotPanel: { top: '40%' },
  formTitle: { color: colors.navy, fontSize: 18, fontWeight: '900', textAlign: 'center', marginBottom: spacing.xs },
  formHint: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center', marginBottom: spacing.md },
  backButton: { alignItems: 'center', paddingVertical: spacing.sm },
  optionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -2, marginBottom: spacing.md },
  rememberOption: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  checkbox: { width: 18, height: 18, borderRadius: 4, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  checkboxChecked: { borderColor: colors.green, backgroundColor: colors.green },
  checkmark: { color: colors.white, fontSize: 13, fontWeight: '900', lineHeight: 16 },
  optionText: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  forgotText: { color: colors.blue, fontSize: 11, fontWeight: '800', textDecorationLine: 'underline' },
  serverError: { color: '#B34242', backgroundColor: '#FCEEEE', borderRadius: 8, padding: spacing.xs, fontSize: 11, marginBottom: spacing.sm },
  button: { minHeight: 42, borderRadius: 22, backgroundColor: '#4CAF00', alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  buttonText: { color: colors.white, fontSize: 14, fontWeight: '900', letterSpacing: 0.5 },
  healthButton: { minHeight: 34, borderRadius: 18, borderWidth: 1, borderColor: colors.blue, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  healthButtonText: { color: colors.blue, fontSize: 11, fontWeight: '900', letterSpacing: 0.3 },
  healthStatus: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: spacing.xs },
  healthSuccess: { color: '#327A4B' },
  healthError: { color: '#B34242' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.6 },
});
