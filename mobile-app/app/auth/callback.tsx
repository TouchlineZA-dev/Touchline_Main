import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import { Brand } from '@/src/theme/design';

export default function AuthCallbackScreen() {
  useEffect(() => {
    router.replace('/(tabs)');
  }, []);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Brand.screen }}>
      <ActivityIndicator size="large" color={Brand.green} />
    </View>
  );
}
