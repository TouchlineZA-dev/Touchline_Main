import React, { useCallback, useEffect, useState } from 'react';
import { Animated, Image, Modal, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useApi } from '@/src/lib/api/useApi';
import { AwardCandidate, Halftime, Insight, MatchStats, Motm, Outcome, SocialApiError, socialApi, Split, STATS_INFO_LINE, TeamStats } from '@/src/lib/social/api';
import { useSocialFeedback } from '@/src/lib/social/feedback';
import { appLink, statLine, timeLeft } from '@/src/lib/social/helpers';
import { Brand, Fonts, Shadow } from '@/src/theme/design';
import { Button, CharCount, ErrorNote, InlineRefusal, Skeleton, social, VerifiedTick } from './ui';

/** Home, draw and away each keep one colour everywhere (labels, percentages, bar). */
export const SEGMENT: Record<Outcome, string> = { home: Brand.green, draw: '#94A3B8', away: '#D97706' };
const OUTCOMES: Outcome[] = ['home', 'draw', 'away'];
const nameOf = (o: Outcome, home: string, away: string) => (o === 'home' ? home : o === 'away' ? away : 'Draw');

function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/** A thin three-segment bar; the segments slide when the split changes. */
export function SplitBar({ home, draw, away, label }: { home: number; draw: number; away: number; label: string }) {
  const [values] = useState(() => [new Animated.Value(home), new Animated.Value(draw), new Animated.Value(away)]);
  useEffect(() => {
    Animated.parallel([home, draw, away].map((v, i) => Animated.timing(values[i], { toValue: Math.max(v, 0.001), duration: 700, useNativeDriver: false }))).start();
  }, [home, draw, away, values]);
  return (
    <View style={styles.bar} accessibilityRole="image" accessibilityLabel={label}>
      {OUTCOMES.map((o, i) => (
        <Animated.View key={o} style={{ flex: values[i], backgroundColor: SEGMENT[o] }} />
      ))}
    </View>
  );
}

function AnimatedSplit({ before, after }: { before: Split; after: Split }) {
  const [shown, setShown] = useState(before);
  useEffect(() => {
    const t = setTimeout(() => setShown(after), 150);
    return () => clearTimeout(t);
  }, [after]);
  return <SplitBar home={shown.homePct ?? 0} draw={shown.drawPct ?? 0} away={shown.awayPct ?? 0} label="How fans picked after half-time" />;
}

export function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={social.card}>
      <View style={[social.row, { justifyContent: 'space-between', marginBottom: 10 }]}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

