import React, { useState } from 'react';
import { Alert, Image, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { TouchlineHeader } from '@/src/components/TouchlineHeader';
import { Crest } from '@/src/components/Common';
import { api, ApiError } from '@/src/lib/api/client';
import { useApi } from '@/src/lib/api/useApi';
import { useAuth } from '@/src/lib/auth/AuthContext';
import { Snapshot, ApiFixture } from '@/src/lib/api/types';
import { formatDayHeader, formatKickoffTime } from '@/src/lib/football';
import { Brand, Fonts, Shadow } from '@/src/theme/design';
import NewsFeedAd from '@/src/components/NewsFeedAd';

export default function DashboardScreen() {
  const { user } = useAuth();
  const [newsTab, setNewsTab] = useState<'all' | 'club'>('all');
  const snapshot = useApi<Snapshot | null>(async () => {
    if (!user) return null;
    try {
      return await api.getSnapshot();
    } catch (error) {
      // A manager without a fantasy team is an onboarding state, not an API failure.
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }, [user?.id]);
  const profile = useApi(() => user ? api.getMe() : Promise.resolve(null), [user?.id]);
  const clubs = useApi(() => api.getTeams().then((result) => result.teams), []);
  const fixtures = useApi(() => api.getFixtures(), []);
  const news = useApi(() => api.getNews({ limit: 3 }), []);
  const favouriteClubId = profile.data?.favouriteClubId ?? null;
  const favouriteClubName = clubs.data?.find((club) => club.id === favouriteClubId)?.name;
  const clubNews = useApi(
    () => favouriteClubId ? api.getClubNews(favouriteClubId) : Promise.resolve({ articles: [] }),
    [favouriteClubId],
  );
  const displayedStories = newsTab === 'club' ? clubNews.data?.articles ?? [] : news.data?.articles ?? [];
  const newsLoading = newsTab === 'club' ? clubNews.loading : news.loading;
  const newsError = newsTab === 'club' ? clubNews.error : news.error;
  const upcoming = fixtures.data?.fixtures.find((f) => f.status === 'Live' || (f.kickoffUtc && Date.parse(f.kickoffUtc) >= Date.now()));

  return (
    <View style={styles.container}>
      <TouchlineHeader />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Dashboard</Text>
        {snapshot.loading && user ? <View style={styles.hero}><Text style={styles.heroLabel}>Loading your team…</Text></View> : null}
        {!user ? (
          <TouchableOpacity style={styles.emptyHero} onPress={() => router.push('/modal')}>
            <Text style={styles.heroTitle}>Welcome to Touchline</Text>
            <Text style={styles.heroCopy}>Sign in to create your fantasy team and track your season.</Text>
            <Text style={styles.heroCta}>Sign in  ›</Text>
          </TouchableOpacity>
        ) : snapshot.error ? (
          <View style={styles.dataIssue}><Text style={styles.issueTitle}>Your team could not load</Text><Text style={styles.issueText}>{snapshot.error.message}</Text><TouchableOpacity onPress={snapshot.reload}><Text style={styles.heroCta}>Try again</Text></TouchableOpacity></View>
        ) : snapshot.data ? (
          <TouchableOpacity style={styles.hero} onPress={() => router.push('/squad')}>
            <LinearGradient colors={['#147849', '#105F3A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View pointerEvents="none" style={styles.pitchMarkings}>
              <View style={styles.pitchHalfLine} />
              <View style={styles.pitchCenterCircle} />
              <View style={styles.pitchPenaltyBox} />
              <View style={styles.pitchGoalBox} />
            </View>
            <Text style={styles.heroLabel}>{snapshot.data.squad?.gameweek.name ?? snapshot.data.team.nextGameweek?.name ?? 'Your fantasy team'}</Text>
            <Text style={styles.heroTitle}>{snapshot.data.team.name}</Text>
            <Text style={styles.heroLink}>View your squad  ›</Text>
            {snapshot.data.deadline ? (
              <View style={styles.heroDeadline}>
                <Ionicons name="time-outline" size={15} color="#C8F7D8" />
                <Text style={styles.heroDeadlineText}>
                  Next deadline · {new Date(snapshot.data.deadline).toLocaleString('en-ZA', {
                    weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Johannesburg',
                  })} SAST
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        ) : null}

        {snapshot.data?.latestPoints ? (
          <View style={styles.statsRow}>
            <StatCard label="GW points" value={String(snapshot.data.latestPoints.total)} />
            <StatCard label="Overall rank" value={String(snapshot.data.leagues.find((l) => l.isOverall)?.myRank ?? '—')} />
          </View>
        ) : null}

        <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>Live football</Text><TouchableOpacity onPress={() => router.push('/live')}><Text style={styles.link}>Matches ›</Text></TouchableOpacity></View>
        {fixtures.loading ? <Text style={styles.muted}>Loading match data…</Text> : fixtures.error ? <Text style={styles.muted}>Match information is temporarily unavailable.</Text> : upcoming ? <FixtureCard fixture={upcoming} /> : <Text style={styles.muted}>No upcoming matches are listed.</Text>}

        <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>Newsroom</Text></View>
        <View style={styles.newsTabs}>
          <TouchableOpacity style={[styles.newsTab, newsTab === 'all' && styles.newsTabActive]} onPress={() => setNewsTab('all')}>
            <Text style={[styles.newsTabText, newsTab === 'all' && styles.newsTabTextActive]}>Latest</Text>
          </TouchableOpacity>
          {favouriteClubId ? (
            <TouchableOpacity style={[styles.newsTab, newsTab === 'club' && styles.newsTabClubActive]} onPress={() => setNewsTab('club')}>
              <Ionicons name="shield-checkmark" size={15} color={newsTab === 'club' ? '#FFFFFF' : '#145A37'} />
              <Text numberOfLines={1} style={[styles.newsTabText, newsTab === 'club' && styles.newsTabTextActive]}>{favouriteClubName ?? 'My club'}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {newsLoading ? <Text style={styles.muted}>Loading news…</Text> : newsError ? <Text style={styles.muted}>{newsTab === 'club' ? 'Team news is temporarily unavailable.' : 'News is temporarily unavailable.'}</Text> : displayedStories.map((article, index) => (
          <React.Fragment key={article.id}>
            <TouchableOpacity style={styles.story} onPress={() => Linking.openURL(article.url)}>
              {article.imageUrl ? <Image source={{ uri: article.imageUrl }} style={styles.storyImage} /> : <View style={styles.storyImageFallback}><Ionicons name="newspaper-outline" size={24} color={Brand.greenText} /></View>}
              <View style={styles.storyText}><Text style={styles.storySource}>{article.source}</Text><Text style={styles.storyTitle} numberOfLines={2}>{article.title}</Text></View>
              <Ionicons name="chevron-forward" size={18} color={Brand.muted} />
            </TouchableOpacity>
            {index === 1 ? <NewsFeedAd /> : null}
          </React.Fragment>
        ))}
        {!newsLoading && !newsError && displayedStories.length === 0 ? <Text style={styles.muted}>{newsTab === 'club' ? `No ${favouriteClubName ?? 'club'} stories are available right now.` : 'No stories are available right now.'}</Text> : null}
        <TouchableOpacity style={styles.tableLink} onPress={() => router.push('/table')}><Text style={styles.tableLinkText}>View PSL stats and standings</Text><Ionicons name="arrow-forward" size={18} color={Brand.greenText} /></TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return <View style={styles.statCard}><Text style={styles.muted}>{label}</Text><Text style={styles.statValue}>{value}</Text></View>;
}

function FixtureCard({ fixture }: { fixture: ApiFixture }) {
  const started = fixture.status === 'Live' || fixture.status === 'Finished';
  const time = fixture.kickoffUtc ? `${formatDayHeader(fixture.kickoffUtc)} · ${formatKickoffTime(fixture.kickoffUtc)}` : 'Kickoff TBC';
  return <View style={styles.fixtureCard}><Crest name={fixture.homeTeam} size={28} /><View style={styles.fixtureNames}><Text style={styles.fixtureTitle} numberOfLines={1}>{fixture.homeTeam}  {started ? `${fixture.homeScore ?? 0} – ${fixture.awayScore ?? 0}` : 'vs'}  {fixture.awayTeam}</Text><Text style={styles.muted}>{fixture.status === 'Live' ? 'Live now' : fixture.status === 'Finished' ? 'Full time' : time}</Text></View><Crest name={fixture.awayTeam} size={28} /></View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 30 },
  pageTitle: { fontFamily: Fonts.headingBold, fontSize: 34, lineHeight: 40, color: Brand.ink, marginBottom: 16 },
  hero: { minHeight: 205, borderRadius: 18, padding: 20, backgroundColor: '#116B3C', justifyContent: 'flex-end', marginBottom: 12, overflow: 'hidden', ...Shadow },
  pitchMarkings: { ...StyleSheet.absoluteFill, opacity: 0.25 },
  pitchHalfLine: { position: 'absolute', top: 0, bottom: 0, right: '30%', width: 1, backgroundColor: '#D9F8E4' },
  pitchCenterCircle: { position: 'absolute', width: 76, height: 76, borderRadius: 38, borderWidth: 1, borderColor: '#D9F8E4', right: '30%', top: '50%', marginTop: -38, marginRight: -38 },
  pitchPenaltyBox: { position: 'absolute', width: 62, height: 112, borderWidth: 1, borderColor: '#D9F8E4', borderRightWidth: 0, right: 0, top: '50%', marginTop: -56 },
  pitchGoalBox: { position: 'absolute', width: 30, height: 68, borderWidth: 1, borderColor: '#D9F8E4', borderRightWidth: 0, right: 0, top: '50%', marginTop: -34 },
  emptyHero: { minHeight: 170, borderRadius: 18, padding: 20, backgroundColor: '#E9F7EE', justifyContent: 'center', marginBottom: 12, ...Shadow },
  heroLabel: { color: '#B8F0CB', fontFamily: Fonts.bodySemi, fontSize: 13, marginBottom: 8 },
  heroTitle: { color: '#FFFFFF', fontFamily: Fonts.headingBold, fontSize: 28 },
  heroCopy: { color: '#42554A', fontFamily: Fonts.body, fontSize: 14, marginTop: 6, maxWidth: 270 },
  heroCta: { color: '#087C3A', fontFamily: Fonts.bodyBold, fontSize: 15, marginTop: 12 },
  heroLink: { color: '#C8F7D8', fontFamily: Fonts.bodySemi, marginTop: 8 },
  dataIssue: { padding: 18, borderRadius: 14, backgroundColor: '#FFF8E8', borderColor: '#F0DDB0', borderWidth: 1, marginBottom: 12 },
  issueTitle: { fontFamily: Fonts.bodyBold, fontSize: 16, color: Brand.ink },
  issueText: { fontFamily: Fonts.body, fontSize: 13, color: Brand.inkSoft, marginTop: 6 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statCard: { flex: 1, minHeight: 82, borderWidth: 1, borderColor: '#DDE4E0', backgroundColor: '#F7F9F8', borderRadius: 14, padding: 14 },
  statValue: { fontFamily: Fonts.headingBold, color: Brand.ink, fontSize: 25, marginTop: 4 },
  heroDeadline: { flexDirection: 'row', gap: 7, alignItems: 'center', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderColor: 'rgba(220,255,231,0.3)' },
  heroDeadlineText: { color: '#D9F8E4', fontFamily: Fonts.bodySemi, fontSize: 12 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 10 },
  sectionTitle: { fontFamily: Fonts.headingBold, fontSize: 21, color: Brand.ink },
  link: { fontFamily: Fonts.bodySemi, color: Brand.greenText, fontSize: 14 },
  muted: { fontFamily: Fonts.body, color: '#68736D', fontSize: 13 },
  fixtureCard: { minHeight: 70, borderWidth: 1, borderColor: Brand.line, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  fixtureNames: { flex: 1 },
  fixtureTitle: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 14 },
  story: { minHeight: 100, flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 10, borderBottomWidth: 1, borderColor: '#E8ECE9' },
  storyImage: { width: 84, height: 84, borderRadius: 12, backgroundColor: '#E6F5EB' },
  storyImageFallback: { width: 84, height: 84, borderRadius: 12, backgroundColor: '#E6F5EB', alignItems: 'center', justifyContent: 'center' },
  storyText: { flex: 1 },
  storySource: { fontFamily: Fonts.bodyMedium, color: Brand.greenText, fontSize: 11 },
  storyTitle: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 14, lineHeight: 20, marginTop: 4 },
  newsTabs: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  newsTab: { minHeight: 38, maxWidth: '70%', paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: '#D7E4DC', backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  newsTabActive: { backgroundColor: '#153E32', borderColor: '#153E32' },
  newsTabClubActive: { backgroundColor: '#16834B', borderColor: '#16834B' },
  newsTabText: { fontFamily: Fonts.bodySemi, color: '#426052', fontSize: 12 },
  newsTabTextActive: { color: '#FFFFFF' },
  tableLink: { marginTop: 18, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderColor: '#E8ECE9' },
  tableLinkText: { fontFamily: Fonts.bodySemi, color: Brand.greenText, fontSize: 14 },
});
