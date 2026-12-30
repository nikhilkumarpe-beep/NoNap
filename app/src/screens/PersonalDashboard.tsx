import React, { useEffect, useState, useRef } from 'react';
import { Alert, AppState, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useDetection } from '../hooks/useDetection';
import { colors } from '../theme/colors';
import * as Haptics from 'expo-haptics';
import { db } from '../services/DatabaseService';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { CameraView, useCameraPermissions } from 'expo-camera';

import { deleteAsync } from 'expo-file-system/legacy';
import { Audio } from 'expo-av';

let MaterialCommunityIcons: any;
try { MaterialCommunityIcons = require('@expo/vector-icons').MaterialCommunityIcons; } catch (e) {
  MaterialCommunityIcons = ({ name, size, color }: any) => <View style={{ width: size, height: size, backgroundColor: color }} />;
}

export default function PersonalDashboard() {
  const navigation = useNavigation<any>();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [paused, setPaused] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [size, setSize] = useState<string>();
  const [failure, setFailure] = useState('');
  const focused = useIsFocused();
  const active = focused && foreground && !paused && !!permission?.granted;
  const { ear, mar, state, error, alarm_latched, isConnected, sendFrame, canSend } = useDetection(active);
  const warning = active && (state === 'DROWSY' || alarm_latched);
  const sound = useRef<Audio.Sound | null>(null);

  useEffect(() => {
    const listener = AppState.addEventListener('change', next => setForeground(next === 'active'));
    return () => listener.remove();
  }, []);

  useEffect(() => {
    let disposed = false;
    async function prepare() {
      await Audio.setAudioModeAsync({playsInSilentModeIOS: true});
      const loaded = await Audio.Sound.createAsync(require('../../assets/warning.wav'));
      if (disposed) await loaded.sound.unloadAsync();
      else sound.current = loaded.sound;
    }
    prepare().catch(() => { if (!disposed) setFailure('Audio unavailable. Check device sound.'); });
    return () => {
      disposed = true;
      void sound.current?.unloadAsync().catch(() => {});
      sound.current = null;
    };
  }, []);

  useEffect(() => {
    if (!warning) return;
    const notify = () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      void sound.current?.replayAsync().catch(() => setFailure('Audio unavailable'));
    };
    notify();
    void db.logAlert({driverId: 'me', type: 'DROWSY'}).catch(() => setFailure('Log unavailable'));
    const repeat = setInterval(notify, 2500);
    return () => { clearInterval(repeat); void sound.current?.stopAsync().catch(() => {}); };
  }, [warning]);

  const prepareCamera = async () => {
    try {
      const options = await cameraRef.current?.getAvailablePictureSizesAsync();
      const pixels = (value: string) => {
        const [w,h] = value.split('x').map(Number);
        return w*h;
      };
      const sizes = options?.filter(x => pixels(x) > 0 && pixels(x) <= 2560*1440);
      const best = sizes?.sort((a,b) => Math.abs(pixels(a)-640*480)-Math.abs(pixels(b)-640*480))[0];
      setSize(best || 'default');
    } catch { setSize('default'); }
  };

  useEffect(() => {
    if (!active || !isConnected || !size) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function capture() {
      if (cancelled) return;
      try {
        if (canSend() && cameraRef.current) {
          const image = await cameraRef.current.takePictureAsync({ quality: 0.35, base64: true });
          try {
            if (!cancelled && image?.base64) sendFrame(image.base64);
          } finally {
            if (image?.uri.startsWith('file://')) await deleteAsync(image.uri, {idempotent: true});
          }
        }
      } catch {
        if (!cancelled) setFailure('Camera unavailable. Pause and resume to retry.');
      }
      if (!cancelled) timer = setTimeout(capture, 200);
    }
    void capture();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active, isConnected, size, canSend, sendFrame]);

  const testAlarm = async () => {
    try {
      if (!sound.current) throw Error();
      await sound.current.replayAsync();
    } catch { Alert.alert('Sound unavailable', 'Check audio output and retry before monitoring.'); }
  };
  const label = paused ? 'PAUSED' : state === 'UNKNOWN' ? 'NO READING' : state;
  const statusColor = paused || state === 'UNKNOWN' ? colors.textSecondary : state === 'ALERT' ? colors.success : state === 'CAUTION' ? colors.caution : colors.danger;

  // SAFE MODE: Use standard View instead of Animated.View to bypass NativeWorklets error
  const containerStyle = [
    styles.container,
    { backgroundColor: state === 'DROWSY' ? colors.danger + '22' : colors.bg }
  ];

  return (
    <View style={containerStyle}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="chevron-left" size={32} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Driver Mode</Text>
        <View style={styles.statusContainer}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={styles.statusText}>{label}</Text>
        </View>
      </View>

      {/* Camera View */}
      <View style={styles.cameraPlaceholder}>
        {active ? (
          <CameraView 
            ref={cameraRef}
            style={StyleSheet.absoluteFill} 
            onCameraReady={prepareCamera}
            onMountError={() => setFailure('Camera failed to start')}
            pictureSize={size === 'default' ? undefined : size}
            facing="front"
          />
        ) : permission?.granted ? (
          <Text style={styles.cameraText}>Camera paused</Text>
        ) : (
          <View style={styles.permissionContainer}>
            <Text style={styles.cameraText}>Camera Permission Required</Text>
            <TouchableOpacity onPress={requestPermission} style={styles.permissionButton}>
              <Text style={styles.permissionButtonText}>Grant Permission</Text>
            </TouchableOpacity>
          </View>
        )}
        <View style={styles.overlayInfo}>
           <Text style={{color: colors.textSecondary}}>{!active ? "Monitoring off" : failure || (!isConnected ? "Reconnecting to detector…" : error || (state === "UNKNOWN" ? "Waiting for camera" : "Detector connected"))}</Text>
        </View>
      </View>

      {/* Metrics */}
      <View style={styles.metricsContainer}>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>Eye ratio (EAR)</Text>
          <Text style={[styles.metricValue, { color: colors.chartEAR }]}>{state === 'UNKNOWN' ? '—' : ear.toFixed(3)}</Text>
        </View>
        <View style={styles.metricBox}>
          <Text style={styles.metricLabel}>Mouth ratio (MAR)</Text>
          <Text style={[styles.metricValue, { color: colors.chartMAR }]}>{state === 'UNKNOWN' ? '—' : mar.toFixed(3)}</Text>
        </View>
      </View>

      {/* Settings / Actions */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.button} onPress={() => {setFailure(''); setSize(undefined); setPaused(!paused);}}>
          <Text style={styles.buttonText}>{paused ? 'Resume' : 'Pause'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.button, styles.emergencyButton]} onPress={testAlarm}>
          <Text style={styles.buttonText}>Test alarm</Text>
        </TouchableOpacity>
      </View>

      {warning && (
        <View style={styles.alertOverlay} pointerEvents="none">
          <View style={styles.alertBox}>
            <Text style={styles.alertText}>{state === 'UNKNOWN' ? 'CHECK CAMERA' : 'DROWSY'}</Text>
            <Text style={styles.alertSubtext}>PULL OVER SAFELY</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 50,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 20,
    alignItems: 'center',
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: 24,
    fontWeight: 'bold',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  statusText: {
    color: colors.textPrimary,
    fontWeight: 'bold',
  },
  cameraPlaceholder: {
    flex: 1,
    marginHorizontal: 20,
    backgroundColor: colors.surface,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  cameraText: {
    color: colors.textMuted,
    fontSize: 18,
    textAlign: 'center',
  },
  permissionContainer: {
    padding: 20,
    alignItems: 'center',
  },
  permissionButton: {
    marginTop: 20,
    backgroundColor: colors.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  permissionButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  overlayInfo: {
    position: 'absolute',
    bottom: 20,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  metricsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
  },
  metricBox: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    padding: 20,
    borderRadius: 16,
    marginHorizontal: 5,
    alignItems: 'center',
  },
  metricLabel: {
    color: colors.textSecondary,
    fontSize: 14,
    marginBottom: 8,
  },
  metricValue: {
    fontSize: 28,
    fontWeight: 'bold',
  },
  footer: {
    flexDirection: 'row',
    padding: 20,
    justifyContent: 'space-between',
  },
  button: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  emergencyButton: {
    backgroundColor: colors.danger + '33',
    borderColor: colors.danger,
    borderWidth: 1,
  },
  buttonText: {
    color: colors.textPrimary,
    fontWeight: '600',
  },
  alertOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  alertBox: {
    backgroundColor: 'black',
    padding: 30,
    borderRadius: 20,
    alignItems: 'center',
  },
  alertText: {
    fontSize: 48,
    fontWeight: '900',
    color: 'white',
  },
  alertSubtext: {
    fontSize: 18,
    color: 'white',
    marginTop: 10,
    fontWeight: 'bold',
    textAlign: 'center',
  }
});
