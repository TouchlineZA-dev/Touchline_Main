import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { api, ApiError } from '@/src/lib/api/client';
import { useApi } from '@/src/lib/api/useApi';
import { ApiFixture, ApiPlayer, Position, Snapshot, SquadPlayer, TeamPointsPlayer, TransferQuote } from '@/src/lib/api/types';
import { useAuth } from '@/src/lib/auth/AuthContext';
import { ScreenState } from '@/src/components/ScreenState';
import { Jersey } from '@/src/components/Jersey';
import { TouchlineHeader } from '@/src/components/TouchlineHeader';
import { Brand, Fonts, Shadow } from '@/src/theme/design';

type Tab = 'squad' | 'market' | 'leagues';

const FORMATIONS = ['4-3-3', '4-4-2', '3-5-2', '3-4-3', '5-3-2'];

interface GameweekStats {
  average: number | null;
  highest: number | null;
}

interface ManagerData {
  displayName: string;
  snapshot: Snapshot | null; // null = signed in but no fantasy team yet
  stats: GameweekStats;
}

async function loadManager(): Promise<ManagerData> {
  const me = await api.getMe();
  const displayName = me.username || me.email?.split('@')[0] || 'Manager';

  let snapshot: Snapshot;
  try {
    snapshot = await api.getSnapshot();
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { displayName, snapshot: null, stats: { average: null, highest: null } };
    throw e;
  }

  // Average / highest for the latest scored gameweek come from the overall league standings.
  const stats: GameweekStats = { average: null, highest: null };
  const overall = snapshot.leagues.find((l) => l.isOverall);
  const gw = snapshot.latestPoints?.gameweek.number;
  if (overall && gw) {
    try {
      const { rows } = await api.getLeagueStandings(overall.id, gw);
      if (rows.length > 0) {
        stats.average = Math.round(rows.reduce((sum, r) => sum + r.points, 0) / rows.length);
        stats.highest = Math.max(...rows.map((r) => r.points));
      }
    } catch {
      // Stats are optional; leave as unknown.
    }
  }
  return { displayName, snapshot, stats };
}

const fmt = (n: number | null | undefined) => (n == null ? '–' : String(n));
const money = (n: number | null | undefined) => (n == null ? '–' : `R${n.toFixed(1)}m`);

