import { Platform } from 'react-native';

export function initializeAds(): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(false);
  return require('./initializeAds.native').initializeAds();
}
