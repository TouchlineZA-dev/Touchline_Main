import mobileAds, { AdsConsent } from 'react-native-google-mobile-ads';

export async function initializeAds(): Promise<boolean> {
  let consent;
  try {
    consent = await AdsConsent.gatherConsent();
  } catch {
    // UMP can fail transiently; reuse the last stored consent decision if possible.
    try {
      consent = await AdsConsent.getConsentInfo();
    } catch {
      return false;
    }
  }

  if (!consent.canRequestAds) return false;

  await mobileAds().initialize();
  return true;
}
