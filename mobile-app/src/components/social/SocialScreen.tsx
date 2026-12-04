import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Redirect, router } from 'expo-router';

import { TouchlineHeader } from '@/src/components/TouchlineHeader';
import { Brand, Fonts, Shadow } from '@/src/theme/design';
import { getSocialToken, INLINE_STATE_CODES, REPORT_REASONS, ReportTarget, SignInRequiredError, SOCIAL_ENABLED, SocialApiError, socialApi } from '@/src/lib/social/api';
import { FeedbackContext, useSocialFeedback } from '@/src/lib/social/feedback';
import { localTime } from '@/src/lib/social/format';
import { useAuth } from '@/src/lib/auth/AuthContext';
import { Button, InlineRefusal, social } from './ui';

/**
 * Every Fan Zone screen: the app header, the refusal modal, and nothing at all when Fan Zone is switched off
 * (EXPO_PUBLIC_SOCIAL_ENABLED unset or false sends a stray deep link home).
 */
export function SocialScreen({ children }: { children: React.ReactNode }) {
  if (!SOCIAL_ENABLED) return <Redirect href="/" />;
  return <SocialScreenBody>{children}</SocialScreenBody>;
}

// Local testing only: the test-fan switcher. Release bundles fold `__DEV__` to false and drop the require.
let DevFanSwitcher: React.ComponentType | null = null;
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a require inside `if (__DEV__)` is dropped from release bundles; an import would not be
if (__DEV__) DevFanSwitcher = (require('./DevFanSwitcher') as typeof import('./DevFanSwitcher')).default;

function SocialScreenBody({ children }: { children: React.ReactNode }) {
  // Remounted (so every list reloads) when the local test fan changes; never changes in a release build.
  const [fanVersion, setFanVersion] = useState(0);
  useEffect(() => {
    if (__DEV__) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- a require inside `if (__DEV__)` is dropped from release bundles; an import would not be
      return (require('@/src/lib/social/devFans') as typeof import('@/src/lib/social/devFans')).onDevFanChange(() => setFanVersion((v) => v + 1));
    }
    return undefined;
  }, []);
  return (
    <View style={social.screen}>
      <TouchlineHeader />
      <SocialFeedbackProvider>
        <KeyboardAvoidingView key={fanVersion} style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {children}
        </KeyboardAvoidingView>
      </SocialFeedbackProvider>
      {DevFanSwitcher ? <DevFanSwitcher /> : null}
    </View>
  );
}

function SocialFeedbackProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [modal, setModal] = useState<SocialApiError | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNote = useCallback((text: string) => {
    setNote(text);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), 3500);
  }, []);

  // Writes use the existing sign-in screen (the auth modal route).
  const askToSignIn = useCallback(() => {
    if (!user) router.push('/modal');
    else showNote('Your session has expired. Please sign in again.');
  }, [user, showNote]);

  const ensureCanWrite = useCallback(async () => {
    if (await getSocialToken()) return true;
    askToSignIn();
    return false;
  }, [askToSignIn]);

  const run = useCallback(
    async <T,>(action: () => Promise<T>, opts?: { onInline?: (error: SocialApiError) => void }): Promise<T | null> => {
      try {
        return await action();
      } catch (err) {
        if (err instanceof SignInRequiredError) askToSignIn();
        else if (err instanceof SocialApiError) {
          if (err.isModal) setModal(err);
          else if ((err.isInline || (err.code !== null && INLINE_STATE_CODES.has(err.code))) && opts?.onInline) opts.onInline(err);
          else if (err.isInline) setModal(err);
          else if (err.isRateLimited) showNote('You’re going a bit fast. Give it a moment and try again.');
          else if (err.needsSignIn) askToSignIn();
          else Alert.alert(err.title || 'Fan Zone', err.detail || err.message);
        } else Alert.alert('Fan Zone', (err as Error).message);
        return null;
      }
    },
    [askToSignIn, showNote],
  );

  return (
    <FeedbackContext.Provider value={{ run, ensureCanWrite }}>
      {children}
      {note ? (
        <View style={styles.note} pointerEvents="none">
          <Text style={styles.noteText}>{note}</Text>
        </View>
      ) : null}
      <Modal visible={modal !== null} transparent animationType="fade" onRequestClose={() => setModal(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet} accessibilityViewIsModal>
            <Text style={styles.sheetTitle}>{modal?.title}</Text>
            <Text style={styles.sheetBody}>{modal?.fanMessage}</Text>
            {modal?.mutedUntil ? (
              <View style={styles.until}>
                <Text style={styles.sheetBody}>
                  You can post again at <Text style={{ fontFamily: Fonts.bodySemi }}>{localTime(modal.mutedUntil)}</Text>.
                </Text>
              </View>
            ) : null}
            <Button label="OK" onPress={() => setModal(null)} style={{ marginTop: 14 }} />
          </View>
        </View>
      </Modal>
    </FeedbackContext.Provider>
  );
}