export default function MySquadScreen() {
  const insets = useSafeAreaInsets();
  const { user, isLoading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>('squad');
  const [pitch, setPitch] = useState<{
    players: SquadPlayer[];
    budget: number;
    gameweek: number | null;
    gameweekId: number | null;
    version: number;
    canEdit: boolean;
  } | null>(null);

  if (pitch) {
    return <PickTeam {...pitch} onBack={() => setPitch(null)} />;
  }

  return (
    <View style={styles.container}>
      <TouchlineHeader />

      {/* Top segmented tabs */}
      <View style={[styles.topTabs, { marginTop: 12 }]}>
        {([
          ['squad', 'My Team'],
          ['market', 'Transfer Market'],
        ] as const).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.topTabButton, activeTab === key && styles.topTabButtonActive]}
            onPress={() => setActiveTab(key)}
          >
            <Text style={[styles.topTabText, activeTab === key && styles.topTabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {activeTab === 'market' ? (
        <MarketTab />
      ) : authLoading ? (
        <ScreenState type="loading" light />
      ) : !user ? (
        <SignedOut />
      ) : (
        <ManagerTabs
          key={user.id}
          tab={activeTab}
          onOpenMarket={() => setActiveTab('market')}
          onPickTeam={(players, budget, gameweek, gameweekId, version, canEdit) =>
            setPitch({ players, budget, gameweek, gameweekId, version, canEdit })
          }
        />
      )}
    </View>
  );
}

function SignedOut() {
  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <Text style={styles.welcomeTitle}>Welcome, New Manager!</Text>
      <Text style={styles.welcomeSubtitle}>Ready to build your dream PSL squad?</Text>
      <LinearGradient colors={['#16884B', '#105A36']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.managerCard}>
        <Text style={styles.gwTitle}>Sign in to manage your squad</Text>
        <TouchableOpacity style={styles.actionButton} onPress={() => router.push('/modal')}>
          <Text style={styles.actionButtonText}>Login</Text>
        </TouchableOpacity>
      </LinearGradient>
      <QuickNav />
    </ScrollView>
  );
}

function QuickNav() {
  return (
    <TouchableOpacity style={styles.quickNavCard} onPress={() => router.push('/live')}>
      <View style={styles.quickNavLeft}>
        <Text style={styles.quickNavText}>Player Statistics</Text>
        <Text style={styles.quickNavText}>Fixtures and Results</Text>
      </View>
      <Ionicons name="arrow-forward" size={22} color={Brand.ink} />
    </TouchableOpacity>
  );
}

function ManagerTabs({
  tab,
  onOpenMarket,
  onPickTeam,
}: {
  tab: Exclude<Tab, 'market'>;
  onOpenMarket: () => void;
  onPickTeam: (
    players: SquadPlayer[], budget: number, gameweek: number | null,
    gameweekId: number | null, version: number, canEdit: boolean,
  ) => void;
}) {
  const { data, error, loading, reload } = useApi(loadManager, []);

  if (loading && !data) return <ScreenState type="loading" light message="Loading your team..." />;
  if (error) return <ScreenState type="error" light message={error.message} onRetry={reload} />;
  if (!data) return null;

  const refresh = <RefreshControl refreshing={loading} onRefresh={reload} />;

  if (!data.snapshot) {
    return (
      <ScrollView contentContainerStyle={styles.scrollContent} refreshControl={refresh}>
        <Text style={styles.welcomeTitle}>Welcome, {data.displayName}!</Text>
        <Text style={styles.welcomeSubtitle}>Ready to build your dream PSL squad?</Text>
        <CreateTeam onCreated={reload} />
        <QuickNav />
      </ScrollView>
    );
  }

  const { snapshot, stats } = data;

  if (tab === 'leagues') {
    return (
      <ScrollView contentContainerStyle={styles.scrollContent} refreshControl={refresh}>
        {snapshot.leagues.length === 0 ? (
          <ScreenState type="empty" light message="You're not in any leagues yet." />
        ) : (
          snapshot.leagues.map((l) => (
            <View key={l.id} style={styles.listCard}>
              <Ionicons name="trophy-outline" size={22} color={Brand.greenText} style={{ marginRight: 10 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.listTitle}>{l.name}</Text>
                <Text style={styles.listSubtitle}>
                  {l.members} {l.members === 1 ? 'member' : 'members'}
                  {l.joinCode ? ` · Code ${l.joinCode}` : ''}
                  {l.provisional ? ' · provisional' : ''}
                </Text>
              </View>
              <View style={styles.rankBox}>
                <Text style={styles.rankValue}>{fmt(l.myRank)}</Text>
                <Text style={styles.rankLabel}>Rank</Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    );
  }

  const latest = snapshot.latestPoints;
  const next = snapshot.team.nextGameweek;
  const squadPlayers = snapshot.squad?.players ?? [];
  const hasSquad = squadPlayers.length === 15;
  const canEdit = Boolean(next && next.changesOpen && !next.locked);

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} refreshControl={refresh}>
      <Text style={styles.welcomeTitle}>My team</Text>
      <Text style={styles.welcomeSubtitle}>{snapshot.team.name} · {next ? next.name : 'No upcoming gameweek'}</Text>

        <LinearGradient colors={['#123B33', '#16834B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.managerCard, styles.dashboardCard]}>
        <View style={styles.teamHeaderRow}>
          <Ionicons name="trophy-outline" size={22} color="#F3C55B" />
          <Text style={styles.teamNameText} numberOfLines={1}>{snapshot.team.name}</Text>
          <Ionicons name="pencil" size={16} color="#FFFFFF" />
        </View>
        <View style={styles.divider} />

        {latest ? (
          <>
            <Text style={styles.gwTitle}>
              {latest.gameweek.name}
              {latest.provisional ? ' (live)' : ''}
            </Text>
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{fmt(stats.average)}</Text>
                <Text style={styles.statLabel}>Average</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statValueBig}>{latest.total}</Text>
                <View style={styles.statWithArrow}>
                  <Text style={styles.statLabel}>Points</Text>
                  <Ionicons name="arrow-forward" size={10} color="#FFFFFF" />
                </View>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{fmt(stats.highest)}</Text>
                <View style={styles.statWithArrow}>
                  <Text style={styles.statLabel}>Highest</Text>
                  <Ionicons name="arrow-forward" size={10} color="#FFFFFF" />
                </View>
              </View>
            </View>
          </>
        ) : (
          <Text style={[styles.gwTitle, { marginBottom: 4 }]}>No gameweek points yet</Text>
        )}
        <View style={styles.divider} />

        <Text style={styles.gwTitle}>{next ? next.name : 'No upcoming gameweek'}</Text>
        {snapshot.deadline ? (
          <Text style={styles.deadlineText}>
            Deadline {new Date(snapshot.deadline).toLocaleString('en-ZA', {
              weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
            })}
            {snapshot.freeTransfersLeft != null ? ` · ${snapshot.freeTransfersLeft} free transfers` : ''}
          </Text>
        ) : null}
        {next && !next.changesOpen ? <Text style={styles.deadlineText}>Squad changes open after the current gameweek’s matches finish.</Text> : null}

        <TouchableOpacity style={styles.actionButton} onPress={() => onPickTeam(
          squadPlayers,
          snapshot.team.budgetRemaining + (snapshot.squad?.squadValue ?? 0),
          next?.number ?? snapshot.squad?.gameweek.number ?? null,
          next?.id ?? snapshot.squad?.gameweek.id ?? null,
          snapshot.squad?.version ?? 0,
          canEdit,
        )}>
          <Text style={styles.actionButtonText}>{hasSquad ? 'View Squad' : 'Pick Squad'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionButton} onPress={onOpenMarket}>
          <Text style={styles.actionButtonText}>Transfers</Text>
        </TouchableOpacity>
      </LinearGradient>

      <QuickNav />
    </ScrollView>
  );
}

function CreateTeam({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api.createFantasyTeam(name.trim());
      onCreated();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <LinearGradient colors={['#16884B', '#105A36']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.managerCard}>
      <View style={styles.teamHeaderRow}>
        <Ionicons name="trophy-outline" size={22} color="#FFFFFF" />
        <Text style={styles.teamNameText}>Create your team</Text>
      </View>
      <View style={styles.divider} />
      <TextInput
        style={styles.input}
        placeholder="Team name"
        placeholderTextColor="rgba(255,255,255,0.6)"
        value={name}
        onChangeText={setName}
        maxLength={40}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <TouchableOpacity style={styles.actionButton} onPress={submit} disabled={saving || !name.trim()}>
        {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.actionButtonText}>Create Team</Text>}
      </TouchableOpacity>
    </LinearGradient>
  );
}

// ---- Pick Team (pitch view) ----------------------------------------------------------------

type TargetSlot = { position: Position | null; starter: boolean; benchOrder: number | null; replacingId: number | null };

function PickTeam({ players, budget, gameweek, gameweekId, version, canEdit, onBack }: {
  players: SquadPlayer[];
  budget: number;
  gameweek: number | null;
  gameweekId: number | null;
  version: number;
  canEdit: boolean;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const fixtures = useApi(() => api.getFixtures(), []);
  const playerPool = useApi(() => api.getPlayers().then((result) => result.players.filter((player) => player.teamId != null && player.team)), []);
  const [draftPlayers, setDraftPlayers] = useState(players);
  const starters = draftPlayers.filter((p) => p.isStarter);
  const bench = draftPlayers.filter((p) => !p.isStarter).sort((a, b) => (a.benchOrder ?? 99) - (b.benchOrder ?? 99));
  const initial = FORMATIONS.find((f) => f === inferFormation(starters)) ?? FORMATIONS[0];
  const [formation, setFormation] = useState(initial);
  const [menuOpen, setMenuOpen] = useState(false);
  const [target, setTarget] = useState<TargetSlot | null>(null);
  const [captainMode, setCaptainMode] = useState<'captain' | 'vice' | null>(null);
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [transferQuote, setTransferQuote] = useState<TransferQuote | null>(null);
  const hasExistingSquad = players.length === 15;
  const [editing, setEditing] = useState(!hasExistingSquad);
  // First-time managers can build and save before prior gameweek settlement; existing
  // squads remain locked until the next transfer window opens.
  const canBuildDraft = canEdit || !hasExistingSquad;

  const [def, mid, att] = formation.split('-').map(Number);
  const byPos = (pos: Position) => starters.filter((p) => p.position === pos);
  const rosterCost = draftPlayers.reduce((total, player) => total + player.price, 0);
  const budgetLeft = Math.max(0, budget - rosterCost);
  const selectedCaptain = draftPlayers.find((player) => player.isCaptain);
  const selectedVice = draftPlayers.find((player) => player.isViceCaptain);
  const filteredPool = (playerPool.data ?? []).filter((player) => {
    if (target?.position && player.position !== target.position) return false;
    if (draftPlayers.some((chosen) => chosen.playerId === player.id)) return false;
    const query = search.trim().toLowerCase();
    return !query || player.name.toLowerCase().includes(query) || (player.team ?? '').toLowerCase().includes(query);
  });
  const rows: { pos: Position; count: number }[] = [
    { pos: 'GK', count: 1 },
    { pos: 'DEF', count: def },
    { pos: 'MID', count: mid },
    { pos: 'ATT', count: att },
  ];

  if (hasExistingSquad && !editing) {
    return <SavedSquadView
      players={players}
      gameweek={gameweek}
      canEdit={canEdit}
      onBack={onBack}
      onEdit={() => setEditing(true)}
    />;
  }

  const choosePlayer = (player: ApiPlayer) => {
    if (!canBuildDraft) return;
    if (!target) return;
    const remaining = draftPlayers.filter((picked) => picked.playerId !== target.replacingId);
    const positionCount = remaining.filter((picked) => picked.position === player.position).length;
    const positionLimit: Record<Position, number> = { GK: 2, DEF: 5, MID: 5, ATT: 3, Unknown: 0 };
    if (positionCount >= positionLimit[player.position]) { setFeedback(`Your squad already has the maximum number of ${player.position} players.`); return; }
    if (player.teamId != null && remaining.filter((picked) => picked.clubId === player.teamId).length >= 3) { setFeedback(`You can only choose three players from ${player.team}.`); return; }
    if (remaining.reduce((total, picked) => total + picked.price, 0) + player.price > budget) { setFeedback('That player would take your squad over budget.'); return; }

    const picked: SquadPlayer = {
      playerId: player.id,
      name: player.name,
      position: player.position,
      clubId: player.teamId,
      club: player.team,
      price: player.price,
      purchasePrice: null,
      isStarter: target.starter,
      benchOrder: target.starter ? null : target.benchOrder,
      isCaptain: false,
      isViceCaptain: false,
      noClubYet: false,
    };
    let next = [...remaining, picked];
    const orderedBench = next.filter((p) => !p.isStarter).sort((a, b) => (a.benchOrder ?? 99) - (b.benchOrder ?? 99));
    next = next.filter((p) => p.isStarter).concat(orderedBench.map((p, index) => ({ ...p, benchOrder: index })));
    setDraftPlayers(next);
    setTransferQuote(null);
    setTarget(null);
    setSearch('');
    setFeedback('');
  };

  const removeTargetPlayer = () => {
    if (!canBuildDraft) return;
    if (!target?.replacingId) return;
    const next = draftPlayers.filter((player) => player.playerId !== target.replacingId);
    let benchIndex = 0;
    setDraftPlayers(next.map((player) => player.isStarter ? player : { ...player, benchOrder: benchIndex++ }));
    setTransferQuote(null);
    setTarget(null);
    setFeedback('');
  };

  const assignCaptain = (player: SquadPlayer) => {
    if (captainMode && !player.isStarter) { setFeedback('Captain and vice-captain must be in your starting XI.'); return; }
    if (captainMode === 'captain' && selectedVice?.playerId === player.playerId) { setFeedback('Choose a different player from your vice-captain.'); return; }
    if (captainMode === 'vice' && selectedCaptain?.playerId === player.playerId) { setFeedback('Choose a different player from your captain.'); return; }
    setDraftPlayers((current) => current.map((picked) => ({
      ...picked,
      isCaptain: captainMode === 'captain' ? picked.playerId === player.playerId : picked.isCaptain,
      isViceCaptain: captainMode === 'vice' ? picked.playerId === player.playerId : picked.isViceCaptain,
    })));
    setTransferQuote(null);
    setCaptainMode(null);
    setFeedback('');
  };

  const save = async () => {
    if (!canBuildDraft) {
      setFeedback('This gameweek is locked. Squad changes reopen for the next gameweek before its first match.');
      return;
    }
    const counts = (position: Position) => draftPlayers.filter((player) => player.position === position).length;
    if (draftPlayers.length !== 15 || counts('GK') !== 2 || counts('DEF') !== 5 || counts('MID') !== 5 || counts('ATT') !== 3) {
      setFeedback('Complete the 15-player squad: 2 GK, 5 DEF, 5 MID and 3 FWD.'); return;
    }
    if (starters.length !== 11 || bench.length !== 4 || !selectedCaptain || !selectedVice) {
      setFeedback('Set an 11-player starting team, order your 4-player bench, and choose captain and vice-captain.'); return;
    }
    const [formationDef, formationMid, formationAtt] = formation.split('-').map(Number);
    if (counts('GK') !== 2 || byPos('GK').length !== 1 || byPos('DEF').length !== formationDef || byPos('MID').length !== formationMid || byPos('ATT').length !== formationAtt || bench.filter((player) => player.position === 'GK').length !== 1) {
      setFeedback('Your starting XI must match the selected formation and your bench must include one goalkeeper.'); return;
    }
    if (rosterCost > budget) { setFeedback('Your squad is over budget. Remove a player to continue.'); return; }
    const clubCounts = new Map<number, number>();
    for (const player of draftPlayers) if (player.clubId != null) clubCounts.set(player.clubId, (clubCounts.get(player.clubId) ?? 0) + 1);
    if ([...clubCounts.values()].some((count) => count > 3)) { setFeedback('Choose no more than three players from each club.'); return; }
    setSaving(true);
    setFeedback('');
    try {
      const payload = {
        formation,
        starters: starters.map((player) => player.playerId),
        bench: bench.map((player) => player.playerId),
        captainId: selectedCaptain.playerId,
        viceCaptainId: selectedVice.playerId,
        gameweek,
        gameweekId,
      };

      if (!hasExistingSquad) {
        await api.saveSquad(payload);
        onBack();
        return;
      }

      const originalIds = new Set(players.map((player) => player.playerId));
      const currentIds = new Set(draftPlayers.map((player) => player.playerId));
      const out = players.filter((player) => !currentIds.has(player.playerId)).map((player) => player.playerId);
      const incoming = draftPlayers.filter((player) => !originalIds.has(player.playerId)).map((player) => player.playerId);

      if (out.length !== incoming.length) {
        setFeedback('Each player leaving your squad needs one replacement.');
        return;
      }

      if (out.length > 0) {
        if (!gameweekId) {
          setFeedback('There is no open gameweek for transfers.');
          return;
        }
        if (!transferQuote) {
          const quote = await api.previewTransfers({ gameweekId, out, in: incoming });
          if (!quote.valid) {
            setFeedback(quote.violations.join(' '));
            return;
          }
          setTransferQuote(quote);
          setFeedback(`Review the transfer: ${money(quote.bankAfter)} bank · ${quote.pointsHit} point hit. Tap Confirm Transfers to continue.`);
          return;
        }

        const receipt = await api.confirmTransfers({
          gameweekId: transferQuote.gameweekId,
          out,
          in: incoming,
          squadVersion: transferQuote.squadVersion,
          priceRevision: transferQuote.priceRevision,
          quotedAtUtc: transferQuote.quotedAtUtc,
          saleProceeds: transferQuote.saleProceeds,
          purchaseCost: transferQuote.purchaseCost,
        }, `touchline-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);
        await api.saveLineup(payload, receipt.squad?.version ?? receipt.squadVersionAfter);
        onBack();
        return;
      }

      await api.saveLineup(payload, version);
      onBack();
    } catch (error) {
      setFeedback((error as Error).message || 'Your squad could not be saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.pitchScreen}>
      <TouchlineHeader />
      <View style={[styles.pitchToolbar, { marginTop: Math.max(insets.top, 8) }]}>
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <Ionicons name="chevron-back" size={22} color={Brand.ink} />
        </TouchableOpacity>
        <View style={styles.squadProgress}><Text style={styles.progressCount}>{draftPlayers.length}/15</Text><Text style={styles.progressBank}>{`R${budgetLeft.toFixed(1)}m left`}</Text></View>
        <View style={{ zIndex: 10 }}>
          <TouchableOpacity style={[styles.formationSelect, !canBuildDraft && styles.disabledButton]} disabled={!canBuildDraft} onPress={() => setMenuOpen((o) => !o)}>
            <Text style={styles.formationText}>{menuOpen ? 'Formations' : formation}</Text>
            <Ionicons name={menuOpen ? 'chevron-up' : 'chevron-down'} size={14} color={Brand.ink} />
          </TouchableOpacity>
          {menuOpen ? (
            <View style={styles.formationMenu}>
              {FORMATIONS.map((f) => (
                <TouchableOpacity key={f} onPress={() => {
                  const [nextDef, nextMid, nextAtt] = f.split('-').map(Number);
                  if (byPos('DEF').length > nextDef || byPos('MID').length > nextMid || byPos('ATT').length > nextAtt) {
                    setFeedback('Move the extra players to your bench before changing to this formation.');
                    setMenuOpen(false);
                    return;
                  }
                  setFormation(f); setTransferQuote(null); setMenuOpen(false); setFeedback('');
                }}>
                  <Text style={[styles.formationMenuItem, f === formation && { fontFamily: Fonts.bodyBold }]}>{f}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
        </View>
      </View>
      {!canEdit && hasExistingSquad ? (
        <View style={styles.lockedNotice}>
          <Ionicons name="time-outline" size={16} color="#795A17" />
          <Text style={styles.lockedNoticeText}>Squad changes are locked until the previous gameweek is settled.</Text>
        </View>
      ) : null}

      {/* Pitch */}
      <View style={styles.pitch}>
        <LinearGradient
          colors={['#16834C', '#20A65D', '#087842']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {Array.from({ length: 8 }).map((_, i) => (
          <View key={i} style={[styles.stripe, { backgroundColor: i % 2 ? 'rgba(4,74,43,0.12)' : 'rgba(255,255,255,0.035)' }]} />
        ))}
        <View pointerEvents="none" style={styles.turfContourOne} />
        <View pointerEvents="none" style={styles.turfContourTwo} />
        <View pointerEvents="none" style={styles.turfContourThree} />
        <View pointerEvents="none" style={styles.turfContourFour} />
        <View pointerEvents="none" style={styles.turfSheen} />
        <View style={styles.pitchLines} pointerEvents="none">
          <View style={styles.penaltyBox} />
          <View style={styles.goalBox} />
          <View style={styles.halfLine} />
          <View style={styles.centerCircle} />
        </View>
        <View style={styles.pitchRows}>
          {rows.map(({ pos, count }) => {
            const inPos = byPos(pos);
            return (
              <View key={pos} style={styles.pitchRow}>
                {Array.from({ length: count }).map((_, i) => (
                  <PlayerSlot key={i} player={inPos[i]} opponent={nextOpponent(inPos[i], fixtures.data?.fixtures ?? [])} captainMode={captainMode} onPress={() => {
                    const player = inPos[i];
                    if (player && captainMode) { assignCaptain(player); return; }
                    if (!canBuildDraft) { setFeedback('This gameweek is locked. Changes reopen after the previous gameweek is settled.'); return; }
                    setTarget({ position: pos, starter: true, benchOrder: null, replacingId: player?.playerId ?? null });
                    setFeedback('');
                  }} />
                ))}
              </View>
            );
          })}
        </View>
      </View>

      {/* Bench */}
      <LinearGradient colors={['#D7A84C', '#F0C56E', '#C58B32']} style={styles.benchEdge} />
      <LinearGradient colors={['#C8913B', '#E3B35B', '#BF8530']} style={styles.bench}>
        {Array.from({ length: 4 }).map((_, i) => (
          <PlayerSlot key={i} player={bench[i]} opponent={nextOpponent(bench[i], fixtures.data?.fixtures ?? [])} captainMode={captainMode} onPress={() => {
            const player = bench[i];
            if (player && captainMode) { assignCaptain(player); return; }
            if (!canBuildDraft) { setFeedback('This gameweek is locked. Changes reopen after the previous gameweek is settled.'); return; }
            setTarget({ position: null, starter: false, benchOrder: i, replacingId: player?.playerId ?? null });
            setFeedback('');
          }} />
        ))}
      </LinearGradient>

      <View style={styles.builderFooter}>
        <View style={styles.captainActions}>
          <TouchableOpacity style={[styles.roleButton, captainMode === 'captain' && styles.roleButtonActive, !canBuildDraft && styles.disabledButton]} disabled={!canBuildDraft} onPress={() => setCaptainMode(captainMode === 'captain' ? null : 'captain')}><Text style={styles.roleButtonText}>Set captain</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.roleButton, captainMode === 'vice' && styles.roleButtonActive, !canBuildDraft && styles.disabledButton]} disabled={!canBuildDraft} onPress={() => setCaptainMode(captainMode === 'vice' ? null : 'vice')}><Text style={styles.roleButtonText}>Set vice</Text></TouchableOpacity>
        </View>
        <TouchableOpacity style={[styles.saveButton, (saving || !canBuildDraft) && styles.disabledButton]} onPress={save} disabled={saving || !canBuildDraft}>
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <><Text style={styles.saveButtonText}>{hasExistingSquad ? (transferQuote ? 'Confirm Transfers' : 'Save Changes') : 'Save Squad'}</Text><Ionicons name="checkmark-circle" size={19} color="#FFFFFF" /></>}
        </TouchableOpacity>
        {gameweekId && gameweek != null ? <Text style={styles.pitchHint}>Gameweek {gameweek} · Changes lock at the deadline before its first match.</Text> : null}
        {feedback ? <Text style={styles.builderFeedback}>{feedback}</Text> : <Text style={styles.pitchHint}>{hasExistingSquad ? 'Tap a shirt to request a transfer. Changes are saved to this gameweek.' : 'Tap an empty shirt to pick a player and build your squad.'}</Text>}
      </View>

      <Modal visible={!!target} transparent animationType="slide" onRequestClose={() => setTarget(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.playerPicker}>
            <View style={styles.pickerHeader}>
              <View><Text style={styles.pickerTitle}>{target?.starter ? `Choose ${target.position}` : `Bench player ${Number(target?.benchOrder ?? 0) + 1}`}</Text><Text style={styles.pickerSubtitle}>Choose a club player · max 3 per club</Text></View>
              <TouchableOpacity onPress={() => setTarget(null)}><Ionicons name="close-circle" size={27} color={Brand.muted} /></TouchableOpacity>
            </View>
            <TextInput style={styles.searchInput} placeholder="Search player or club" placeholderTextColor={Brand.muted} value={search} onChangeText={setSearch} />
            {target?.replacingId ? <TouchableOpacity style={styles.removePlayer} onPress={removeTargetPlayer}><Ionicons name="trash-outline" size={17} color="#A52D2D" /><Text style={styles.removePlayerText}>Remove from squad</Text></TouchableOpacity> : null}
            {playerPool.loading && !playerPool.data ? <ScreenState type="loading" light message="Loading players…" /> : playerPool.error ? <ScreenState type="error" light message={playerPool.error.message} onRetry={playerPool.reload} /> : (
              <ScrollView keyboardShouldPersistTaps="handled" style={styles.playerChoices}>
                {filteredPool.map((player) => {
                  const validation = validatePick(player, draftPlayers, target, budget);
                  return <TouchableOpacity key={player.id} disabled={!!validation} style={[styles.playerChoice, !!validation && styles.playerChoiceDisabled]} onPress={() => choosePlayer(player)}>
                    <Jersey club={player.team} size={42} />
                    <View style={{ flex: 1 }}><Text style={styles.listTitle} numberOfLines={1}>{player.name}</Text><Text style={styles.listSubtitle}>{player.position === 'ATT' ? 'FWD' : player.position} · {player.team}</Text></View>
                    <Text style={styles.priceText}>{money(player.price)}</Text>
                    {validation ? <Text style={styles.limitText}>{validation}</Text> : <Ionicons name="add-circle" size={21} color="#16834B" />}
                  </TouchableOpacity>;
                })}
                {filteredPool.length === 0 ? <Text style={styles.emptyPool}>No eligible players match. Try another search.</Text> : null}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

type ViewMode = 'pitch' | 'list';

function SavedSquadView({ players, gameweek, canEdit, onBack, onEdit }: {
  players: SquadPlayer[];
  gameweek: number | null;
  canEdit: boolean;
  onBack: () => void;
  onEdit: () => void;
}) {
  const points = useApi(async () => {
    try {
      return await api.getPoints();
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }, []);
  const fixtures = useApi(() => api.getFixtures(), []);
  const playerPool = useApi(() => api.getPlayers().then((result) => result.players), []);
  const [view, setView] = useState<ViewMode>('pitch');

  const pointRows = points.data?.players ?? [];
  const displayPlayers: Array<SquadPlayer & { points: number | null; counted: boolean }> = pointRows.length
    ? pointRows.map((row: TeamPointsPlayer) => {
      const picked = players.find((player) => player.playerId === row.playerId);
      const playerData = playerPool.data?.find((player) => player.id === row.playerId);
      return {
        playerId: row.playerId,
        name: row.name || picked?.name || playerData?.name || `Player ${row.playerId}`,
        position: row.position,
        clubId: picked?.clubId ?? playerData?.teamId ?? null,
        club: picked?.club ?? playerData?.team ?? null,
        price: picked?.price ?? playerData?.price ?? 0,
        purchasePrice: picked?.purchasePrice ?? null,
        isStarter: row.isStarter,
        benchOrder: picked?.benchOrder ?? null,
        isCaptain: row.isCaptain,
        isViceCaptain: row.isViceCaptain,
        noClubYet: (picked?.clubId ?? playerData?.teamId) == null,
        points: row.counted ? row.contribution : row.points,
        counted: row.counted,
      };
    })
    : players.map((player) => ({ ...player, points: null, counted: player.isStarter }));

  const starters = displayPlayers.filter((player) => player.isStarter);
  const bench = displayPlayers.filter((player) => !player.isStarter);
  const rows = (['GK', 'DEF', 'MID', 'ATT'] as Position[])
    .map((position) => ({ position, players: starters.filter((player) => player.position === position) }))
    .filter((row) => row.players.length > 0);
  const total = points.data?.total;
  const startingPoints = starters.reduce((sum, player) => sum + (player.points ?? 0), 0);
  const benchPoints = points.data?.benchPoints ?? bench.reduce((sum, player) => sum + (player.points ?? 0), 0);
  const displayGameweek = points.data?.gameweek.name ?? (gameweek ? `Gameweek ${gameweek}` : 'Your squad');
  const refresh = <RefreshControl refreshing={points.loading || fixtures.loading || playerPool.loading} onRefresh={() => {
    void points.reload(); void fixtures.reload(); void playerPool.reload();
  }} />;

  return (
    <View style={styles.pitchScreen}>
      <TouchlineHeader />
      <View style={styles.savedToolbar}>
        <TouchableOpacity onPress={onBack} style={styles.backButton} accessibilityLabel="Back to My Team">
          <Ionicons name="chevron-back" size={22} color={Brand.ink} />
        </TouchableOpacity>
        <View style={styles.savedToolbarTitle}>
          <Text style={styles.savedGameweek}>{displayGameweek}</Text>
          <Text style={styles.savedSubheading}>Your fantasy team</Text>
        </View>
        <TouchableOpacity
          onPress={onEdit}
          disabled={!canEdit}
          style={[styles.savedEditButton, !canEdit && styles.savedEditButtonDisabled]}
          accessibilityLabel={canEdit ? 'Edit squad' : 'Squad changes are locked'}
        >
          <Ionicons name={canEdit ? 'create-outline' : 'lock-closed-outline'} size={17} color={canEdit ? Brand.greenText : Brand.muted} />
          <Text style={[styles.savedEditText, !canEdit && styles.savedEditTextDisabled]}>{canEdit ? 'Edit' : 'Locked'}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.savedContent} showsVerticalScrollIndicator={false} refreshControl={refresh}>
        <LinearGradient colors={['#123B33', '#16834B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pointsHero}>
          <View style={styles.pointsHeroTop}>
            <View>
              <Text style={styles.pointsHeroLabel}>GAMEWEEK POINTS</Text>
              <View style={styles.pointsHeroTotalRow}>
                <Text style={styles.pointsHeroTotal}>{total == null ? '—' : total}</Text>
                <Text style={styles.pointsHeroUnit}>pts</Text>
              </View>
            </View>
            <View style={[styles.pointsStatus, points.data?.provisional ? styles.pointsStatusLive : styles.pointsStatusFinal]}>
              <View style={[styles.pointsStatusDot, points.data?.provisional ? styles.pointsStatusDotLive : styles.pointsStatusDotFinal]} />
              <Text style={styles.pointsStatusText}>{points.data ? (points.data.provisional ? 'PROVISIONAL' : 'FINAL') : 'AWAITING POINTS'}</Text>
            </View>
          </View>
          <View style={styles.pointsHeroDivider} />
          <View style={styles.pointsQuickStats}>
            <View style={styles.pointsQuickStat}><Text style={styles.pointsQuickValue}>{points.data ? startingPoints : '—'}</Text><Text style={styles.pointsQuickLabel}>Starting XI</Text></View>
            <View style={styles.pointsQuickSeparator} />
            <View style={styles.pointsQuickStat}><Text style={styles.pointsQuickValue}>{points.data ? benchPoints : '—'}</Text><Text style={styles.pointsQuickLabel}>Bench</Text></View>
            <View style={styles.pointsQuickSeparator} />
            <View style={styles.pointsQuickStat}><Text style={styles.pointsQuickValue}>{points.data?.transferCost ?? '—'}</Text><Text style={styles.pointsQuickLabel}>Transfer hit</Text></View>
          </View>
        </LinearGradient>

        <View style={styles.savedViewToggle} accessibilityRole="tablist">
          {(['pitch', 'list'] as ViewMode[]).map((mode) => (
            <TouchableOpacity key={mode} onPress={() => setView(mode)} style={[styles.savedViewTab, view === mode && styles.savedViewTabActive]} accessibilityRole="tab" accessibilityState={{ selected: view === mode }}>
              <Ionicons name={mode === 'pitch' ? 'football-outline' : 'list-outline'} size={16} color={view === mode ? '#FFFFFF' : Brand.inkSoft} />
              <Text style={[styles.savedViewTabText, view === mode && styles.savedViewTabTextActive]}>{mode === 'pitch' ? 'Pitch view' : 'List view'}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {view === 'pitch' ? (
          <>
            <View style={styles.savedPitch}>
              <LinearGradient colors={['#137A47', '#159957', '#0C7040']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
              {Array.from({ length: 8 }).map((_, index) => <View key={index} style={[styles.stripe, { backgroundColor: index % 2 ? 'rgba(4,74,43,0.12)' : 'rgba(255,255,255,0.035)' }]} />)}
              <View pointerEvents="none" style={styles.pitchLines}>
                <View style={styles.penaltyBox} /><View style={styles.goalBox} /><View style={styles.halfLine} /><View style={styles.centerCircle} />
              </View>
              <View style={styles.savedPitchRows}>
                {rows.map((row) => (
                  <View key={row.position} style={styles.pitchRow}>
                    {row.players.map((player) => (
                      <PointPlayerSlot key={player.playerId} player={player} opponent={nextOpponent(player, fixtures.data?.fixtures ?? [])} />
                    ))}
                  </View>
                ))}
              </View>
            </View>
            <Text style={styles.savedSectionLabel}>BENCH · POINTS SHOWN SEPARATELY</Text>
            <View style={styles.savedBench}>
              {bench.map((player) => <PointPlayerSlot key={player.playerId} player={player} opponent={nextOpponent(player, fixtures.data?.fixtures ?? [])} />)}
            </View>
          </>
        ) : (
          <View style={styles.savedList}>
            <Text style={styles.savedSectionLabel}>STARTING XI</Text>
            {starters.map((player) => <PointListRow key={player.playerId} player={player} opponent={nextOpponent(player, fixtures.data?.fixtures ?? [])} />)}
            <Text style={[styles.savedSectionLabel, { marginTop: 10 }]}>BENCH</Text>
            {bench.map((player) => <PointListRow key={player.playerId} player={player} opponent={nextOpponent(player, fixtures.data?.fixtures ?? [])} bench />)}
          </View>
        )}
        {points.error ? <Text style={styles.pointsHint}>Player points are temporarily unavailable. Pull down to refresh.</Text> : !points.data ? <Text style={styles.pointsHint}>Points will appear here when this gameweek’s scoring data is available.</Text> : null}
      </ScrollView>
    </View>
  );
}

function PointPlayerSlot({ player, opponent }: { player: SquadPlayer & { points: number | null; counted: boolean }; opponent: string | null }) {
  return (
    <View style={styles.slotWrap}>
      <View style={[styles.slot, styles.filledSlot]}>
        <Jersey club={player.club} size={44} />
        {player.points != null ? <View style={styles.playerPointsBadge}><Text style={styles.playerPointsText}>{player.points}</Text></View> : null}
        {player.isCaptain ? <Text style={styles.captainBadge}>C</Text> : null}
        {player.isViceCaptain ? <Text style={[styles.captainBadge, styles.viceBadge]}>V</Text> : null}
      </View>
      <Text style={styles.slotName} numberOfLines={1}>{player.name.trim().split(/\s+/).slice(-1)[0]}</Text>
      <Text style={styles.slotOpponent} numberOfLines={1}>{opponent ? `vs ${opponent}` : 'vs TBC'}</Text>
    </View>
  );
}

function PointListRow({ player, opponent, bench = false }: { player: SquadPlayer & { points: number | null; counted: boolean }; opponent: string | null; bench?: boolean }) {
  return (
    <View style={styles.pointListRow}>
      <Jersey club={player.club} size={38} />
      <View style={styles.pointListInfo}>
        <Text style={styles.pointListName} numberOfLines={1}>{player.name}{player.isCaptain ? ' · Captain' : player.isViceCaptain ? ' · Vice' : ''}</Text>
        <Text style={styles.pointListMeta}>{bench ? 'Bench' : (player.position === 'ATT' ? 'FWD' : player.position)} · {opponent ? `vs ${opponent}` : 'Opponent TBC'}</Text>
      </View>
      <View style={styles.pointListValue}><Text style={styles.pointListPoints}>{player.points ?? '—'}</Text><Text style={styles.pointListPtsLabel}>PTS</Text></View>
    </View>
  );
}

function validatePick(player: ApiPlayer, chosen: SquadPlayer[], target: TargetSlot | null, budget: number) {
  if (!target) return 'Choose a slot first';
  const remaining = chosen.filter((picked) => picked.playerId !== target.replacingId);
  const limits: Record<Position, number> = { GK: 2, DEF: 5, MID: 5, ATT: 3, Unknown: 0 };
  if (remaining.filter((picked) => picked.position === player.position).length >= limits[player.position]) return 'Position full';
  if (player.teamId != null && remaining.filter((picked) => picked.clubId === player.teamId).length >= 3) return 'Club limit';
  if (remaining.reduce((sum, picked) => sum + picked.price, 0) + player.price > budget) return 'Over budget';
  return '';
}

function inferFormation(starters: SquadPlayer[]) {
  const n = (p: Position) => starters.filter((s) => s.position === p).length;
  return `${n('DEF')}-${n('MID')}-${n('ATT')}`;
}

function nextOpponent(player: SquadPlayer | undefined, fixtures: ApiFixture[]) {
  if (!player?.clubId) return null;

  const now = Date.now();
  const next = fixtures
    .filter((fixture) => {
      const isClubFixture = fixture.homeTeamId === player.clubId || fixture.awayTeamId === player.clubId;
      if (!isClubFixture || !['Scheduled', 'Live'].includes(fixture.status)) return false;
      return fixture.status === 'Live' || !fixture.kickoffUtc || Date.parse(fixture.kickoffUtc) >= now;
    })
    .sort((a, b) => {
      if (a.status === 'Live' && b.status !== 'Live') return -1;
      if (b.status === 'Live' && a.status !== 'Live') return 1;
      return (a.kickoffUtc ? Date.parse(a.kickoffUtc) : Number.MAX_SAFE_INTEGER)
        - (b.kickoffUtc ? Date.parse(b.kickoffUtc) : Number.MAX_SAFE_INTEGER);
    })[0];

  if (!next) return null;
  return next.homeTeamId === player.clubId ? next.awayTeam : next.homeTeam;
}

function PlayerSlot({ player, opponent, captainMode, onPress }: {
  player?: SquadPlayer; opponent?: string | null; captainMode?: 'captain' | 'vice' | null; onPress?: () => void;
}) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={player ? `${player.name}, ${opponent ? `versus ${opponent}` : 'next opponent to be confirmed'}` : `Add ${captainMode ? 'captain or vice-captain' : 'player'}`} onPress={onPress} style={styles.slotWrap}>
      <View style={[styles.slot, player && styles.filledSlot]}>
        {player ? <Jersey club={player.club} size={46} /> : <View style={styles.emptyShirt}><Jersey size={44} /><View style={styles.addBadge}><Ionicons name="add" size={13} color="#174632" /></View></View>}
        {player?.isCaptain ? <Text style={styles.captainBadge}>C</Text> : null}
        {player?.isViceCaptain ? <Text style={[styles.captainBadge, styles.viceBadge]}>V</Text> : null}
      </View>
      {player ? (
        <>
          <Text style={styles.slotName} numberOfLines={1}>
            {player.name.trim().split(/\s+/).slice(-1)[0]}
          </Text>
          <Text style={styles.slotOpponent} numberOfLines={1}>
            {opponent ? `vs ${opponent}` : 'vs TBC'}
          </Text>
        </>
      ) : null}
    </TouchableOpacity>
  );
}

// ---- Transfer market -----------------------------------------------------------------------

const POSITIONS: (Position | 'ALL')[] = ['ALL', 'GK', 'DEF', 'MID', 'ATT'];

function MarketTab() {
  const { data, error, loading, reload } = useApi(() => api.getPlayers().then((r) => r.players), []);
  const [position, setPosition] = useState<Position | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

  const players = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? [])
      .filter((p) => p.teamId != null && p.team)
      .filter((p) => position === 'ALL' || p.position === position)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.team ?? '').toLowerCase().includes(q))
      .sort((a, b) => b.price - a.price)
      .slice(0, 100);
  }, [data, position, query]);

  if (loading && !data) return <ScreenState type="loading" light message="Loading players..." />;
  if (error) return <ScreenState type="error" light message={error.message} onRetry={reload} />;

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
    >
      <TextInput
        style={styles.searchInput}
        placeholder="Search players or clubs"
        placeholderTextColor={Brand.muted}
        value={query}
        onChangeText={setQuery}
      />
      <View style={styles.pillRow}>
        {POSITIONS.map((p) => (
          <TouchableOpacity key={p} style={[styles.pill, position === p && styles.pillActive]} onPress={() => setPosition(p)}>
            <Text style={[styles.pillText, position === p && styles.pillTextActive]}>{p}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {players.length === 0 ? (
        <ScreenState type="empty" light message="No players match." />
      ) : (
        players.map((p) => (
          <View key={p.id} style={styles.listCard}>
            <Jersey club={p.team} size={38} />
            <View style={{ flex: 1 }}>
              <Text style={styles.listTitle} numberOfLines={1}>{p.name}</Text>
              <Text style={styles.listSubtitle} numberOfLines={1}>
                {p.position} · {p.team ?? 'No club'}
              </Text>
            </View>
            <Text style={styles.priceText}>{money(p.price)}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topTabs: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Brand.line,
    padding: 4,
    marginBottom: 8,
    ...Shadow,
  },
  topTabButton: {
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 9,
  },
  topTabButtonActive: {
    backgroundColor: '#FFFFFF',
  },
  topTabText: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 12,
    color: Brand.ink,
  },
  topTabTextActive: {
    color: Brand.greenText,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 24,
  },
  welcomeTitle: {
    fontFamily: Fonts.heading,
    fontSize: 28,
    lineHeight: 34,
    color: Brand.ink,
    paddingHorizontal: 6,
    maxWidth: 340,
  },
  welcomeSubtitle: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 14,
    color: Brand.ink,
    paddingHorizontal: 6,
    marginBottom: 12,
  },
  managerCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    overflow: 'hidden',
    marginHorizontal: -6,
    paddingHorizontal: 18,
    paddingVertical: 18,
    marginBottom: 20,
    shadowColor: '#064E2B',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  dashboardCard: {
    minHeight: 330,
    justifyContent: 'space-between',
  },
  teamHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  teamNameText: {
    fontFamily: Fonts.heading,
    fontSize: 18,
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
    marginVertical: 8,
    marginHorizontal: 4,
  },
  gwTitle: {
    fontFamily: Fonts.heading,
    textAlign: 'center',
    color: '#FFFFFF',
    fontSize: 15,
    marginBottom: 6,
  },
  deadlineText: {
    fontFamily: Fonts.bodyMedium,
    textAlign: 'center',
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 10,
    marginTop: -2,
    marginBottom: 8,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    marginBottom: 4,
  },
  statBox: {
    alignItems: 'center',
  },
  statValue: {
    fontFamily: Fonts.headingBold,
    fontSize: 42,
    lineHeight: 48,
    color: '#FFFFFF',
  },
  statValueBig: {
    fontFamily: Fonts.headingBold,
    fontSize: 56,
    lineHeight: 62,
    color: '#FFFFFF',
  },
  statLabel: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 13,
    color: '#FFFFFF',
  },
  statWithArrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  actionButton: {
    backgroundColor: '#0C5633',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingVertical: 10,
    alignItems: 'center',
    alignSelf: 'center',
    width: '72%',
    marginBottom: 10,
  },
  actionButtonText: {
    fontFamily: Fonts.bodyMedium,
    color: '#FFFFFF',
    fontSize: 13,
  },
  quickNavCard: {
    backgroundColor: '#E9F8EF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CBEBD7',
    paddingHorizontal: 14,
    paddingVertical: 20,
    marginHorizontal: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    ...Shadow,
  },
  quickNavLeft: {
    gap: 18,
  },
  quickNavText: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 16,
    color: '#1E3A28',
  },
  input: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
    color: '#FFFFFF',
    fontFamily: Fonts.bodyMedium,
    fontSize: 14,
    marginBottom: 10,
    textAlign: 'center',
  },
  errorText: {
    fontFamily: Fonts.bodySemi,
    color: '#FEE2E2',
    fontSize: 11,
    marginBottom: 8,
    textAlign: 'center',
  },
  searchInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: Brand.ink,
    fontFamily: Fonts.body,
    fontSize: 13,
    marginBottom: 8,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  pill: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  pillActive: {
    backgroundColor: '#FFFFFF',
  },
  pillText: {
    fontFamily: Fonts.bodySemi,
    color: '#FFFFFF',
    fontSize: 11,
  },
  pillTextActive: {
    color: Brand.greenText,
  },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    ...Shadow,
  },
  listTitle: {
    fontFamily: Fonts.bodySemi,
    fontSize: 13,
    color: Brand.ink,
  },
  listSubtitle: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: Brand.muted,
    marginTop: 1,
  },
  priceText: {
    fontFamily: Fonts.bodyBold,
    fontSize: 13,
    color: Brand.greenText,
  },
  rankBox: {
    alignItems: 'center',
    minWidth: 48,
  },
  rankValue: {
    fontFamily: Fonts.headingBold,
    fontSize: 20,
    color: Brand.greenText,
  },
  rankLabel: {
    fontFamily: Fonts.body,
    fontSize: 10,
    color: Brand.muted,
  },

  // Pick team
  pitchScreen: { flex: 1, backgroundColor: '#F1F5F3' },
  savedToolbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, gap: 8 },
  savedToolbarTitle: { flex: 1, alignItems: 'center' },
  savedGameweek: { fontFamily: Fonts.headingBold, fontSize: 17, color: Brand.ink },
  savedSubheading: { fontFamily: Fonts.body, fontSize: 11, color: Brand.muted, marginTop: 1 },
  savedEditButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: '#E3F5E9' },
  savedEditButtonDisabled: { backgroundColor: '#E8ECE9' },
  savedEditText: { fontFamily: Fonts.bodySemi, fontSize: 11, color: Brand.greenText },
  savedEditTextDisabled: { color: Brand.muted },
  savedContent: { paddingHorizontal: 14, paddingTop: 2, paddingBottom: 24 },
  pointsHero: { borderRadius: 18, paddingHorizontal: 17, paddingTop: 14, paddingBottom: 12, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', ...Shadow },
  pointsHeroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pointsHeroLabel: { color: 'rgba(255,255,255,0.82)', fontFamily: Fonts.bodyBold, fontSize: 10, letterSpacing: 1.1 },
  pointsHeroTotalRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 2 },
  pointsHeroTotal: { color: '#FFFFFF', fontFamily: Fonts.headingBold, fontSize: 42, lineHeight: 48 },
  pointsHeroUnit: { color: '#FFFFFF', fontFamily: Fonts.bodySemi, fontSize: 14 },
  pointsStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)' },
  pointsStatusLive: { backgroundColor: 'rgba(255,255,255,0.16)' },
  pointsStatusFinal: { backgroundColor: 'rgba(255,255,255,0.16)' },
  pointsStatusDot: { width: 7, height: 7, borderRadius: 4 },
  pointsStatusDotLive: { backgroundColor: '#F3C55B' },
  pointsStatusDotFinal: { backgroundColor: '#91E7B0' },
  pointsStatusText: { color: '#FFFFFF', fontFamily: Fonts.bodyBold, fontSize: 9, letterSpacing: 0.5 },
  pointsHeroDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.26)', marginTop: 9, marginBottom: 8 },
  pointsQuickStats: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  pointsQuickStat: { flex: 1, alignItems: 'center' },
  pointsQuickValue: { color: '#FFFFFF', fontFamily: Fonts.headingBold, fontSize: 18 },
  pointsQuickLabel: { color: 'rgba(255,255,255,0.78)', fontFamily: Fonts.bodyMedium, fontSize: 10, marginTop: 1 },
  pointsQuickSeparator: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.26)' },
  savedViewToggle: { flexDirection: 'row', gap: 6, padding: 4, backgroundColor: '#E7EEEA', borderRadius: 12, marginBottom: 11 },
  savedViewTab: { flex: 1, minHeight: 37, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 9 },
  savedViewTabActive: { backgroundColor: '#153E32', ...Shadow },
  savedViewTabText: { fontFamily: Fonts.bodySemi, fontSize: 12, color: Brand.inkSoft },
  savedViewTabTextActive: { color: '#FFFFFF' },
  savedPitch: { position: 'relative', height: 410, overflow: 'hidden', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  savedPitchRows: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'space-around', paddingVertical: 8 },
  playerPointsBadge: { position: 'absolute', top: -1, right: -3, minWidth: 21, height: 20, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3C55B', borderWidth: 1.5, borderColor: '#FFFFFF', elevation: 3 },
  playerPointsText: { fontFamily: Fonts.bodyBold, fontSize: 9, color: '#17372B' },
  savedSectionLabel: { fontFamily: Fonts.bodyBold, fontSize: 10, letterSpacing: 1, color: Brand.greenText, marginTop: 12, marginBottom: 7 },
  savedBench: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 3, paddingVertical: 10, borderRadius: 14, backgroundColor: '#E7BD6B', borderWidth: 1, borderColor: '#D9A748' },
  savedList: { padding: 10, borderRadius: 16, backgroundColor: '#E8F3EC', borderWidth: 1, borderColor: '#D3E7D9' },
  pointListRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 8, minHeight: 61, marginBottom: 6, borderRadius: 12, backgroundColor: '#FFFFFF', ...Shadow },
  pointListInfo: { flex: 1, minWidth: 0 },
  pointListName: { fontFamily: Fonts.bodySemi, fontSize: 12, color: Brand.ink },
  pointListMeta: { fontFamily: Fonts.body, fontSize: 10, color: Brand.muted, marginTop: 3 },
  pointListValue: { alignItems: 'center', justifyContent: 'center', minWidth: 39, height: 39, borderRadius: 12, backgroundColor: '#E3F5E9' },
  pointListPoints: { fontFamily: Fonts.headingBold, color: Brand.greenText, fontSize: 17, lineHeight: 20 },
  pointListPtsLabel: { fontFamily: Fonts.bodyBold, fontSize: 8, letterSpacing: 0.4, color: Brand.greenText },
  pointsHint: { fontFamily: Fonts.body, color: Brand.muted, textAlign: 'center', fontSize: 11, marginTop: 12, marginBottom: 8 },
  pitchToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 10,
    paddingHorizontal: 14,
    zIndex: 10,
  },
  lockedNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, backgroundColor: '#FFF2CE', borderWidth: 1, borderColor: '#E8D092' },
  lockedNoticeText: { flex: 1, fontFamily: Fonts.bodySemi, color: '#684E17', fontSize: 11 },
  squadProgress: { alignItems: 'center', minWidth: 124, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: '#183B31' },
  progressCount: { fontFamily: Fonts.bodyBold, color: '#FFFFFF', fontSize: 13 },
  progressBank: { fontFamily: Fonts.bodySemi, color: '#EBC96A', fontSize: 10, marginTop: 1 },
  backButton: {
    padding: 4,
  },
  formationSelect: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E5DA',
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 12,
    ...Shadow,
  },
  formationText: {
    fontFamily: Fonts.body,
    fontSize: 11,
    color: Brand.ink,
  },
  formationMenu: {
    position: 'absolute',
    top: 28,
    right: 0,
    left: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
    ...Shadow,
  },
  formationMenuItem: {
    fontFamily: Fonts.body,
    fontSize: 12,
    color: Brand.ink,
    paddingVertical: 4,
  },
  pitch: {
    flex: 1,
    minHeight: 300,
    maxHeight: 440,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  stripe: {
    flex: 1,
  },
  pitchLines: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    borderWidth: 2,
    borderColor: 'rgba(238,255,244,0.72)',
    borderTopWidth: 0,
    shadowColor: '#064E2B',
    shadowOpacity: 0.35,
    shadowRadius: 4,
  },
  penaltyBox: {
    position: 'absolute',
    top: 0,
    left: '22%',
    right: '22%',
    height: 64,
    borderWidth: 2,
    borderTopWidth: 0,
    borderColor: 'rgba(238,255,244,0.72)',
  },
  goalBox: {
    position: 'absolute',
    top: 0,
    left: '38%',
    right: '38%',
    height: 24,
    borderWidth: 2,
    borderTopWidth: 0,
    borderColor: 'rgba(238,255,244,0.72)',
  },
  halfLine: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(238,255,244,0.72)',
  },
  centerCircle: {
    position: 'absolute',
    bottom: -40,
    alignSelf: 'center',
    left: '50%',
    marginLeft: -40,
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: 'rgba(238,255,244,0.72)',
  },
  pitchRows: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'space-around',
    paddingVertical: 6,
  },
  pitchRow: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
  },
  slotWrap: {
    alignItems: 'center',
    width: 72,
  },
  slot: {
    width: 50,
    height: 48,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filledSlot: { width: 54, height: 54, borderRadius: 13, backgroundColor: 'rgba(246,255,249,0.18)', borderWidth: 1, borderColor: 'rgba(246,255,249,0.44)', shadowColor: '#073D28', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.22, shadowRadius: 5, elevation: 2 },
  emptyShirt: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: 0.88 },
  addBadge: { position: 'absolute', right: -3, bottom: 0, width: 19, height: 19, borderRadius: 10, backgroundColor: '#F4D578', borderWidth: 2, borderColor: 'rgba(10,89,52,0.85)', alignItems: 'center', justifyContent: 'center' },
  emptySlot: {
    width: 25,
    height: 30,
    borderRadius: 5,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotName: {
    fontFamily: Fonts.bodySemi,
    fontSize: 10,
    color: '#FFFFFF',
    backgroundColor: 'rgba(5,45,28,0.88)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    marginTop: 3,
    borderRadius: 7,
    maxWidth: 70,
  },
  slotOpponent: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 8,
    color: '#F1FFF5',
    backgroundColor: 'rgba(7,61,37,0.72)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
    borderRadius: 6,
    maxWidth: 70,
  },
  captainBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#F3C55B',
    color: '#17372B',
    fontFamily: Fonts.bodyBold,
    fontSize: 8,
    textAlign: 'center',
    lineHeight: 14,
    overflow: 'hidden',
  },
  viceBadge: { backgroundColor: '#D5E9F5', color: '#173B51' },
  benchEdge: {
    height: 8,
  },
  bench: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    paddingVertical: 12,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomWidth: 3,
    borderColor: 'rgba(103,65,16,0.28)',
  },
  builderFooter: { paddingHorizontal: 14, paddingTop: 9, paddingBottom: 10, gap: 7 },
  captainActions: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  roleButton: { minHeight: 34, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: '#D7E2DB', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  roleButtonActive: { backgroundColor: '#F4D578', borderColor: '#D8AA3C' },
  roleButtonText: { fontFamily: Fonts.bodySemi, color: '#203C31', fontSize: 11 },
  saveButton: { minHeight: 46, borderRadius: 14, backgroundColor: '#153E32', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9, ...Shadow },
  saveButtonText: { fontFamily: Fonts.bodyBold, fontSize: 14, color: '#FFFFFF' },
  disabledButton: { opacity: 0.6 },
  builderFeedback: { fontFamily: Fonts.bodySemi, textAlign: 'center', color: '#9B3434', fontSize: 11, paddingHorizontal: 6 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(8,24,17,0.58)', justifyContent: 'flex-end' },
  playerPicker: { maxHeight: '88%', minHeight: '55%', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#F5F8F6' },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  pickerTitle: { fontFamily: Fonts.headingBold, color: '#17372B', fontSize: 19 },
  pickerSubtitle: { fontFamily: Fonts.body, color: '#718078', fontSize: 12, marginTop: 3 },
  removePlayer: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 10, backgroundColor: '#FFF0ED', marginBottom: 8 },
  removePlayerText: { fontFamily: Fonts.bodySemi, color: '#A52D2D', fontSize: 12 },
  playerChoices: { flexGrow: 0 },
  playerChoice: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 9, marginBottom: 6, borderRadius: 13, borderWidth: 1, borderColor: '#E0E9E3', backgroundColor: '#FFFFFF' },
  playerChoiceDisabled: { opacity: 0.5 },
  limitText: { maxWidth: 68, fontFamily: Fonts.bodySemi, fontSize: 9, color: '#9B3434', textAlign: 'right' },
  emptyPool: { color: '#718078', textAlign: 'center', paddingVertical: 24, fontFamily: Fonts.body },
  pitchHint: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 12,
    color: Brand.inkSoft,
    textAlign: 'center',
    marginTop: 14,
    paddingHorizontal: 16,
  },
  turfContourOne: {
    position: 'absolute', width: 280, height: 280, borderRadius: 140,
    borderWidth: 1, borderColor: 'rgba(223,255,232,0.10)', top: -145, left: -90,
  },
  turfContourTwo: {
    position: 'absolute', width: 390, height: 390, borderRadius: 195,
    borderWidth: 1, borderColor: 'rgba(223,255,232,0.13)', bottom: -250, right: -100,
  },
  turfContourThree: {
    position: 'absolute', width: 210, height: 210, borderRadius: 105,
    borderWidth: 1, borderColor: 'rgba(223,255,232,0.11)', top: -118, left: -54,
  },
  turfContourFour: {
    position: 'absolute', width: 300, height: 300, borderRadius: 150,
    borderWidth: 1, borderColor: 'rgba(223,255,232,0.10)', bottom: -208, right: -55,
  },
  turfSheen: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(5,70,38,0.04)',
    borderRadius: 2,
  },
});