export function FormPills({ form }: { form: ('W' | 'D' | 'L')[] }) {
  if (form.length === 0) return <Text style={social.meta}>No recent results</Text>;
  return (
    <View style={[social.row, { gap: 4 }]}>
      {form.map((r, i) => (
        <View key={i} style={[styles.formPill, { backgroundColor: r === 'W' ? '#16A34A' : r === 'D' ? '#CBD5E1' : '#E11D48' }]} accessibilityLabel={r === 'W' ? 'Win' : r === 'D' ? 'Draw' : 'Loss'}>
          <Text style={[styles.formText, r === 'D' && { color: '#1F2937' }]}>{r}</Text>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// WIN PREDICTION
// ---------------------------------------------------------------------------------------------------------------

export function WinPrediction({
  insight,
  onChange,
  onOpenCalls,
  onOpenTrackRecord,
  showAccuracy,
}: {
  insight: Insight;
  onChange: (insight: Insight) => void;
  onOpenCalls: () => void;
  onOpenTrackRecord: () => void;
  showAccuracy: boolean;
}) {
  const { run, ensureCanWrite } = useSocialFeedback();
  const [inline, setInline] = useState<SocialApiError | null>(null);
  const [switching, setSwitching] = useState(false);
  const p = insight.picks;
  const ht = insight.halftime;

  const pick = async (o: Outcome) => {
    if (p.locked || !(await ensureCanWrite())) return;
    setInline(null);
    const before = insight;
    onChange({ ...insight, picks: { ...p, myPick: o } }); // optimistic
    const result = await run(() => socialApi.pick(insight.fixtureId, o), { onInline: setInline });
    onChange(result ? result.insight : before);
  };

  const pctSource: { homePct: number | null; drawPct: number | null; awayPct: number | null } | null =
    ht && ht.after.homePct !== null ? ht.after : p.homePct !== null ? p : null;

  return (
    <Section title="WIN PREDICTION">
      {ht?.open ? <HalftimeBanner insight={insight} halftime={ht} onSwitch={() => setSwitching(true)} /> : null}
      <View style={[social.row, { gap: 8 }]} accessibilityRole="radiogroup">
        {OUTCOMES.map((o) => {
          const selected = (ht?.mySwitch?.to ?? p.myPick) === o;
          const value = pctSource ? pctSource[`${o}Pct` as 'homePct'] : null;
          return (
            <TouchableOpacity
              key={o}
              disabled={p.locked}
              onPress={() => void pick(o)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: p.locked }}
              style={[styles.pick, selected && styles.pickSelected]}
            >
              <Text style={[styles.pickLabel, { color: SEGMENT[o] }]} numberOfLines={1}>
                {nameOf(o, insight.homeTeam, insight.awayTeam)}
              </Text>
              {value !== null && value !== undefined ? <Text style={[styles.pickPct, { color: SEGMENT[o] }]}>{value}%</Text> : null}
              {selected ? <Text style={styles.yourPick}>Your pick</Text> : null}
            </TouchableOpacity>
          );
        })}
      </View>
      <InlineRefusal error={inline} />
      <View style={{ marginTop: 10 }}>
        {ht && ht.before.homePct !== null && ht.after.homePct !== null ? (
          <AnimatedSplit before={ht.before} after={ht.after} />
        ) : pctSource ? (
          <SplitBar home={pctSource.homePct!} draw={pctSource.drawPct!} away={pctSource.awayPct!} label="How fans picked" />
        ) : null}
        <Text style={[social.meta, { marginTop: 6 }]}>
          {p.notEnoughPicks ? 'Not enough picks yet' : pctSource ? `from ${p.countedTotal} fan picks` : `${p.total} fans have picked · pick to see the split`}
          {!p.locked ? ' · change your pick until kickoff' : ''}
        </Text>
      </View>

      {ht && (ht.switched > 0 || !ht.open) ? (
        <View style={styles.htBox}>
          <Text style={social.metaStrong}>
            Half-time {ht.homeScore ?? '-'}–{ht.awayScore ?? '-'} · {ht.switched} fans switched{ht.switchedPct !== null ? ` (${ht.switchedPct}%)` : ''}
          </Text>
          {ht.flows.length > 0 ? (
            <View style={[social.row, { flexWrap: 'wrap', gap: 6, marginTop: 6 }]}>
              {ht.flows.map((f) => (
                <View key={`${f.from}-${f.to}`} style={styles.flow}>
                  <Text style={styles.flowText}>
                    <Text style={{ color: SEGMENT[f.from] }}>{nameOf(f.from, insight.homeTeam, insight.awayTeam)}</Text> →{' '}
                    <Text style={{ color: SEGMENT[f.to] }}>{nameOf(f.to, insight.homeTeam, insight.awayTeam)}</Text> {f.count}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {ht.topReasons.length > 0 ? (
            <View style={{ marginTop: 6 }}>
              <Text style={styles.smallCaps}>TOP SWITCH REASONS</Text>
              {ht.topReasons.map((r) => (
                <Text key={r.postId} style={[social.meta, { color: Brand.ink, marginTop: 2 }]}>
                  <Text style={{ fontFamily: Fonts.bodySemi }}>{r.author?.username ?? 'Fan'}</Text>: {r.body.replace(/^Switched [^:]+: /, '')}
                  <Text style={social.meta}> · {r.upvotes} up</Text>
                </Text>
              ))}
            </View>
          ) : null}
          {ht.switchersRightPct !== null || ht.stickersRightPct !== null ? (
            <Text style={[social.metaStrong, { marginTop: 6 }]}>
              Switchers right {ht.switchersRightPct ?? '–'}% · Stickers right {ht.stickersRightPct ?? '–'}%
            </Text>
          ) : null}
          {ht.snapshotId !== null ? <VerifiedTick verified record={{ type: 'halftime_snapshot', id: ht.snapshotId }} /> : null}
        </View>
      ) : null}

      {insight.callers.callCount > 0 && insight.callers.leans ? (
        <TouchableOpacity onPress={onOpenCalls} style={styles.linkRow} accessibilityRole="link">
          <Text style={styles.link}>
            Top predictors lean {nameOf(insight.callers.leans, insight.homeTeam, insight.awayTeam)} · {insight.callers.callCount} {insight.callers.callCount === 1 ? 'Call' : 'Calls'}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={Brand.greenText} />
        </TouchableOpacity>
      ) : null}

      {insight.result ? (
        <View style={styles.resultBox}>
          <Text style={social.metaStrong}>
            Full time {insight.result.homeScore ?? '-'}–{insight.result.awayScore ?? '-'}
          </Text>
          {insight.result.fansCalledItPct !== null ? <Text style={social.meta}>{insight.result.fansCalledItPct}% of fans called it</Text> : null}
          {insight.result.outcome === 'void' ? <Text style={social.meta}>This result doesn’t count for picks (extra time, awarded or not played).</Text> : null}
        </View>
      ) : null}

      <View style={[social.row, { justifyContent: 'space-between', marginTop: 10 }]}>
        <Text style={[social.meta, { fontSize: 11, flexShrink: 1 }]}>
          Fan opinion · {insight.buzz.fans} fans, {insight.buzz.posts} posts, {insight.buzz.calls} Calls
        </Text>
        {insight.snapshotId !== null ? <VerifiedTick verified record={{ type: 'pick_snapshot', id: insight.snapshotId }} /> : null}
      </View>
      {showAccuracy ? (
        <TouchableOpacity onPress={onOpenTrackRecord} style={styles.linkRow} accessibilityRole="link">
          <Text style={styles.link}>How accurate are fans?</Text>
          <Ionicons name="chevron-forward" size={14} color={Brand.greenText} />
        </TouchableOpacity>
      ) : null}
      {ht ? <SwitchSheet visible={switching} insight={insight} halftime={ht} onClose={() => setSwitching(false)} onDone={onChange} /> : null}
    </Section>
  );
}

function HalftimeBanner({ insight, halftime, onSwitch }: { insight: Insight; halftime: Halftime; onSwitch: () => void }) {
  const now = useNow(15_000);
  const reds = new Map<string, number[]>();
  halftime.keyEvents
    .filter((e) => e.kind === 'red_card' && e.teamName)
    .forEach((e) => reds.set(e.teamName!, [...(reds.get(e.teamName!) ?? []), e.minute ?? 0]));
  const parts = [`Half-time: ${halftime.homeScore ?? 0}–${halftime.awayScore ?? 0}`];
  reds.forEach((minutes, team) => parts.push(`${team} down to ${11 - minutes.length} (${minutes.map((m) => `${m}'`).join(', ')})`));
  return (
    <View style={styles.banner}>
      <Text style={styles.bannerText}>{parts.join(' · ')}</Text>
      <View style={[social.row, { justifyContent: 'space-between', marginTop: 6, gap: 8 }]}>
        <Text style={[social.meta, { color: '#6B4700' }]}>{timeLeft(halftime.closesAt, now)} to switch</Text>
        {halftime.canSwitch ? (
          <Button label="Change your pick" onPress={onSwitch} style={{ paddingVertical: 8 }} />
        ) : halftime.mySwitch ? (
          <Text style={[social.metaStrong, { color: '#6B4700' }]}>You switched to {nameOf(halftime.mySwitch.to, insight.homeTeam, insight.awayTeam)}</Text>
        ) : insight.picks.myPick === null ? (
          <Text style={[social.meta, { color: '#6B4700', flexShrink: 1 }]}>Only fans who picked before kickoff can switch</Text>
        ) : null}
      </View>
    </View>
  );
}

function SwitchSheet({ visible, insight, halftime, onClose, onDone }: { visible: boolean; insight: Insight; halftime: Halftime; onClose: () => void; onDone: (i: Insight) => void }) {
  const { run, ensureCanWrite } = useSocialFeedback();
  const current = insight.picks.myPick;
  const [choice, setChoice] = useState<Outcome | null>(null);
  const [reason, setReason] = useState('');
  const [inline, setInline] = useState<SocialApiError | null>(null);
  const [sending, setSending] = useState(false);
  const valid = choice !== null && choice !== current && reason.trim().length >= 10 && reason.trim().length <= 280;
  const now = useNow(15_000);

  const submit = async () => {
    if (!choice || !(await ensureCanWrite())) return;
    setSending(true);
    setInline(null);
    const result = await run(() => socialApi.switchPick(insight.fixtureId, choice, reason.trim()), { onInline: setInline });
    setSending(false);
    if (result) {
      onDone(result.insight);
      setReason('');
      setChoice(null);
      onClose();
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.sheetBackdrop}>
        <View style={styles.sheet} accessibilityViewIsModal>
          <Text style={styles.sheetTitle}>Change your pick</Text>
          <Text style={social.body}>
            You can switch once, at half-time. Your reason is posted in the match discussion. {timeLeft(halftime.closesAt, now)}.
          </Text>
          <View style={[social.row, { gap: 8, marginTop: 12 }]}>
            {OUTCOMES.map((o) => (
              <TouchableOpacity
                key={o}
                disabled={o === current}
                onPress={() => setChoice(o)}
                style={[styles.pick, choice === o && styles.pickSelected, o === current && { opacity: 0.5 }]}
                accessibilityState={{ selected: choice === o, disabled: o === current }}
              >
                <Text style={[styles.pickLabel, { color: SEGMENT[o] }]} numberOfLines={1}>
                  {nameOf(o, insight.homeTeam, insight.awayTeam)}
                </Text>
                {o === current ? <Text style={styles.yourPick}>Your pick</Text> : null}
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            value={reason}
            onChangeText={setReason}
            multiline
            maxLength={280}
            placeholder="Why are you switching?"
            placeholderTextColor={Brand.muted}
            style={[social.input, social.multiline, { marginTop: 12 }]}
            accessibilityLabel="Reason for switching"
          />
          <CharCount value={reason} max={280} min={10} />
          <InlineRefusal error={inline} />
          <View style={[social.row, { gap: 8, marginTop: 12 }]}>
            <Button label="Cancel" ghost onPress={onClose} style={{ flex: 1 }} />
            <Button label={sending ? 'Switching…' : 'Switch my pick'} onPress={submit} disabled={!valid || sending} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Touchline Man of the Match
// ---------------------------------------------------------------------------------------------------------------

export function PlayerAvatar({ player, size = 36 }: { player: Pick<AwardCandidate, 'name' | 'imageUrl'>; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initials = player.name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return player.imageUrl && !failed ? (
    <Image source={{ uri: player.imageUrl }} onError={() => setFailed(true)} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#EEF2EF' }} accessibilityIgnoresInvertColors />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E8F5EC', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: Fonts.bodyBold, fontSize: 12, color: Brand.greenText }}>{initials}</Text>
    </View>
  );
}

export function CandidateRow({ player, selected, winner, showResults, disabled, onPress }: { player: AwardCandidate; selected: boolean; winner: boolean; showResults: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      disabled={disabled}
      onPress={onPress}
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={`${player.name}${showResults && player.pct !== null ? `, ${player.pct}%` : ''}`}
      style={[styles.candidate, selected && { borderColor: Brand.green }, winner && { borderColor: '#D97706' }]}
    >
      {showResults && player.pct !== null ? <View style={[styles.candidateFill, { width: `${player.pct}%` }]} /> : null}
      <PlayerAvatar player={player} />
      <View style={{ flex: 1 }}>
        <Text style={social.metaStrong} numberOfLines={1}>
          {player.name} {winner ? '🏆' : ''}
        </Text>
        <Text style={[social.meta, { fontSize: 11 }]} numberOfLines={1}>
          {[player.fixtureId ? player.teamName : null, statLine(player)].filter(Boolean).join(' · ') || (player.jersey ? `#${player.jersey}` : '')}
        </Text>
      </View>
      {showResults && player.pct !== null ? <Text style={[social.metaStrong, { fontSize: 14 }]}>{player.pct}%</Text> : null}
    </TouchableOpacity>
  );
}

export function MotmCard({ fixtureId }: { fixtureId: number }) {
  const { run, ensureCanWrite } = useSocialFeedback();
  const { data, error, reload } = useApi(() => socialApi.motm(fixtureId).catch((e) => (e instanceof SocialApiError && e.code === 'schema_not_ready' ? null : Promise.reject(e))), [fixtureId]);
  // A vote replaces the loaded result until the next reload.
  const [override, setOverride] = useState<{ base: Motm | null; value: Motm } | null>(null);
  const motm = override && override.base === data ? override.value : data ?? null;
  const setMotm = (value: Motm) => setOverride({ base: data ?? null, value });
  const now = useNow();

  if (error) return <ErrorNote message={`Man of the Match: ${error.message}`} onRetry={reload} />;
  if (!motm || !motm.available) return null;
  const vote = async (playerId: number) => {
    if (!motm.open || !(await ensureCanWrite())) return;
    const before = motm;
    setMotm({ ...motm, myVote: playerId });
    const updated = await run(() => socialApi.voteMotm(fixtureId, playerId));
    setMotm(updated ?? before);
  };
  const winners = new Set(motm.result?.winners.map((w) => w.playerId) ?? []);

  return (
    <Section
      title="TOUCHLINE MAN OF THE MATCH"
      right={
        <TouchableOpacity onPress={() => Share.share({ message: `Touchline Man of the Match: ${appLink(`match?fixtureId=${fixtureId}`)}` }).catch(() => undefined)} accessibilityLabel="Share Man of the Match" hitSlop={10}>
          <Ionicons name="share-social-outline" size={18} color={Brand.inkSoft} />
        </TouchableOpacity>
      }
    >
      {motm.result ? (
        <View style={styles.winner}>
          <Ionicons name="trophy" size={16} color="#8A5A00" />
          <Text style={[social.metaStrong, { color: '#6B4700', flexShrink: 1 }]}>
            {motm.result.winners.length === 0 ? 'No votes were cast' : `${motm.result.winners.map((w) => w.name).join(' & ')} · Touchline Man of the Match`}
          </Text>
          <VerifiedTick verified record={{ type: 'motm_result', id: motm.result.resultId }} />
        </View>
      ) : (
        <Text style={[social.meta, { marginBottom: 8 }]}>{motm.open ? `Tap a player to vote · you can change it · ${timeLeft(motm.closesAt, now)}` : 'Voting opens at full time.'}</Text>
      )}
      {motm.teams.map((team) => (
        <View key={team.teamId ?? team.teamName ?? 'team'} style={{ marginBottom: 8 }}>
          <Text style={styles.smallCaps}>{team.teamName}</Text>
          {team.players.map((pl) => (
            <CandidateRow key={pl.playerId} player={pl} selected={motm.myVote === pl.playerId} winner={winners.has(pl.playerId)} showResults={motm.showResults} disabled={!motm.open} onPress={() => void vote(pl.playerId)} />
          ))}
        </View>
      ))}
      <Text style={[social.meta, { fontSize: 11 }]}>
        {motm.showResults ? `${motm.countedTotal} counted votes · ` : ''}
        {motm.info}
      </Text>
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// MATCH STATS: Form · Goals · H2H
// ---------------------------------------------------------------------------------------------------------------

type StatsTab = 'form' | 'goals' | 'h2h';

function StatRow({ label, value, suffix = '' }: { label: string; value: { value: number; sample: number } | null; suffix?: string }) {
  if (value === null) return null;
  return (
    <View style={[social.row, { justifyContent: 'space-between', paddingVertical: 3 }]}>
      <Text style={social.meta}>{label}</Text>
      <Text style={social.metaStrong}>
        {value.value}
        {suffix}
      </Text>
    </View>
  );
}

function PctBar({ label, value }: { label: string; value: { value: number; sample: number } | null }) {
  if (value === null) return null;
  return (
    <View style={{ paddingVertical: 3 }}>
      <View style={[social.row, { justifyContent: 'space-between' }]}>
        <Text style={social.meta}>{label}</Text>
        <Text style={social.metaStrong}>{value.value}%</Text>
      </View>
      <View style={styles.pctTrack}>
        <View style={[styles.pctFill, { width: `${value.value}%` }]} />
      </View>
    </View>
  );
}

function TeamStatsBlock({ title, stats, tab }: { title: string; stats: TeamStats; tab: StatsTab }) {
  return (
    <View style={styles.statBlock}>
      <View style={[social.row, { justifyContent: 'space-between' }]}>
        <Text style={[social.metaStrong, { flexShrink: 1 }]}>{title}</Text>
        <Text style={[social.meta, { fontSize: 11 }]}>Based on {stats.matches} {stats.matches === 1 ? 'match' : 'matches'}</Text>
      </View>
      {stats.matches === 0 ? (
        <Text style={[social.meta, { marginTop: 4 }]}>No finished matches to go on yet.</Text>
      ) : tab === 'goals' ? (
        <>
          <PctBar label="Over 1.5 goals" value={stats.over15Pct} />
          <PctBar label="Over 2.5 goals" value={stats.over25Pct} />
          <PctBar label="Over 3.5 goals" value={stats.over35Pct} />
          <PctBar label="Both teams scored" value={stats.bttsPct} />
          <PctBar label="Goals in the first half" value={stats.firstHalfGoalsPct} />
          {stats.goalsByBand ? (
            <View style={{ marginTop: 6 }}>
              <Text style={[social.meta, { fontSize: 11 }]}>Goals by 15 minutes (from {stats.goalsByBandSample} matches with events)</Text>
              <View style={[social.row, { alignItems: 'flex-end', gap: 4, height: 60, marginTop: 4 }]}>
                {stats.goalsByBand.map((b) => (
                  <View key={b.band} style={{ flex: 1, alignItems: 'center' }}>
                    <View style={{ width: '100%', height: Math.max(3, b.pct * 0.4), backgroundColor: Brand.green, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
                    <Text style={{ fontFamily: Fonts.body, fontSize: 9, color: Brand.muted }}>{b.band}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <StatRow label="Goals scored per match" value={stats.avgGoalsFor} />
          <StatRow label="Goals conceded per match" value={stats.avgGoalsAgainst} />
          <StatRow label="Clean sheets" value={stats.cleanSheetPct} suffix="%" />
          <StatRow label="Failed to score" value={stats.failedToScorePct} suffix="%" />
          <StatRow label="Both teams scored" value={stats.bttsPct} suffix="%" />
          <StatRow label="Cards per match" value={stats.avgCards} />
        </>
      )}
    </View>
  );
}

export function StatsPanel({ fixtureId }: { fixtureId: number }) {
  const [tab, setTab] = useState<StatsTab>('form');
  const loader = useCallback(
    () => socialApi.stats(fixtureId).catch((e) => (e instanceof SocialApiError && e.code === 'schema_not_ready' ? null : Promise.reject(e))),
    [fixtureId],
  );
  const { data: stats, error, loading, reload } = useApi<MatchStats | null>(loader, [fixtureId]);
  if (!loading && !error && stats === null) return null;
  return (
    <Section title="STATS">
      <View style={styles.segment} accessibilityRole="tablist">
        {(['form', 'goals', 'h2h'] as StatsTab[]).map((t) => (
          <TouchableOpacity key={t} onPress={() => setTab(t)} style={[styles.segmentItem, tab === t && styles.segmentActive]} accessibilityRole="tab" accessibilityState={{ selected: tab === t }}>
            <Text style={[styles.segmentText, tab === t && { color: '#FFFFFF' }]}>{t === 'form' ? 'Form' : t === 'goals' ? 'Goals' : 'H2H'}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {error ? (
        <ErrorNote message={error.message} onRetry={reload} />
      ) : !stats ? (
        <Skeleton rows={2} />
      ) : (
        <>
          {tab === 'h2h' ? (
            <TeamStatsBlock title={`${stats.home.name} v ${stats.away.name}`} stats={stats.headToHead} tab="form" />
          ) : (
            <>
              <TeamStatsBlock title={`${stats.home.name} · last ${stats.last}`} stats={stats.home.all} tab={tab} />
              <TeamStatsBlock title={`${stats.home.name} at home`} stats={stats.home.venue} tab={tab} />
              <TeamStatsBlock title={`${stats.away.name} · last ${stats.last}`} stats={stats.away.all} tab={tab} />
              <TeamStatsBlock title={`${stats.away.name} away`} stats={stats.away.venue} tab={tab} />
            </>
          )}
          {stats.notes.map((n) => (
            <Text key={n} style={[social.meta, { fontSize: 11, marginTop: 4 }]}>
              {n}
            </Text>
          ))}
          <Text style={[social.meta, { fontSize: 11, marginTop: 6 }]}>{stats.info}</Text>
        </>
      )}
    </Section>
  );
}

export const infoLine = STATS_INFO_LINE;

const styles = StyleSheet.create({
  sectionTitle: { fontFamily: Fonts.bodyBold, fontSize: 11, letterSpacing: 1.2, color: Brand.muted },
  bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: '#EEF2EF' },
  pick: { flex: 1, minHeight: 64, borderRadius: 12, borderWidth: 1, borderColor: '#D6E6DC', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingVertical: 6 },
  pickSelected: { borderColor: Brand.green, backgroundColor: '#F2F8F4' },
  pickLabel: { fontFamily: Fonts.bodySemi, fontSize: 12 },
  pickPct: { fontFamily: Fonts.headingBold, fontSize: 18 },
  yourPick: { fontFamily: Fonts.bodySemi, fontSize: 10, color: Brand.greenText },
  htBox: { marginTop: 10, padding: 10, borderRadius: 10, backgroundColor: '#F5F7F6' },
  flow: { borderRadius: 999, backgroundColor: '#FFFFFF', paddingHorizontal: 8, paddingVertical: 2 },
  flowText: { fontFamily: Fonts.bodySemi, fontSize: 11, color: Brand.ink },
  smallCaps: { fontFamily: Fonts.bodyBold, fontSize: 10, letterSpacing: 0.8, color: Brand.muted, marginBottom: 4 },
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  link: { fontFamily: Fonts.bodySemi, fontSize: 13, color: Brand.greenText, flexShrink: 1 },
  resultBox: { marginTop: 10, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#E3E3E3' },
  banner: { marginBottom: 10, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#F2D49B', backgroundColor: '#FFF8E8' },
  bannerText: { fontFamily: Fonts.bodySemi, fontSize: 14, color: '#6B4700' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, ...Shadow },
  sheetTitle: { fontFamily: Fonts.headingBold, fontSize: 20, color: Brand.ink, marginBottom: 6 },
  candidate: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: '#E3E3E3', paddingHorizontal: 10, marginBottom: 6, overflow: 'hidden' },
  candidateFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#E8F5EC' },
  winner: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, borderRadius: 10, backgroundColor: '#FDF1D8', marginBottom: 8 },
  formPill: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  formText: { fontFamily: Fonts.bodyBold, fontSize: 10, color: '#FFFFFF' },
  statBlock: { borderWidth: 1, borderColor: '#E3E3E3', borderRadius: 10, padding: 10, marginBottom: 8 },
  pctTrack: { height: 5, borderRadius: 3, backgroundColor: '#EEF2EF', marginTop: 3, overflow: 'hidden' },
  pctFill: { height: 5, backgroundColor: Brand.green },
  segment: { flexDirection: 'row', backgroundColor: '#F2F8F4', borderRadius: 999, padding: 3, marginBottom: 10, borderWidth: 1, borderColor: '#D6E6DC' },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 999, minHeight: 36 },
  segmentActive: { backgroundColor: Brand.green },
  segmentText: { fontFamily: Fonts.bodySemi, fontSize: 12, color: Brand.inkSoft },
});
