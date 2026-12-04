import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { SocialScreen } from '@/src/components/social/SocialScreen';
import { BackLink, Button, ConfirmSheet, Empty, ErrorNote, Pill, PillRow, Skeleton, social, TimeAgo } from '@/src/components/social/ui';
import { useApi } from '@/src/lib/api/useApi';
import { ModReport, ReportTarget, socialApi } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
import { Brand } from '@/src/theme/design';

type Tab = 'open' | 'actioned' | 'dismissed' | 'log';

/** The moderator area (only linked when /me says isModerator; the API checks too). */
export default function ModRoute() {
  return (
    <SocialScreen>
      <ModScreen />
    </SocialScreen>
  );
}

function ModScreen() {
  const { run } = useSocialFeedback();
  const [tab, setTab] = useState<Tab>('open');
  const [reveal, setReveal] = useState(false);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [resolving, setResolving] = useState<{ report: ModReport; action: 'hide' | 'dismiss' } | null>(null);
  const [manual, setManual] = useState<{ type: ReportTarget; id: string; hide: boolean } | null>(null);
  const [reason, setReason] = useState('');
  const [done, setDone] = useState<number[]>([]);
  const reports = useApi(() => (tab === 'log' ? Promise.resolve(null) : socialApi.modReports(tab, reveal)), [tab, reveal]);
  const log = useApi(() => (tab === 'log' ? socialApi.modActions() : Promise.resolve(null)), [tab]);

  const resolve = async () => {
    if (!resolving || !reason.trim()) return;
    const updated = await run(() => socialApi.resolveReport(resolving.report.id, resolving.action, reason.trim()));
    if (updated) setDone((d) => [...d, resolving.report.id]);
    setResolving(null);
    setReason('');
  };

  const hideManually = async () => {
    if (!manual?.id || !reason.trim()) return;
    await run(() => socialApi.modHide(manual.type, Number(manual.id), manual.hide, reason.trim()));
    setManual(null);
    setReason('');
  };

  const reasonBox = (
    <TextInput value={reason} onChangeText={setReason} maxLength={200} placeholder="Reason (required)" placeholderTextColor={Brand.muted} style={[social.input, { marginTop: 10 }]} accessibilityLabel="Reason" />
  );

  return (
    <ScrollView contentContainerStyle={social.scroll} keyboardShouldPersistTaps="handled">
      <BackLink label="Fan Zone" />
      <Text style={social.pageTitle}>Moderation</Text>
      <PillRow>
        {(['open', 'actioned', 'dismissed', 'log'] as Tab[]).map((t) => (
          <Pill key={t} label={t === 'log' ? 'Moderation log' : t[0].toUpperCase() + t.slice(1)} active={tab === t} onPress={() => setTab(t)} />
        ))}
      </PillRow>
      <Button label="Hide or unhide…" ghost onPress={() => setManual({ type: 'post', id: '', hide: true })} style={{ marginBottom: 10 }} />

      {tab === 'log' ? (
        log.error ? (
          <ErrorNote message={log.error.message} onRetry={log.reload} />
        ) : !log.data ? (
          <Skeleton rows={3} />
        ) : log.data.items.length === 0 ? (
          <Empty text="No moderation actions yet." />
        ) : (
          log.data.items.map((a) => (
            <View key={a.id} style={social.card}>
              <Text style={social.body}>
                <Text style={social.metaStrong}>{a.moderator?.username ?? 'System'}</Text> · {a.action.replace(/_/g, ' ')} {a.targetType} #{a.targetId}
              </Text>
              <Text style={social.meta}>{a.reason}</Text>
              <TimeAgo iso={a.createdAt} />
            </View>
          ))
        )
      ) : (
        <>
          <View style={[social.card, social.row, { justifyContent: 'space-between' }]}>
            <Text style={[social.meta, { flexShrink: 1 }]}>{reveal ? 'Reporters are shown (this was logged).' : 'Reporters are hidden.'}</Text>
            {!reveal ? <Button label="Reveal" ghost onPress={() => setConfirmReveal(true)} /> : null}
          </View>
          {reports.error ? (
            <ErrorNote message={reports.error.message} onRetry={reports.reload} />
          ) : !reports.data ? (
            <Skeleton rows={3} />
          ) : reports.data.items.filter((r) => !done.includes(r.id)).length === 0 ? (
            <Empty text="Nothing here. Good news." />
          ) : (
            reports.data.items
              .filter((r) => !done.includes(r.id))
              .map((r) => (
                <View key={r.id} style={social.card}>
                  <View style={[social.row, { justifyContent: 'space-between' }]}>
                    <Text style={social.metaStrong}>
                      {r.targetType.toUpperCase()} #{r.targetId}
                    </Text>
                    <TimeAgo iso={r.createdAt} />
                  </View>
                  <Text style={[social.title, { marginTop: 4 }]}>{r.reason.replace(/_/g, ' ')}</Text>
                  {r.note ? <Text style={social.body}>“{r.note}”</Text> : null}
                  <Text style={[social.meta, { marginTop: 4 }]}>
                    {r.reportsOnTarget} {r.reportsOnTarget === 1 ? 'report' : 'reports'} · {r.targetHidden ? 'already hidden' : 'visible'}
                    {r.reporter ? ` · reported by ${r.reporter.username}` : ''}
                  </Text>
                  {r.status === 'open' ? (
                    <View style={[social.row, { gap: 8, marginTop: 8 }]}>
                      <Button label="Hide" onPress={() => setResolving({ report: r, action: 'hide' })} style={{ flex: 1, backgroundColor: '#B42318' }} />
                      <Button label="Dismiss" ghost onPress={() => setResolving({ report: r, action: 'dismiss' })} style={{ flex: 1 }} />
                    </View>
                  ) : null}
                </View>
              ))
          )}
        </>
      )}

      <ConfirmSheet
        visible={confirmReveal}
        title="Reveal who reported?"
        body="Reporters’ names are private. Revealing them is recorded in the signed moderation log with your name. Only do this when you need to."
        confirmLabel="Reveal and log it"
        destructive
        onConfirm={() => {
          setConfirmReveal(false);
          setReveal(true);
        }}
        onCancel={() => setConfirmReveal(false)}
      />
      <ConfirmSheet
        visible={resolving !== null}
        title={resolving?.action === 'hide' ? 'Hide this and resolve the report?' : 'Dismiss this report?'}
        body="Every action is signed and listed in the moderation log. Give a short reason."
        confirmLabel={resolving?.action === 'hide' ? 'Hide' : 'Dismiss'}
        destructive={resolving?.action === 'hide'}
        onConfirm={() => void resolve()}
        onCancel={() => setResolving(null)}
      >
        {reasonBox}
      </ConfirmSheet>
      <ConfirmSheet visible={manual !== null} title="Hide or unhide" body="Pick what it is, its id, and give a reason." confirmLabel="Save" onConfirm={() => void hideManually()} onCancel={() => setManual(null)}>
        <PillRow style={{ marginTop: 10 }}>
          {(['post', 'thread', 'room_message', 'room'] as ReportTarget[]).map((t) => (
            <Pill key={t} label={t.replace('_', ' ')} active={manual?.type === t} onPress={() => setManual((m) => (m ? { ...m, type: t } : m))} />
          ))}
        </PillRow>
        <TextInput
          value={manual?.id ?? ''}
          onChangeText={(v) => setManual((m) => (m ? { ...m, id: v.replace(/\D/g, '') } : m))}
          placeholder="Id"
          keyboardType="number-pad"
          placeholderTextColor={Brand.muted}
          style={social.input}
          accessibilityLabel="Id"
        />
        <PillRow style={{ marginTop: 10 }}>
          <Pill label="Hide" active={manual?.hide === true} onPress={() => setManual((m) => (m ? { ...m, hide: true } : m))} />
          <Pill label="Unhide" active={manual?.hide === false} onPress={() => setManual((m) => (m ? { ...m, hide: false } : m))} />
        </PillRow>
        {reasonBox}
      </ConfirmSheet>
    </ScrollView>
  );
}
