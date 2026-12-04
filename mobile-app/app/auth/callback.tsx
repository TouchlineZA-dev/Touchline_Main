import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/src/lib/auth/supabaseClient';
import { Brand, Fonts } from '@/src/theme/design';

export default function AuthCallbackScreen() {
  const { code, error, error_description: errorDescription } = useLocalSearchParams<{
    code?: string | string[];
    error?: string | string[];
    error_description?: string | string[];
  }>();
  const [message, setMessage] = useState('Finishing sign-in…');
  const handledCode = useRef<string | null>(null);
  const authorizationCode = Array.isArray(code) ? code[0] : code;
  const callbackError = Array.isArray(errorDescription) ? errorDescription[0]
    : Array.isArray(error) ? error[0]
      : errorDescription || error;

  useEffect(() => {
    let active = true;

    if (callbackError) {
      setMessage(String(callbackError));
      return () => { active = false; };
    }

    if (!authorizationCode || !supabase) {
      setMessage(!supabase ? 'Sign-in is not configured for this build.' : 'The sign-in link is missing its authorization code. Please try again.');
      return () => { active = false; };
    }

    if (handledCode.current === authorizationCode) return () => { active = false; };
    handledCode.current = authorizationCode;

    supabase.auth.exchangeCodeForSession(authorizationCode).then(({ error: exchangeError }) => {
      if (!active) return;
      if (exchangeError) {
        setMessage(exchangeError.message);
        return;
      }
      router.replace('/');
    }).catch((exchangeError: unknown) => {
      if (active) setMessage(exchangeError instanceof Error ? exchangeError.message : 'Sign-in could not be completed. Please try again.');
    });

    return () => { active = false; };
  }, [authorizationCode, callbackError]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={Brand.greenText} />
      <Text style={styles.message}>{message}</Text>
      {message !== 'Finishing sign-in…' ? (
        <Text style={styles.back} onPress={() => router.replace('/modal')}>Return to sign in</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F8F7', alignItems: 'center', justifyContent: 'center', padding: 28 },
  message: { marginTop: 16, maxWidth: 320, textAlign: 'center', fontFamily: Fonts.bodyMedium, color: Brand.ink, fontSize: 15 },
  back: { marginTop: 18, fontFamily: Fonts.bodySemi, color: Brand.greenText, fontSize: 14 },
});
