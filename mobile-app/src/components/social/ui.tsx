import React, { useState } from 'react';
import { ActivityIndicator, Linking, Modal, StyleSheet, Text, TouchableOpacity, View, ViewStyle, StyleProp } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { Brand, Fonts, Shadow } from '@/src/theme/design';
import { SocialApiError, verifyUrl } from '@/src/lib/social/api';
import { localTime, relativeTime } from '@/src/lib/social/format';

/** Fan Zone uses the app's existing look: white cards, Brand greens, Lexend headings, Open Sans body. */
export const social = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 32 },
  pageTitle: { fontFamily: Fonts.headingBold, fontSize: 32, color: Brand.ink, marginBottom: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, marginBottom: 10, ...Shadow },
  title: { fontFamily: Fonts.heading, fontSize: 16, color: Brand.ink },
  body: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 20, color: Brand.ink },
  meta: { fontFamily: Fonts.body, fontSize: 12, color: Brand.muted },
  metaStrong: { fontFamily: Fonts.bodySemi, fontSize: 12, color: Brand.ink },
  row: { flexDirection: 'row', alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderColor: '#D6E6DC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: Fonts.body,
    fontSize: 14,
    color: Brand.ink,
    backgroundColor: '#FFFFFF',
  },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  button: { backgroundColor: Brand.green, borderRadius: 24, paddingVertical: 11, paddingHorizontal: 18, alignItems: 'center' },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { fontFamily: Fonts.bodySemi, fontSize: 14, color: '#FFFFFF' },
  ghostButton: { borderRadius: 24, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center', borderWidth: 1, borderColor: '#B7DDC6', backgroundColor: '#F2F8F4' },
  ghostText: { fontFamily: Fonts.bodySemi, fontSize: 14, color: Brand.greenText },
  kind: { alignSelf: 'flex-start', backgroundColor: '#E8F5EC', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  kindText: { fontFamily: Fonts.bodyBold, fontSize: 10, letterSpacing: 0.6, color: Brand.greenText, textTransform: 'uppercase' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  actionText: { fontFamily: Fonts.bodyMedium, fontSize: 12, color: Brand.inkSoft },
});

export function Pill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.pill, active && styles.pillActive]} accessibilityState={{ selected: active }}>
      <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function PillRow({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.pillRow, style]}>{children}</View>;
}

