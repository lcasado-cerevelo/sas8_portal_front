// app/_layout.tsx
import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import Toast from 'react-native-toast-message';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuthStore } from '../src/services/store';
import { Colors } from '../src/theme/colors';

export default function RootLayout() {
  const { setAuth, setLoading } = useAuthStore();

  useEffect(() => {
    // Restore session on app start
    (async () => {
      try {
        const token = await AsyncStorage.getItem('auth_token');
        const uRaw  = await AsyncStorage.getItem('auth_user');
        const cRaw  = await AsyncStorage.getItem('auth_client');
        if (token && uRaw && cRaw) {
          setAuth(JSON.parse(uRaw), JSON.parse(cRaw), token);
        } else {
          setLoading(false);
        }
      } catch {
        setLoading(false);
      }
    })();

    // Inyectar CSS de JsonForms solo en web
    if (Platform.OS === 'web') {
      const linkId = 'jsonforms-override-css';
      if (!document.getElementById(linkId)) {
        const link = document.createElement('link');
        link.id   = linkId;
        link.rel  = 'stylesheet';
        link.type = 'text/css';
        // Ruta relativa al bundle web de Expo — el archivo se copia a /public
        link.href = '/jsonforms.css';
        document.head.appendChild(link);
      }
    }
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" backgroundColor={Colors.primary} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)/select-municipality" />
        <Stack.Screen name="(auth)/register" />
        <Stack.Screen name="(auth)/login" />
        <Stack.Screen name="(auth)/recover" />
        <Stack.Screen name="(app)/dashboard" />
        <Stack.Screen name="(app)/application/index" />
        <Stack.Screen name="(app)/application/submitted" />
      </Stack>
      <Toast />
    </SafeAreaProvider>
  );
}
