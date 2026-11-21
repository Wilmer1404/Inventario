import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Asset } from 'expo-asset';

export default function RootLayout() {
  useEffect(() => {
    Asset.loadAsync([
      require('../assets/images/escudo-marcona.png'),
    ]).catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
        <Stack.Screen name="bien/[qr]" options={{ headerShown: false }} />
        <Stack.Screen name="bien/nuevo" options={{ headerShown: false }} />
      </Stack>
    </SafeAreaProvider>
  );
}
