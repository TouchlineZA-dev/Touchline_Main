import { useFonts } from 'expo-font';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import 'react-native-reanimated';
import { AuthProvider } from '@/src/lib/auth/AuthContext';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue';
import { Lexend_600SemiBold, Lexend_700Bold } from '@expo-google-fonts/lexend';
import {
  OpenSans_400Regular,
  OpenSans_500Medium,
  OpenSans_600SemiBold,
  OpenSans_700Bold,
} from '@expo-google-fonts/open-sans';
import { initializeAds } from '@/src/lib/ads/initializeAds';
import { AdsReadyContext } from '@/src/lib/ads/AdsContext';
import { useAuth } from '@/src/lib/auth/AuthContext';
import { api } from '@/src/lib/api/client';

export {
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [adsReady, setAdsReady] = useState(false);
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    BebasNeue_400Regular,
    Lexend_600SemiBold,
    Lexend_700Bold,
    OpenSans_400Regular,
    OpenSans_500Medium,
    OpenSans_600SemiBold,
    OpenSans_700Bold,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  useEffect(() => {
    let mounted = true;
    initializeAds().then((ready) => {
      if (mounted) setAdsReady(ready);
    }).catch(() => {
      if (mounted) setAdsReady(false);
    });

    return () => {
      mounted = false;
    };
  }, []);

  if (!loaded) {
    return null;
  }

  return (
    <AdsReadyContext.Provider value={adsReady}>
      <AuthProvider>
        <AuthenticatedRoutes />
      </AuthProvider>
    </AdsReadyContext.Provider>
  );
}

function AuthenticatedRoutes() {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();

  useEffect(() => {
    if (isLoading || !user || pathname === '/setup') return;
    let active = true;
    api.getMe().then((profile) => {
      if (active && !profile.favouriteClubId) router.replace('/setup');
    }).catch(() => {
      // Keep football browsing available if the profile API is temporarily down.
    });
    return () => { active = false; };
  // The account is checked once per authenticated session, not on every tab change.
  // pathname is intentionally read for the setup route guard.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, user?.id]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="modal" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      <Stack.Screen name="auth/callback" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="setup" options={{ gestureEnabled: false, headerShown: false }} />
    </Stack>
  );
}
