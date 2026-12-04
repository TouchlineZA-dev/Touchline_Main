import React, { useState } from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';

import { useApi } from '@/src/lib/api/useApi';
import { Call, LeaderboardRow, SocialApiError, socialApi } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
import { accuracyText, relativeTime } from '@/src/lib/social/format';
import { Brand, Fonts } from '@/src/theme/design';
import { BlockedCollapse, Button, CharCount, ConfirmSheet, Empty, ErrorNote, InlineRefusal, Loading, Pill, PillRow, Skeleton, social, TierBadge, VerifiedTick } from './ui';

const STATUS: Record<string, { bg: string; fg: string }> = {
  open: { bg: '#E8F5EC', fg: Brand.greenText },
  won: { bg: Brand.green, fg: '#FFFFFF' },
  lost: { bg: '#FDECEC', fg: '#A52D2D' },
  void: { bg: '#EEF0EF', fg: Brand.muted },
};

export function CallCard({ call, onChanged, locked }: { call: Call; onChanged?: (call: Call) => void; locked: boolean }) {
  const { run, ensureCanWrite } = useSocialFeedback();
  const total = call.agreeCount + call.disagreeCount;
  const agreeShare = total > 0 ? call.agreeCount / total : 0.5;
  const closed = locked || call.status !== 'open' || call.myVote !== null;
  const status = STATUS[call.status] ?? STATUS.void;

  // Optimistic: count the vote at once and roll back if it's refused. One vote per Call, before kickoff.
  const vote = async (side: 'agree' | 'disagree') => {
    if (!(await ensureCanWrite())) return;
    onChanged?.({ ...call, myVote: side, agreeCount: call.agreeCount + (side === 'agree' ? 1 : 0), disagreeCount: call.disagreeCount + (side === 'disagree' ? 1 : 0) });
    const updated = await run(() => socialApi.voteCall(call.id, side));
    onChanged?.(updated ?? call);
  };

  if (call.isHidden) {
    return <Empty text="Hidden by a moderator" />;
  }

  const card = (
    <View style={social.card}>
      <View style={[social.row, { justifyContent: 'space-between' }]}>
        <View style={social.row}>
          <Text style={social.metaStrong}>{call.author?.username ?? 'Fan'}</Text>
          <VerifiedTick verified={call.verified} record={{ type: 'call', id: call.id }} />
        </View>
        <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: status.bg }}>
          <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 10, textTransform: 'uppercase', color: status.fg }}>{call.status}</Text>
        </View>
      </View>
      <Text style={[social.title, { marginTop: 6 }]}>{call.description}</Text>
      {call.reasoning ? <Text style={[social.body, { color: Brand.inkSoft, marginTop: 2 }]}>{call.reasoning}</Text> : null}
      <Text style={[social.meta, { marginTop: 4 }]}>
        {call.confidence}% confident · {relativeTime(call.createdAt)}
        {call.points !== null ? ` · ${call.points} pts` : ''}
      </Text>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: '#FDECEC', marginTop: 10, overflow: 'hidden' }}>
        <View style={{ height: 6, width: `${Math.round(agreeShare * 100)}%`, backgroundColor: Brand.green }} />
      </View>
      <View style={[social.row, { gap: 8, marginTop: 10 }]}>
        <Button label={`Agree · ${call.agreeCount}`} ghost={call.myVote !== 'agree'} disabled={closed} onPress={() => vote('agree')} style={{ flex: 1 }} />
        <Button label={`Disagree · ${call.disagreeCount}`} ghost={call.myVote !== 'disagree'} disabled={closed} onPress={() => vote('disagree')} style={{ flex: 1 }} />
      </View>
      {call.outcomeDetail ? <Text style={[social.meta, { marginTop: 6 }]}>{call.outcomeDetail}</Text> : null}
      {locked && call.status === 'open' ? <Text style={[social.meta, { marginTop: 6 }]}>Locked at kickoff · resolved after full time</Text> : null}
    </View>
  );
  return call.blockedAuthor ? <BlockedCollapse>{card}</BlockedCollapse> : card;
}

