import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { useFonts } from 'expo-font';
import { getLocales } from 'expo-localization';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Welcome } from '@/components/welcome';
import { chooseLanguage } from '@/lib/languages';
import { LanguageProvider } from '@/store/language';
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
      <LanguageProvider>
        <ThemeProvider>
          <Navigation />
        </ThemeProvider>
      </LanguageProvider>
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
    </Stack>
  );
}

/** Shown if the app can't start or a screen crashes. Plain colors and the device's language, as the settings may not exist yet. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const text = chooseLanguage('system', getLocales()[0].languageCode).crash;
  return (
    <View style={styles.error}>
      <Text style={styles.errorTitle}>{text.title}</Text>
      <Text style={styles.errorText}>{text.help}</Text>
      <Text style={styles.errorText}>{error.message}</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
        <Text style={styles.retryText}>{text.retry}</Text>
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
    backgroundColor: '#111B17',
  },
  errorTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  errorText: { color: '#9DB0A7', fontSize: 15, textAlign: 'center' },
  retry: { backgroundColor: '#8CE6B0', borderRadius: 999, paddingHorizontal: 28, paddingVertical: 14 },
  retryText: { color: '#111B17', fontSize: 16, fontWeight: '600' },
});
