import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { colors } from '../theme/colors';
import { useNavigation } from '@react-navigation/native';
import { db } from '../services/DatabaseService';

export default function LoginScreen() {
  const [isFleet, setIsFleet] = useState(false);
  const navigation = useNavigation<any>();

  const handleLogin = async () => {
    await db.login('demo@localhost', isFleet ? 'fleet' : 'personal');
    
    if (isFleet) {
      navigation.navigate('FleetDashboard');
    } else {
      navigation.navigate('PersonalDashboard');
    }
  };

  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.logoText}>NoNap</Text>
          <Text style={styles.tagline}>Intelligent Driver Monitoring</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.modeSelector}>
            <TouchableOpacity 
              style={[styles.modeButton, !isFleet && styles.modeButtonActive]} 
              onPress={() => setIsFleet(false)}
            >
              <Text style={[styles.modeButtonText, !isFleet && styles.modeButtonTextActive]}>Personal</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.modeButton, isFleet && styles.modeButtonActive]} 
              onPress={() => setIsFleet(true)}
            >
              <Text style={[styles.modeButtonText, isFleet && styles.modeButtonTextActive]}>Fleet Manager</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, {lineHeight: 22, marginBottom: 20}]}>
            {isFleet ? 'Explore sample drivers and acknowledge a simulated alert. No live vehicles are connected.' :
              'With your permission, the front camera sends frames to the configured detector. Test the alarm while parked. This is a research prototype.'}
          </Text>
          <TouchableOpacity style={styles.loginButton} onPress={handleLogin}>
            <Text style={styles.loginButtonText}>{isFleet ? 'Explore fleet demo' : 'Open driver mode'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 30,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 50,
  },
  logoText: {
    fontSize: 42,
    fontWeight: '900',
    color: colors.textPrimary,
    letterSpacing: -1,
  },
  tagline: {
    fontSize: 16,
    color: colors.textSecondary,
    marginTop: 8,
  },
  form: {
    backgroundColor: colors.surface,
    padding: 24,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeSelector: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: 12,
    padding: 4,
    marginBottom: 24,
  },
  modeButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  modeButtonActive: {
    backgroundColor: colors.surfaceElevated,
  },
  modeButtonText: {
    color: colors.textSecondary,
    fontWeight: '600',
  },
  modeButtonTextActive: {
    color: colors.textPrimary,
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 14,
    marginBottom: 8,
    fontWeight: '500',
  },
  input: {
    backgroundColor: colors.bg,
    borderRadius: 12,
    padding: 16,
    color: colors.textPrimary,
    fontSize: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  loginButton: {
    backgroundColor: colors.accent,
    paddingVertical: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  loginButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '700',
  },
  forgotPassword: {
    alignItems: 'center',
    marginTop: 16,
  },
  forgotPasswordText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 30,
  },
  footerText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  signUpText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
  },
});