export function Button({ label, onPress, disabled, ghost, style }: { label: string; onPress: () => void; disabled?: boolean; ghost?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[ghost ? social.ghostButton : social.button, disabled && social.buttonDisabled, style]}
      accessibilityRole="button"
    >
      <Text style={ghost ? social.ghostText : social.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
}

/** A small tick when the background verifier has checked the signed record. */
export function VerifiedTick({ verified, record }: { verified: boolean | null | undefined; record?: { type: string; id: number } }) {
  if (!verified) return null;
  return (
    <View style={[styles.verified]}>
      <Ionicons name="checkmark-circle" size={14} color={Brand.green} accessibilityLabel="Verified" />
      {record ? (
        <TouchableOpacity onPress={() => Linking.openURL(verifyUrl(record.type, record.id))} accessibilityRole="link" hitSlop={10}>
          <Text style={styles.verifyText}>Verify</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const TIERS: Record<string, { bg: string; fg: string }> = {
  rookie: { bg: '#EEF0EF', fg: Brand.muted },
  starter: { bg: '#E8F5EC', fg: Brand.greenText },
  captain: { bg: '#FDF1D8', fg: '#8A5A00' },
  oracle: { bg: Brand.green, fg: '#FFFFFF' },
};

export function TierBadge({ tier }: { tier: string }) {
  const t = TIERS[tier] ?? TIERS.rookie;
  return (
    <View style={[styles.tier, { backgroundColor: t.bg }]}>
      <Text style={[styles.tierText, { color: t.fg }]}>{tier}</Text>
    </View>
  );
}

/** keep_it_clean, keep_it_clean_cooldown and link_not_allowed: under the text box, exactly as the API sent them. */
export function InlineRefusal({ error }: { error: SocialApiError | null }) {
  if (!error) return null;
  return (
    <View style={styles.inline}>
      <Ionicons name="alert-circle-outline" size={16} color="#8A5A00" style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        {error.title && error.title !== 'Conflict' && error.title !== 'Bad request' ? <Text style={styles.inlineTitle}>{error.title}</Text> : null}
        {error.fanMessage || error.detail ? <Text style={styles.inlineText}>{error.fanMessage || error.detail}</Text> : null}
        {error.mutedUntil ? <Text style={styles.inlineText}>You can post again at {localTime(error.mutedUntil)}.</Text> : null}
      </View>
    </View>
  );
}

export function BackLink({ label }: { label: string }) {
  return (
    <TouchableOpacity onPress={() => (router.canGoBack() ? router.back() : router.replace('/fanzone'))} style={styles.back} accessibilityRole="button">
      <Ionicons name="chevron-back" size={18} color={Brand.greenText} />
      <Text style={styles.backText}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color="#1E8E4F" />
      <Text style={[social.meta, { marginTop: 8 }]}>{label}</Text>
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <View style={[social.card, styles.center]}>
      <Text style={[social.meta, { textAlign: 'center' }]}>{text}</Text>
    </View>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={[social.card, styles.error]}>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? (
        <TouchableOpacity onPress={onRetry}>
          <Text style={[styles.errorText, { fontFamily: Fonts.bodySemi, marginTop: 6 }]}>Try again</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** A relative time; long-press shows the full date and time. */
export function TimeAgo({ iso, style }: { iso: string | null | undefined; style?: StyleProp<import('react-native').TextStyle> }) {
  const [full, setFull] = useState(false);
  if (!iso) return null;
  const date = new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <Text style={[social.meta, style]} onLongPress={() => setFull((f) => !f)} accessibilityLabel={date} suppressHighlighting>
      {full ? date : relativeTime(iso)}
    </Text>
  );
}

/** Characters used / allowed, under a text box. */
export function CharCount({ value, max, min }: { value: string; max: number; min?: number }) {
  const n = value.trim().length;
  const short = min !== undefined && n > 0 && n < min;
  return (
    <Text style={[social.meta, { fontSize: 11, textAlign: 'right', marginTop: 4 }, (n > max * 0.9 || short) && { color: '#8A5A00' }]} accessibilityLiveRegion="polite">
      {short ? `${min - n} more needed · ` : ''}
      {n}/{max}
    </Text>
  );
}

/** Grey placeholder blocks while something loads. */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Loading" accessible>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={styles.skeleton} />
      ))}
    </View>
  );
}

/** "Are you sure?" with an explanation, for removing, closing, leaving, blocking and Calls. */
export function ConfirmSheet({
  visible,
  title,
  body,
  confirmLabel,
  destructive,
  onConfirm,
  onCancel,
  children,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} accessibilityViewIsModal>
          <Text style={styles.sheetTitle}>{title}</Text>
          <Text style={social.body}>{body}</Text>
          {children}
          <View style={[social.row, { gap: 8, marginTop: 14 }]}>
            <Button label="Cancel" ghost onPress={onCancel} style={{ flex: 1 }} />
            <Button label={confirmLabel} onPress={onConfirm} style={[{ flex: 1 }, destructive && { backgroundColor: '#B42318' }]} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Content from a fan you've blocked: collapsed, with a Show option. */
export function BlockedCollapse({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  if (shown) return <>{children}</>;
  return (
    <View style={styles.blocked}>
      <Text style={social.meta}>Hidden: you blocked this fan</Text>
      <TouchableOpacity onPress={() => setShown(true)} style={styles.tap} accessibilityRole="button">
        <Text style={[social.metaStrong, { color: Brand.greenText }]}>Show</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 4 },
  verifyText: { fontFamily: Fonts.bodySemi, fontSize: 11, color: Brand.greenText, textDecorationLine: 'underline' },
  skeleton: { height: 64, borderRadius: 12, backgroundColor: '#EEF2EF', marginBottom: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'center', padding: 22 },
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, ...Shadow },
  sheetTitle: { fontFamily: Fonts.headingBold, fontSize: 20, color: Brand.ink, marginBottom: 8 },
  blocked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderStyle: 'dashed', borderColor: '#D6E6DC', borderRadius: 12, paddingHorizontal: 12, marginBottom: 10 },
  tap: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  pill: { borderRadius: 999, borderWidth: 1, borderColor: '#D6E6DC', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 6, minHeight: 36, justifyContent: 'center' },
  pillActive: { backgroundColor: Brand.green, borderColor: Brand.green },
  pillText: { fontFamily: Fonts.bodySemi, fontSize: 12, color: Brand.inkSoft },
  pillTextActive: { color: '#FFFFFF' },
  tier: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, marginLeft: 6 },
  tierText: { fontFamily: Fonts.bodyBold, fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase' },
  inline: { flexDirection: 'row', gap: 8, marginTop: 8, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#F2D49B', backgroundColor: '#FFF8E8' },
  inlineTitle: { fontFamily: Fonts.bodySemi, fontSize: 12, color: '#6B4700' },
  inlineText: { fontFamily: Fonts.body, fontSize: 12, color: '#6B4700' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 10, alignSelf: 'flex-start' },
  backText: { fontFamily: Fonts.bodySemi, fontSize: 14, color: Brand.greenText },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 28 },
  error: { borderWidth: 1, borderColor: '#F3C9C9', backgroundColor: '#FFF5F5' },
  errorText: { fontFamily: Fonts.body, fontSize: 13, color: '#A52D2D' },
});