/** Report a thread, post, message or room. Stays available while the fan is muted. */
export function ReportSheet({ target, onClose }: { target: { type: ReportTarget; id: number } | null; onClose: () => void }) {
  const { run } = useSocialFeedback();
  const [reason, setReason] = useState('');
  const [text, setText] = useState('');
  const [inline, setInline] = useState<SocialApiError | null>(null);
  const [sending, setSending] = useState(false);

  const close = () => {
    setReason('');
    setText('');
    setInline(null);
    onClose();
  };

  const submit = async () => {
    if (!target || !reason) return;
    setSending(true);
    setInline(null);
    const receipt = await run(() => socialApi.report(target.type, target.id, reason, text.trim() || undefined), { onInline: setInline });
    setSending(false);
    if (receipt) {
      close();
      Alert.alert('Report sent', 'Thanks. A moderator will take a look.');
    }
  };

  return (
    <Modal visible={target !== null} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Report</Text>
          <Text style={[social.meta, { marginBottom: 10 }]}>Who reported is kept private. Moderators see the reason and your note.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REPORT_REASONS.map((r) => (
              <TouchableOpacity key={r.value} onPress={() => setReason(r.value)} style={[styles.reason, reason === r.value && styles.reasonActive]}>
                <Text style={[styles.reasonText, reason === r.value && { color: '#FFFFFF' }]}>{r.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput value={text} onChangeText={setText} maxLength={500} multiline placeholder="Add a note (optional)" placeholderTextColor={Brand.muted} style={[social.input, social.multiline, { marginTop: 12 }]} />
          <InlineRefusal error={inline} />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Button label="Cancel" ghost onPress={close} style={{ flex: 1 }} />
            <Button label={sending ? 'Sending…' : 'Send report'} onPress={submit} disabled={!reason || sending} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'center', padding: 22 },
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, ...Shadow },
  sheetTitle: { fontFamily: Fonts.headingBold, fontSize: 20, color: Brand.ink, marginBottom: 8 },
  sheetBody: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 21, color: Brand.inkSoft },
  until: { marginTop: 12, padding: 10, borderRadius: 10, backgroundColor: '#F2F8F4' },
  reason: { borderRadius: 999, borderWidth: 1, borderColor: '#D6E6DC', paddingHorizontal: 12, paddingVertical: 6 },
  reasonActive: { backgroundColor: Brand.green, borderColor: Brand.green },
  reasonText: { fontFamily: Fonts.bodySemi, fontSize: 12, color: Brand.inkSoft },
  note: { position: 'absolute', left: 18, right: 18, bottom: 18, borderRadius: 12, backgroundColor: Brand.greenDeep, padding: 12, ...Shadow },
  noteText: { fontFamily: Fonts.bodyMedium, fontSize: 13, color: '#FFFFFF', textAlign: 'center' },
});
