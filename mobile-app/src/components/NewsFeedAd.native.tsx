import React, { useContext } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import {
  NativeAdView,
  NativeAsset,
  NativeAssetType,
  NativeMediaView,
  TestIds,
  useNativeAd,
} from 'react-native-google-mobile-ads';
import { AdsReadyContext } from '@/src/lib/ads/AdsContext';

const ANDROID_NEWS_NATIVE_AD_UNIT = 'ca-app-pub-1601807448216990/3563254643';
const IOS_NEWS_NATIVE_AD_UNIT = 'ca-app-pub-1601807448216990/2402216214';

export default function NewsFeedAd() {
  const adsReady = useContext(AdsReadyContext);
  const adUnitId = Platform.OS === 'android'
    ? (__DEV__ ? TestIds.NATIVE : ANDROID_NEWS_NATIVE_AD_UNIT)
    : Platform.OS === 'ios'
      ? (__DEV__ ? TestIds.NATIVE : IOS_NEWS_NATIVE_AD_UNIT)
      : null;
  const { status, nativeAd } = useNativeAd({ adUnitId, autoLoad: adsReady });

  if (status !== 'loaded' || !nativeAd) return null;

  return (
    <NativeAdView nativeAd={nativeAd} style={styles.card}>
      <View style={styles.adLabelRow}>
        <Text style={styles.adLabel}>ADVERTISEMENT</Text>
      </View>
      <NativeAsset assetType={NativeAssetType.HEADLINE}>
        <Text style={styles.headline} numberOfLines={2}>{nativeAd.headline}</Text>
      </NativeAsset>
      {nativeAd.advertiser ? (
        <NativeAsset assetType={NativeAssetType.ADVERTISER}>
          <Text style={styles.advertiser} numberOfLines={1}>{nativeAd.advertiser}</Text>
        </NativeAsset>
      ) : null}
      <NativeMediaView style={styles.media} />
      {nativeAd.body ? (
        <NativeAsset assetType={NativeAssetType.BODY}>
          <Text style={styles.body} numberOfLines={3}>{nativeAd.body}</Text>
        </NativeAsset>
      ) : null}
      {nativeAd.callToAction ? (
        <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
          <Text style={styles.callToAction}>{nativeAd.callToAction}</Text>
        </NativeAsset>
      ) : null}
    </NativeAdView>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 12,
    marginBottom: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DDE4E0',
    backgroundColor: '#F7F9F8',
  },
  adLabelRow: { minHeight: 22, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  adLabel: { color: '#58665E', fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  headline: { color: '#16211A', fontSize: 17, fontWeight: '700', marginTop: 8 },
  advertiser: { color: '#58665E', fontSize: 12, marginTop: 4 },
  media: { width: '100%', height: 170, marginTop: 10, borderRadius: 10, overflow: 'hidden' },
  body: { color: '#34443A', fontSize: 14, lineHeight: 20, marginTop: 10 },
  callToAction: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    color: '#FFFFFF',
    backgroundColor: '#087C3A',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
    fontWeight: '700',
    marginTop: 12,
  },
});
