import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TouchlineHeader } from '@/src/components/TouchlineHeader';
import { ScreenState } from '@/src/components/ScreenState';
import { Crest } from '@/src/components/Common';
import { api } from '@/src/lib/api/client';
import { useApi } from '@/src/lib/api/useApi';
import { ApiFixture, ApiPlayer, ApiTeam } from '@/src/lib/api/types';
import { buildTeamLookup, computeStandings } from '@/src/lib/football';
import { Brand, Fonts, Shadow } from '@/src/theme/design';
import { useAuth } from '@/src/lib/auth/AuthContext';
import { router } from 'expo-router';
import { SOCIAL_ENABLED } from '@/src/lib/social/api';

type Section = 'Players' | 'Teams' | 'Standings';
type Venue = 'Overall' | 'Home' | 'Away';
type PlayerView = 'Goals' | 'Assists' | 'Man of the Match';

async function loadStats() {
  const [fixtureData, teamData, playerData] = await Promise.all([api.getFixtures(), api.getTeams(), api.getPlayers()]);
  return { ...fixtureData, teams: teamData.teams, players: playerData.players };
}

export default function TableScreen() {
  const { width: windowWidth } = useWindowDimensions();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi(loadStats, []);
  const profile = useApi(() => user ? api.getMe() : Promise.resolve(null), [user?.id]);
  const [section, setSection] = useState<Section>('Standings');
  const [venue, setVenue] = useState<Venue>('Overall');
  const [playerView, setPlayerView] = useState<PlayerView>('Goals');
  const [expandedTeamId, setExpandedTeamId] = useState<number | null>(null);
  const [teamSearch, setTeamSearch] = useState('');
  const rankings = useApi(() => api.getPlayerRankings(), []);
  const standingsContentWidth = Math.max(480, windowWidth - 36 - 52 - 132 - 2);
  const clubColumnWidth = Math.round(standingsContentWidth * 0.34);
  const statColumnWidth = (standingsContentWidth - clubColumnWidth) / 7;
  const teams = data?.teams ?? [];
  const players = data?.players ?? [];
  const filteredTeams = teams.filter((team) => {
    const query = teamSearch.trim().toLocaleLowerCase();
    if (!query) return true;
    return team.name.toLocaleLowerCase().includes(query)
      || players.some((player) => player.teamId === team.id && player.name.toLocaleLowerCase().includes(query));
  });
  const fixtures = data?.fixtures ?? [];
  const standings = useMemo(() => {
    const scopedFixtures: ApiFixture[] = fixtures.map((fixture) => {
      if (venue === 'Home') return { ...fixture, awayTeamId: null, awayTeam: '' };
      if (venue === 'Away') return {
        ...fixture,
        homeTeamId: fixture.awayTeamId,
        homeTeam: fixture.awayTeam,
        homeScore: fixture.awayScore,
        awayTeamId: null,
        awayTeam: '',
        awayScore: fixture.homeScore,
      };
      return fixture;
    });
    return computeStandings(scopedFixtures, buildTeamLookup(teams)).filter((row) => row.team.length > 0);
  }, [fixtures, teams, venue]);
  const formByTeam = useMemo(() => {
    const result = new Map<number, Array<'W' | 'D' | 'L'>>();
    const completed = fixtures
      .filter((fixture) => fixture.status === 'Finished' && fixture.kickoffUtc && fixture.homeScore != null && fixture.awayScore != null)
      .sort((a, b) => Date.parse(a.kickoffUtc!) - Date.parse(b.kickoffUtc!));
    for (const fixture of completed) {
      if (fixture.homeTeamId != null) {
        const form = result.get(fixture.homeTeamId) ?? [];
        form.push(fixture.homeScore! > fixture.awayScore! ? 'W' : fixture.homeScore! < fixture.awayScore! ? 'L' : 'D');
        result.set(fixture.homeTeamId, form);
      }
      if (fixture.awayTeamId != null) {
        const form = result.get(fixture.awayTeamId) ?? [];
        form.push(fixture.awayScore! > fixture.homeScore! ? 'W' : fixture.awayScore! < fixture.homeScore! ? 'L' : 'D');
        result.set(fixture.awayTeamId, form);
      }
    }
    for (const [teamId, form] of result) result.set(teamId, form.slice(-5));
    return result;
  }, [fixtures]);

  return (
    <View style={styles.container}>
      <TouchlineHeader />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>PSL table</Text>
        <View style={styles.segment}>
          {(['Players', 'Teams', 'Standings'] as Section[]).map((item) => (
            <TouchableOpacity key={item} onPress={() => setSection(item)} style={[styles.segmentItem, section === item && styles.segmentActive]}>
              <Text style={[styles.segmentText, section === item && styles.segmentTextActive]}>{item}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {section === 'Standings' ? (
          <>
            <View style={styles.filters}>
              <Text style={styles.season}>{data?.season.name ?? 'Season'}</Text>
              {(['Overall', 'Home', 'Away'] as Venue[]).map((item) => (
                <TouchableOpacity key={item} onPress={() => setVenue(item)} style={[styles.filter, venue === item && styles.filterActive]}>
                  <Text style={[styles.filterText, venue === item && styles.filterTextActive]}>{item}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.zoneLegend}>
              <View style={styles.zoneLegendItem}><View style={[styles.zoneSwatch, styles.championsZone]} /><Text style={styles.zoneLegendText}>CAF Champions League · Top 2</Text></View>
              <View style={styles.zoneLegendItem}><View style={[styles.zoneSwatch, styles.relegationZone]} /><Text style={styles.zoneLegendText}>Relegation · 16th</Text></View>
            </View>
          </>
        ) : null}

        {section === 'Players' ? (
          <View style={styles.playerViews}>
            {(['Goals', 'Assists', 'Man of the Match'] as PlayerView[]).map((item) => (
              <TouchableOpacity key={item} onPress={() => setPlayerView(item)} style={[styles.playerView, playerView === item && styles.playerViewActive]}>
                <Text style={[styles.playerViewText, playerView === item && styles.playerViewTextActive]}>{item === 'Goals' ? 'Top scorers' : item === 'Assists' ? 'Assists' : item}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {loading && !data ? <ScreenState type="loading" light message="Loading football data..." /> : error ? (
          <ScreenState type="error" light message={error.message} onRetry={reload} />
        ) : section === 'Standings' ? (
          <View style={styles.table}>
              <View style={styles.standingsTable}>
              <ScrollView horizontal showsHorizontalScrollIndicator nestedScrollEnabled style={styles.statsScroller}>
                <View style={{ width: standingsContentWidth }}>
                  <View style={[styles.tableHead, { width: standingsContentWidth }]}>
                    <Text style={[styles.headText, { width: clubColumnWidth }]}>Club</Text>
                    {(['P', 'W', 'D', 'L', 'GF', 'GA', 'GD'] as const).map((label) => <Text key={label} style={[styles.headText, { width: statColumnWidth, textAlign: 'center' }]}>{label}</Text>)}
                  </View>
                  {standings.map((row) => {
                    const favourite = row.teamId != null && row.teamId === profile.data?.favouriteClubId;
                    return (
                      <View key={row.teamId ?? row.team} style={[styles.tableRow, { width: standingsContentWidth }, favourite && styles.tableRowFavourite, row.position <= 2 && styles.championsZone, row.position === 16 && styles.relegationZone]}>
                        <View style={[styles.clubColumnContent, { width: clubColumnWidth }]}>
                          <Text style={styles.position}>{row.position}</Text>
                          <Crest name={row.team} url={row.crestUrl} size={24} />
                          {SOCIAL_ENABLED && row.teamId != null ? (
                            // Fan Zone on: the club name opens the team's thread.
                            <TouchableOpacity
                              style={{ flexShrink: 1 }}
                              accessibilityLabel={`Discuss ${row.team}`}
                              onPress={() => router.push({ pathname: '/social/thread', params: { teamId: String(row.teamId) } })}
                            >
                              <Text style={[styles.clubName, { textDecorationLine: 'underline' }]} numberOfLines={1}>{row.team}</Text>
                            </TouchableOpacity>
                          ) : (
                            <Text style={styles.clubName} numberOfLines={1}>{row.team}</Text>
                          )}
                          {favourite ? <Ionicons name="star" size={13} color="#C59425" /> : null}
                        </View>
                        {[row.played, row.won, row.drawn, row.lost, row.goalsFor, row.goalsAgainst, row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference].map((value, index) => (
                          <Text key={index} style={[styles.statValue, { width: statColumnWidth }]}>{value}</Text>
                        ))}
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
              <View style={styles.fixedPoints}>
                <View style={[styles.tableHead, styles.fixedPointsHead]}><Text style={[styles.headText, styles.pointsColumn]}>Pts</Text></View>
                {standings.map((row) => {
                  const favourite = row.teamId != null && row.teamId === profile.data?.favouriteClubId;
                  return <View key={row.teamId ?? row.team} style={[styles.fixedPointsRow, favourite && styles.tableRowFavourite]}><Text style={styles.pointsValue}>{row.points}</Text></View>;
                })}
              </View>
              <View style={styles.fixedForm}>
                <View style={[styles.tableHead, styles.fixedFormHead]}><Text style={[styles.headText, styles.formColumn]}>Last 5</Text></View>
                {standings.map((row) => {
                  const favourite = row.teamId != null && row.teamId === profile.data?.favouriteClubId;
                  return <View key={row.teamId ?? row.team} style={[styles.fixedFormRow, favourite && styles.tableRowFavourite]}><TeamForm form={row.teamId == null ? [] : formByTeam.get(row.teamId) ?? []} /></View>;
                })}
              </View>
            </View>
          </View>
        ) : section === 'Teams' ? (
          teams.length ? (
            <>
              <View style={styles.teamSearch}>
                <Ionicons name="search" size={18} color={Brand.muted} />
                <TextInput
                  value={teamSearch}
                  onChangeText={setTeamSearch}
                  placeholder="Search a team or player"
                  placeholderTextColor={Brand.muted}
                  autoCapitalize="none"
                  returnKeyType="search"
                  accessibilityLabel="Search teams and players"
                  style={styles.teamSearchInput}
                />
                {teamSearch.length ? <TouchableOpacity accessibilityLabel="Clear search" onPress={() => setTeamSearch('')}><Ionicons name="close-circle" size={18} color={Brand.muted} /></TouchableOpacity> : null}
              </View>
              <Text style={styles.teamFormHeading}>SEASON FORM <Text style={styles.teamFormHint}>· last 5 matches</Text></Text>
              {filteredTeams.map((team: ApiTeam) => (
                <TeamRow
                  key={team.id}
                  team={team}
                  form={formByTeam.get(team.id) ?? []}
                  players={players.filter((player) => player.teamId === team.id && player.team)}
                  expanded={expandedTeamId === team.id}
                  onPress={() => setExpandedTeamId((current) => current === team.id ? null : team.id)}
                />
              ))}
              {!filteredTeams.length ? <ScreenState type="empty" light message="No team or player matches that search." /> : null}
            </>
          ) : <ScreenState type="empty" light message="No teams are available." />
        ) : playerView === 'Man of the Match' ? (
          <ScreenState type="empty" light message="Man of the Match data is not available in the football database yet." />
        ) : rankings.loading && !rankings.data ? (
          <ScreenState type="loading" light message="Loading player rankings..." />
        ) : rankings.error ? (
          <ScreenState type="error" light message={rankings.error.message} onRetry={rankings.reload} />
        ) : (
          <>
            <Text style={styles.leaderboardSeason}>{rankings.data?.season.name ?? 'Current season'} · Completed matches</Text>
            {(playerView === 'Goals' ? rankings.data?.rankings.goals : rankings.data?.rankings.assists)?.length ?
              (playerView === 'Goals' ? rankings.data!.rankings.goals : rankings.data!.rankings.assists).map((row) => (
                <View key={row.playerId} style={styles.leaderRow}>
                  <Text style={styles.leaderRank}>{row.rank}</Text>
                  <Crest name={row.club} url={row.clubId == null ? null : teams.find((team) => team.id === row.clubId)?.crestUrl ?? null} size={30} />
                  <View style={styles.leaderPlayer}>
                    <Text style={styles.leaderName} numberOfLines={1}>{row.player}</Text>
                    <Text style={styles.subText}>{row.club ?? 'Club unavailable'}{row.jerseyNumber != null ? ` · #${row.jerseyNumber}` : ''}</Text>
                  </View>
                  <View style={styles.leaderTotal}><Text style={styles.leaderTotalValue}>{row.total}</Text><Text style={styles.leaderTotalLabel}>{playerView === 'Goals' ? 'GOALS' : 'ASSISTS'}</Text></View>
                </View>
              )) : <ScreenState type="empty" light message={`No ${playerView === 'Goals' ? 'goalscorers' : 'assists'} are recorded for this season yet.`} />}
          </>
        )}
        <Text style={styles.footnote}>Data from the Touchline football database. Standings and player rankings use completed matches. Season form is shown under Teams.</Text>
      </ScrollView>
    </View>
  );
}

function TeamRow({ team, form, players, expanded, onPress }: { team: ApiTeam; form: Array<'W' | 'D' | 'L'>; players: ApiPlayer[]; expanded: boolean; onPress: () => void }) {
  return (
    <View style={styles.teamCard}>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded }} onPress={onPress} style={styles.teamCardHeader}>
        <Crest name={team.name} url={team.crestUrl} size={28} />
        <View style={styles.teamRowInfo}>
          <Text style={styles.listName} numberOfLines={1}>{team.name}</Text>
          <TeamForm form={form} />
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={Brand.muted} />
      </TouchableOpacity>
      {expanded ? (
        <View style={styles.squadList}>
          <Text style={styles.squadHeading}>SQUAD <Text style={styles.teamFormHint}>· {players.length} players</Text></Text>
          {players.length ? players.map((player) => <PlayerRow key={player.id} player={player} />) : <Text style={styles.noSquad}>No player squad data is available for this club yet.</Text>}
        </View>
      ) : null}
    </View>
  );
}

function TeamForm({ form }: { form: Array<'W' | 'D' | 'L'> }) {
  const slots: Array<'W' | 'D' | 'L' | null> = [...Array(Math.max(0, 5 - form.length)).fill(null), ...form.slice(-5)];
  return (
    <View accessibilityLabel={`Last five results, oldest first: ${form.length ? form.join(', ') : 'no completed matches'}`} style={styles.formRow}>
      {slots.map((result, index) => (
        <View key={`${result ?? 'empty'}-${index}`} style={[
          styles.formDot,
          result === 'W' ? styles.formWin : result === 'D' ? styles.formDraw : result === 'L' ? styles.formLoss : styles.formPending,
          index === slots.length - 1 && form.length > 0 && styles.formLatest,
        ]}>
          <Ionicons name={result === 'W' ? 'checkmark' : result === 'L' ? 'close' : result === 'D' ? 'remove' : 'remove'} size={13} color="#FFFFFF" />
        </View>
      ))}
    </View>
  );
}

function PlayerRow({ player }: { player: ApiPlayer }) {
  return <View style={styles.listRow}><Crest name={player.team} url={player.teamCrest} size={28} /><View style={styles.playerInfo}><Text style={styles.listName}>{player.name}</Text><Text style={styles.subText}>{player.position === 'ATT' ? 'FWD' : player.position} · {player.team}</Text></View><Text style={styles.price}>{`R${player.price.toFixed(1)}m`}</Text></View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 30 },
  title: { fontFamily: Fonts.headingBold, fontSize: 34, color: Brand.ink, marginBottom: 18 },
  segment: { flexDirection: 'row', borderWidth: 1, borderColor: Brand.line, borderRadius: 12, overflow: 'hidden', marginBottom: 18 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  segmentActive: { backgroundColor: '#9EF2C0', borderRadius: 10 },
  segmentText: { fontFamily: Fonts.bodySemi, fontSize: 14, color: Brand.ink },
  segmentTextActive: { color: '#101A14' },
  playerViews: { flexDirection: 'row', gap: 6, marginBottom: 14, flexWrap: 'wrap' },
  playerView: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, backgroundColor: '#EDF1EF' },
  playerViewActive: { backgroundColor: '#173E32' },
  playerViewText: { fontFamily: Fonts.bodyMedium, fontSize: 12, color: '#43584C' },
  playerViewTextActive: { color: '#FFFFFF', fontFamily: Fonts.bodyBold },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 14, flexWrap: 'wrap' },
  zoneLegend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginTop: -4, marginBottom: 10 },
  zoneLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  zoneSwatch: { width: 5, height: 17, borderRadius: 3 },
  zoneLegendText: { fontFamily: Fonts.bodyMedium, color: Brand.inkSoft, fontSize: 11 },
  season: { backgroundColor: '#F0F2F3', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, color: Brand.ink, fontFamily: Fonts.bodyMedium, marginRight: 2 },
  filter: { backgroundColor: '#F0F2F3', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10 },
  filterActive: { backgroundColor: '#9EF2C0' },
  filterText: { fontFamily: Fonts.bodyMedium, fontSize: 13, color: Brand.ink },
  filterTextActive: { fontFamily: Fonts.bodyBold },
  table: { width: '100%', borderWidth: 1, borderColor: Brand.line, borderRadius: 14, overflow: 'hidden', ...Shadow },
  standingsTable: { width: '100%', flexDirection: 'row' },
  statsScroller: { flex: 1 },
  tableHead: { height: 46, backgroundColor: '#F5F6F7', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderBottomWidth: 1, borderColor: Brand.line },
  headText: { fontFamily: Fonts.bodySemi, color: Brand.inkSoft, fontSize: 12 },
  clubColumnContent: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 2 },
  statValue: { textAlign: 'center', fontFamily: Fonts.bodyMedium, color: Brand.ink, fontSize: 12 },
  fixedPoints: { width: 52, borderLeftWidth: 1, borderColor: Brand.line, backgroundColor: '#FFFFFF' },
  fixedPointsHead: { justifyContent: 'center', backgroundColor: '#F0F6F2' },
  pointsColumn: { width: 40, textAlign: 'center', color: Brand.greenText },
  fixedPointsRow: { height: 58, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1, borderColor: '#E7E9EA' },
  fixedForm: { width: 132, borderLeftWidth: 1, borderColor: Brand.line, backgroundColor: '#FFFFFF' },
  fixedFormHead: { justifyContent: 'center', paddingHorizontal: 4, backgroundColor: '#F5F6F7' },
  formColumn: { width: '100%', textAlign: 'center' },
  fixedFormRow: { height: 58, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1, borderColor: '#E7E9EA', paddingHorizontal: 3 },
  pointsValue: { fontFamily: Fonts.bodyBold, color: '#087C3A', fontSize: 13 },
  teamFormHeading: { fontFamily: Fonts.bodyBold, fontSize: 11, letterSpacing: 1, color: Brand.greenText, marginBottom: 10 },
  teamFormHint: { fontFamily: Fonts.body, letterSpacing: 0, color: Brand.muted },
  teamSearch: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, borderWidth: 1, borderColor: Brand.line, borderRadius: 12, backgroundColor: '#FFFFFF', marginBottom: 16 },
  teamSearchInput: { flex: 1, minWidth: 0, paddingVertical: 10, fontFamily: Fonts.body, color: Brand.ink, fontSize: 14 },
  tableRow: { height: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderBottomWidth: 1, borderColor: '#E7E9EA' },
  tableRowFavourite: { backgroundColor: '#FFF6DF', borderLeftWidth: 4, borderLeftColor: '#D4A338' },
  championsZone: { borderLeftWidth: 5, borderLeftColor: '#2782E8' },
  relegationZone: { borderLeftWidth: 5, borderLeftColor: '#F07A1A' },
  position: { width: 18, fontFamily: Fonts.body, color: Brand.ink },
  clubName: { flex: 1, minWidth: 0, fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 12 },
  teamCard: { borderWidth: 1, borderColor: Brand.line, borderRadius: 14, backgroundColor: '#FFFFFF', marginBottom: 9, overflow: 'hidden', ...Shadow },
  teamCardHeader: { minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 12 },
  teamRowInfo: { flex: 1, minWidth: 0 },
  squadList: { paddingHorizontal: 12, paddingTop: 11, paddingBottom: 4, backgroundColor: '#F7FAF8', borderTopWidth: 1, borderColor: Brand.line },
  squadHeading: { fontFamily: Fonts.bodyBold, fontSize: 11, letterSpacing: 1, color: Brand.greenText, marginBottom: 9 },
  noSquad: { fontFamily: Fonts.body, fontSize: 12, color: Brand.muted, marginBottom: 12 },
  formRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7, minHeight: 22 },
  formDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  formWin: { backgroundColor: '#27A957' },
  formDraw: { backgroundColor: '#8E8F99' },
  formLoss: { backgroundColor: '#ED493F' },
  formPending: { backgroundColor: '#B6B5BE' },
  formLatest: { borderWidth: 1.5, borderColor: '#FFFFFF', width: 23, height: 23, marginHorizontal: -1.5, elevation: 2 },
  points: { color: '#087C3A', fontFamily: Fonts.bodyBold },
  leaderboardSeason: { fontFamily: Fonts.bodyMedium, color: Brand.muted, fontSize: 12, marginBottom: 10 },
  leaderRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: Brand.line, borderRadius: 12, marginBottom: 8, backgroundColor: '#FFFFFF', ...Shadow },
  leaderRank: { width: 20, textAlign: 'center', fontFamily: Fonts.bodyBold, color: Brand.greenText, fontSize: 15 },
  leaderPlayer: { flex: 1 },
  leaderName: { fontFamily: Fonts.bodySemi, fontSize: 14, color: Brand.ink },
  leaderTotal: { minWidth: 46, alignItems: 'center', paddingVertical: 5, borderRadius: 10, backgroundColor: '#E5F8EC' },
  leaderTotalValue: { fontFamily: Fonts.headingBold, color: Brand.greenText, fontSize: 17 },
  leaderTotalLabel: { fontFamily: Fonts.bodyBold, color: Brand.greenText, fontSize: 8, letterSpacing: 0.5 },
  listRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: Brand.line, borderRadius: 12, marginBottom: 8, backgroundColor: '#FFFFFF' },
  listName: { flex: 1, fontFamily: Fonts.bodySemi, fontSize: 14, color: Brand.ink },
  playerInfo: { flex: 1 },
  subText: { fontFamily: Fonts.body, color: Brand.muted, fontSize: 12, marginTop: 2 },
  price: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 13 },
  footnote: { fontFamily: Fonts.body, color: Brand.muted, fontSize: 11, marginTop: 14 },
});
