import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useFonts } from 'expo-font';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Welcome } from '@/components/welcome';
import { StoreProvider, useStore } from '@/store/store';
import { ThemeProvider, useTheme } from '@/store/theme';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    // Keeps the app itself on the phone, so it opens away from home.
    if (!__DEV__ && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(console.error);
    }
  }, []);

  // If the fonts fail the app still works with the system font.
  if (!fontsLoaded && !fontError) return null;

  return (
    <StoreProvider>
      <ThemeProvider>
        <Navigation />
      </ThemeProvider>
    </StoreProvider>
  );
}

function Navigation() {
  const { colors } = useTheme();
  const paired = useStore().name !== null;
  if (!paired) return <Welcome />;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="transaction" options={{ presentation: 'fullScreenModal' }} />
      <Stack.Screen name="recurring" options={{ presentation: 'fullScreenModal' }} />
      <Stack.Screen name="recurring-edit" options={{ presentation: 'fullScreenModal' }} />
      <Stack.Screen name="budget" options={{ presentation: 'fullScreenModal' }} />
      <Stack.Screen name="currency" options={{ presentation: 'fullScreenModal' }} />
    </Stack>
  );
}

/** Shown if the app can't start or a screen crashes. Plain colors: the theme may not exist yet. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.error}>
      <Text style={styles.errorTitle}>Something went wrong</Text>
      <Text style={styles.errorText}>Everything you saved is still on this phone.</Text>
      <Text style={styles.errorText}>{error.message}</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
        <Text style={styles.retryText}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  error: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
    backgroundColor: '#0B0C0F',
  },
  errorTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  errorText: { color: '#9BA3AE', fontSize: 15, textAlign: 'center' },
  retry: { backgroundColor: '#5D63F5', borderRadius: 999, paddingHorizontal: 28, paddingVertical: 14 },
  retryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