export function MakeCall({ fixtureId, homeTeam, awayTeam, onMade, onCancel }: { fixtureId: number; homeTeam: string; awayTeam: string; onMade: (call: Call) => void; onCancel: () => void }) {
  const { run, ensureCanWrite } = useSocialFeedback();
  const { data: templates, error } = useApi(() => socialApi.templates(), []);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [params, setParams] = useState<Record<string, string>>({});
  const [confidence, setConfidence] = useState(70);
  const [reasoning, setReasoning] = useState('');
  const [inline, setInline] = useState<SocialApiError | null>(null);
  const [sending, setSending] = useState(false);

  const template = templates?.find((t) => t.id === (templateId ?? templates[0]?.id)) ?? null;
  const complete = template?.parameters.every((p) => params[p.name]) ?? false;
  const valueLabel = (value: string) => (value === 'home' ? homeTeam : value === 'away' ? awayTeam : value.replace(/_/g, ' '));

  const [confirming, setConfirming] = useState(false);

  const submit = async () => {
    setConfirming(false);
    if (!template || !(await ensureCanWrite())) return;
    setSending(true);
    setInline(null);
    const call = await run(() => socialApi.createCall({ fixtureId, template: template.id, params, confidence, reasoning: reasoning.trim() || undefined }), { onInline: setInline });
    setSending(false);
    if (call) onMade(call);
  };

  if (error) return <ErrorNote message={`Could not load Call types: ${error.message}`} />;
  if (!templates) return <Loading label="Loading Call types…" />;

  return (
    <View style={social.card}>
      <PillRow>
        {templates.map((t) => (
          <Pill key={t.id} label={t.title} active={t.id === template?.id} onPress={() => { setTemplateId(t.id); setParams({}); }} />
        ))}
      </PillRow>
      {template ? <Text style={[social.meta, { marginBottom: 8 }]}>{template.description}</Text> : null}
      {template?.parameters.map((p) => (
        <View key={p.name}>
          <Text style={[social.metaStrong, { marginBottom: 6, textTransform: 'uppercase', fontSize: 11 }]}>{p.label}</Text>
          <PillRow>
            {p.allowed.map((value) => (
              <Pill key={value} label={valueLabel(value)} active={params[p.name] === value} onPress={() => setParams((cur) => ({ ...cur, [p.name]: value }))} />
            ))}
          </PillRow>
        </View>
      ))}
      <View style={[social.row, { justifyContent: 'space-between', marginBottom: 6 }]}>
        <Text style={[social.metaStrong, { textTransform: 'uppercase', fontSize: 11 }]}>Confidence</Text>
        <Text style={social.metaStrong}>{confidence}%</Text>
      </View>
      {/* 50–100 in steps of 10: buttons rather than a slider, so no new native dependency. */}
      <View style={[social.row, { gap: 6, marginBottom: 10 }]}>
        {[50, 60, 70, 80, 90, 100].map((v) => (
          <TouchableOpacity
            key={v}
            onPress={() => setConfidence(v)}
            style={{ flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: confidence >= v ? Brand.green : '#EEF0EF' }}
            accessibilityLabel={`${v}% confident`}
          >
            <Text style={{ fontFamily: Fonts.bodySemi, fontSize: 11, color: confidence >= v ? '#FFFFFF' : Brand.inkSoft }}>{v}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TextInput value={reasoning} onChangeText={setReasoning} maxLength={1000} multiline placeholder="Why? (optional)" placeholderTextColor={Brand.muted} style={[social.input, { minHeight: 60 }]} accessibilityLabel="Your reasoning" />
      <CharCount value={reasoning} max={1000} />
      <InlineRefusal error={inline} />
      <View style={[social.row, { gap: 10, marginTop: 12 }]}>
        <Button label="Cancel" ghost onPress={onCancel} style={{ flex: 1 }} />
        <Button label={sending ? 'Making…' : 'Make Call'} onPress={() => setConfirming(true)} disabled={!complete || sending} style={{ flex: 1 }} />
      </View>
      <ConfirmSheet
        visible={confirming}
        title="Lock in this Call?"
        body="Calls can’t be edited, withdrawn or removed once they’re made. It’s signed and scored after full time."
        confirmLabel="Make Call"
        onConfirm={() => void submit()}
        onCancel={() => setConfirming(false)}
      />
    </View>
  );
}

const STATUSES = ['all', 'open', 'won', 'lost', 'void'] as const;

/** A fan's Calls: My Calls, and a fan's profile from the leaderboard. */
export function UserCalls({ userId, emptyText }: { userId: number; emptyText: string }) {
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('all');
  const { data, error, loading, reload } = useApi(() => socialApi.userCalls(userId, status === 'all' ? undefined : status), [userId, status]);
  const [patches, setPatches] = useState<Record<number, Call>>({});
  const calls = (data?.items ?? []).map((c) => patches[c.id] ?? c);
  const points = calls.reduce((sum, c) => sum + (c.points ?? 0), 0);

  return (
    <View>
      <PillRow>
        {STATUSES.map((s) => (
          <Pill key={s} label={s === 'all' ? 'All' : s[0].toUpperCase() + s.slice(1)} active={status === s} onPress={() => setStatus(s)} />
        ))}
      </PillRow>
      {error ? (
        <ErrorNote message={`Could not load Calls: ${error.message}`} onRetry={reload} />
      ) : loading && !data ? (
        <Loading label="Loading Calls…" />
      ) : calls.length === 0 ? (
        <Empty text={emptyText} />
      ) : (
        <>
          <Text style={[social.meta, { marginBottom: 8 }]}>
            {calls.length} {calls.length === 1 ? 'Call' : 'Calls'} · {points.toFixed(1)} points
          </Text>
          {calls.map((call) => (
            <CallCard key={call.id} call={call} locked={call.status !== 'open'} onChanged={(c) => setPatches((cur) => ({ ...cur, [c.id]: c }))} />
          ))}
        </>
      )}
    </View>
  );
}

export function Leaderboard({ clubs = [] }: { clubs?: { id: number; name: string }[] }) {
  const [period, setPeriod] = useState<'season' | 'week'>('season');
  const [clubId, setClubId] = useState<number | undefined>(undefined);
  const [clubFilter, setClubFilter] = useState(true);
  const { data, error, loading, reload } = useApi(
    () =>
      socialApi.leaderboard(period, clubId).catch((e) => {
        // The club filter needs a newer database: hide it and show everyone.
        if (e instanceof SocialApiError && e.code === 'schema_not_ready' && clubId !== undefined) {
          setClubFilter(false);
          setClubId(undefined);
          return socialApi.leaderboard(period);
        }
        throw e;
      }),
    [period, clubId],
  );

  return (
    <View>
      <PillRow>
        <Pill label="Season" active={period === 'season'} onPress={() => setPeriod('season')} />
        <Pill label="This week" active={period === 'week'} onPress={() => setPeriod('week')} />
      </PillRow>
      {clubFilter && clubs.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }} contentContainerStyle={{ gap: 8 }}>
          <Pill label="All fans" active={clubId === undefined} onPress={() => setClubId(undefined)} />
          {clubs.map((c) => (
            <Pill key={c.id} label={`${c.name} fans`} active={clubId === c.id} onPress={() => setClubId(c.id)} />
          ))}
        </ScrollView>
      ) : null}
      {error ? (
        <ErrorNote message={`Could not load the leaderboard: ${error.message}`} onRetry={reload} />
      ) : loading && !data ? (
        <Skeleton rows={5} />
      ) : !data || data.items.length === 0 ? (
        <Empty text="No resolved Calls yet. Make a Call to get on the board." />
      ) : (
        <View style={[social.card, { padding: 0 }]}>
          {data.items.map((row: LeaderboardRow, index) => (
            <TouchableOpacity
              key={row.userId}
              onPress={() => router.push({ pathname: '/social/user', params: { userId: String(row.userId) } })}
              style={[social.row, { gap: 12, paddingHorizontal: 12, paddingVertical: 12 }, index > 0 && { borderTopWidth: 1, borderTopColor: '#EEF0EF' }]}
            >
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#E8F5EC', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 12, color: Brand.greenText }}>{row.rank}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={social.row}>
                  <Text style={social.metaStrong} numberOfLines={1}>
                    {row.username}
                  </Text>
                  <TierBadge tier={row.tier} />
                </View>
                <Text style={social.meta}>
                  {row.won}W {row.lost}L · {accuracyText(row.accuracy)} accuracy
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: Fonts.headingBold, fontSize: 18, color: Brand.ink }}>{Number(row.score).toFixed(1)}</Text>
                <Text style={[social.meta, { fontSize: 10, textTransform: 'uppercase' }]}>Score</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}
