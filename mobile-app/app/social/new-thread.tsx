import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, Button, InlineRefusal, social } from '@/src/components/social/ui';
import { SocialApiError, socialApi } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
import { Brand } from '@/src/theme/design';

export default function NewThreadRoute() {
  return (
    <SocialScreen>
      <NewThreadScreen />
    </SocialScreen>
  );
}

function NewThreadScreen() {
  const { run, ensureCanWrite } = useSocialFeedback();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [inline, setInline] = useState<SocialApiError | null>(null);
  const [sending, setSending] = useState(false);

  const submit = async () => {
    if (!(await ensureCanWrite())) return;
    setSending(true);
    setInline(null);
    const created = await run(() => socialApi.createThread(title.trim(), body.trim()), { onInline: setInline });
    setSending(false);
    if (created) router.replace({ pathname: '/social/thread', params: { id: String(created.thread.id) } });
  };

  return (
    <ScrollView contentContainerStyle={social.scroll} keyboardShouldPersistTaps="handled">
      <BackLink label="Threads" />
      <Text style={social.pageTitle}>New thread</Text>
      <View style={social.card}>
        <TextInput value={title} onChangeText={setTitle} maxLength={120} placeholder="Title" placeholderTextColor={Brand.muted} style={social.input} />
        <TextInput value={body} onChangeText={setBody} multiline maxLength={4000} placeholder="What's on your mind?" placeholderTextColor={Brand.muted} style={[social.input, social.multiline, { marginTop: 10, minHeight: 120 }]} />
        <InlineRefusal error={inline} />
        <Button label={sending ? 'Posting…' : 'Post thread'} onPress={submit} disabled={!title.trim() || !body.trim() || sending} style={{ marginTop: 12 }} />
      </View>
    </ScrollView>
  );
}
