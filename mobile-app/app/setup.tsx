import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Crest } from '@/src/components/Common';
import { ScreenState } from '@/src/components/ScreenState';
import { api } from '@/src/lib/api/client';
import { useApi } from '@/src/lib/api/useApi';
import { useAuth } from '@/src/lib/auth/AuthContext';
import { supabase } from '@/src/lib/auth/supabaseClient';
import { ApiPlayer, ApiTeam } from '@/src/lib/api/types';
import { Brand, Fonts, Shadow } from '@/src/theme/design';

export default function SetupScreen() {
  const { user } = useAuth();
  const profile = useApi(() => user ? api.getMe() : Promise.resolve(null), [user?.id]);
  const clubs = useApi(() => api.getTeams().then((result) => result.teams), []);
  const players = useApi(() => api.getPlayers().then((result) => result.players), []);
  const [primaryId, setPrimaryId] = useState<number | null>(null);
  const [secondaryId, setSecondaryId] = useState<number | null>(null);
  const [playerId, setPlayerId] = useState<number | null>(null);
  const [playerSearch, setPlayerSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile.data) return;
    setPrimaryId((value) => value ?? profile.data?.favouriteClubId ?? null);
    const preferences = user?.user_metadata?.touchlinePreferences as { secondaryClubId?: number; favouritePlayerId?: number | null } | undefined;
    setSecondaryId((value) => value ?? preferences?.secondaryClubId ?? null);
    setPlayerId((value) => value ?? preferences?.favouritePlayerId ?? null);
  }, [profile.data, user?.id]);

  const matchingPlayers = useMemo(() => {
    const query = playerSearch.trim().toLocaleLowerCase();
    if (!query) return [];
    return (players.data ?? []).filter((player) =>
      player.name.toLocaleLowerCase().includes(query) || (player.team ?? '').toLocaleLowerCase().includes(query)
    ).slice(0, 8);
  }, [playerSearch, players.data]);

  const save = async () => {
    if (!primaryId || !secondaryId) {
      setError('Choose your team and a second team to continue.');
      return;
    }
    if (primaryId === secondaryId) {
      setError('Choose two different clubs.');
      return;
    }
    if (!user) {
      router.replace('/modal');
      return;
    }

    setSaving(true);
    setError('');
    try {
      if (supabase) {
        const { error: preferencesError } = await supabase.auth.updateUser({
          data: {
            touchlinePreferences: {
              secondaryClubId: secondaryId,
              favouritePlayerId: playerId,
            },
          },
        });
        if (preferencesError) throw preferencesError;
      }
      await api.updateMe({ favouriteClubId: primaryId });
      router.replace('/(tabs)');
    } catch (e) {
      setError((e as Error).message || 'Your setup could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <View style={styles.brandMark}><Ionicons name="football" size={20} color="#FFFFFF" /></View>
        <Text style={styles.brand}>TOUCHLINE <Text style={styles.brandAccent}>SA</Text></Text>
        <View style={styles.stepPill}><Text style={styles.stepText}>SETUP · 1/1</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.kicker}>MAKE IT YOURS</Text>
          <Text style={styles.title}>Who do you back?</Text>
          <Text style={styles.subtitle}>Choose your PSL loyalties. We’ll bring your club’s stories closer to the top.</Text>
          <View style={styles.heroRule}><View style={styles.heroRuleGold} /></View>
        </View>

        {clubs.loading && !clubs.data ? <ScreenState type="loading" light message="Loading PSL clubs…" /> : clubs.error ? (
          <ScreenState type="error" light message={clubs.error.message} onRetry={clubs.reload} />
        ) : (
          <>
            <ClubChooser title="YOUR CLUB" subtitle="The team you support most" clubs={clubs.data ?? []} selected={primaryId} onSelect={setPrimaryId} />
            <ClubChooser title="YOUR SECOND CLUB" subtitle="A second side you like" clubs={clubs.data ?? []} selected={secondaryId} onSelect={setSecondaryId} />

            <View style={styles.sectionCard}>
              <View style={styles.sectionHeading}>
                <View style={styles.sectionNumber}><Text style={styles.sectionNumberText}>03</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>Favourite player <Text style={styles.optional}>OPTIONAL</Text></Text>
                  <Text style={styles.sectionSubtitle}>Pick a PSL player to follow</Text>
                </View>
                {playerId ? <TouchableOpacity onPress={() => setPlayerId(null)}><Text style={styles.clearText}>Clear</Text></TouchableOpacity> : null}
              </View>
              <TextInput
                style={styles.search}
                placeholder="Search player or club"
                placeholderTextColor="#718078"
                value={playerSearch}
                onChangeText={setPlayerSearch}
              />
              {playerId ? (
                <View style={styles.selectedPlayer}><Ionicons name="star" size={16} color="#D4A52C" /><Text style={styles.selectedPlayerText}>{players.data?.find((player) => player.id === playerId)?.name ?? 'Favourite player selected'}</Text></View>
              ) : null}
              {matchingPlayers.map((player) => <PlayerChoice key={player.id} player={player} selected={player.id === playerId} onPress={() => { setPlayerId(player.id); setPlayerSearch(''); }} />)}
              {playerSearch.trim() && matchingPlayers.length === 0 ? <Text style={styles.emptyHint}>No players match that search.</Text> : null}
            </View>
          </>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TouchableOpacity style={[styles.continueButton, (saving || clubs.loading) && styles.disabled]} onPress={save} disabled={saving || clubs.loading}>
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <><Text style={styles.continueText}>Save my preferences</Text><Ionicons name="arrow-forward" size={19} color="#FFFFFF" /></>}
        </TouchableOpacity>
        <Text style={styles.privacyNote}>You can update your club choices any time in your profile.</Text>
      </ScrollView>
    </View>
  );
}

function ClubChooser({ title, subtitle, clubs, selected, onSelect }: {
  title: string; subtitle: string; clubs: ApiTeam[]; selected: number | null; onSelect: (id: number) => void;
}) {
  const number = title === 'YOUR CLUB' ? '01' : '02';
  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeading}>
        <View style={[styles.sectionNumber, number === '02' && styles.sectionNumberGold]}><Text style={styles.sectionNumberText}>{number}</Text></View>
        <View style={{ flex: 1 }}><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.sectionSubtitle}>{subtitle}</Text></View>
        {selected ? <Ionicons name="checkmark-circle" size={22} color="#16834B" /> : null}
      </View>
      <View style={styles.clubList}>
        {clubs.map((club) => <ClubChoice key={club.id} club={club} active={club.id === selected} onPress={() => onSelect(club.id)} />)}
      </View>
    </View>
  );
}

function ClubChoice({ club, active, onPress }: { club: ApiTeam; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="radio" accessibilityState={{ selected: active }} style={[styles.clubChoice, active && styles.clubChoiceActive]} onPress={onPress}>
      <Crest name={club.name} url={club.crestUrl} size={32} />
      <Text numberOfLines={2} style={[styles.clubName, active && styles.clubNameActive]}>{club.name}</Text>
      {active ? <Ionicons name="checkmark" size={16} color="#16834B" /> : null}
    </TouchableOpacity>
  );
}

function PlayerChoice({ player, selected, onPress }: { player: ApiPlayer; selected: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.playerChoice} onPress={onPress}>
      <Crest name={player.team} url={player.teamCrest} size={28} />
      <View style={{ flex: 1 }}><Text style={styles.playerName}>{player.name}</Text><Text style={styles.playerClub}>{player.team ?? 'PSL player'}</Text></View>
      <Ionicons name={selected ? 'checkmark-circle' : 'add-circle-outline'} size={20} color={selected ? '#16834B' : '#718078'} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3F6F4' },
  topBar: { height: 62, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderColor: '#DDE8E1' },
  brandMark: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#16834B', alignItems: 'center', justifyContent: 'center' },
  brand: { fontFamily: Fonts.headingBold, fontSize: 16, color: '#17372B', letterSpacing: 0.7 },
  brandAccent: { color: '#D2A43D' },
  stepPill: { marginLeft: 'auto', borderRadius: 20, backgroundColor: '#E8F3EC', paddingHorizontal: 10, paddingVertical: 6 },
  stepText: { fontFamily: Fonts.bodyBold, fontSize: 10, color: '#28714A', letterSpacing: 0.5 },
  content: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 36, maxWidth: 640, width: '100%', alignSelf: 'center' },
  hero: { padding: 20, borderRadius: 22, backgroundColor: '#123B33', marginBottom: 16, overflow: 'hidden', ...Shadow },
  kicker: { fontFamily: Fonts.bodyBold, fontSize: 11, letterSpacing: 2, color: '#E9C66E', marginBottom: 8 },
  title: { fontFamily: Fonts.headingBold, fontSize: 30, lineHeight: 36, color: '#FFFFFF' },
  subtitle: { fontFamily: Fonts.body, fontSize: 14, lineHeight: 21, color: '#D5EAE0', marginTop: 7, maxWidth: 460 },
  heroRule: { marginTop: 16, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' },
  heroRuleGold: { height: 3, width: '38%', backgroundColor: '#E9BD55' },
  sectionCard: { padding: 16, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE7E0', marginBottom: 12, ...Shadow },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 13 },
  sectionNumber: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#E2F3E8', alignItems: 'center', justifyContent: 'center' },
  sectionNumberGold: { backgroundColor: '#FBF1D9' },
  sectionNumberText: { fontFamily: Fonts.bodyBold, color: '#174F35', fontSize: 12 },
  sectionTitle: { fontFamily: Fonts.heading, color: '#18372B', fontSize: 15 },
  sectionSubtitle: { fontFamily: Fonts.body, color: '#6D7C73', fontSize: 12, marginTop: 2 },
  clubList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  clubChoice: { width: '31.7%', minHeight: 76, paddingHorizontal: 6, paddingVertical: 9, borderRadius: 13, borderWidth: 1, borderColor: '#E2EAE5', backgroundColor: '#FAFCFB', alignItems: 'center', justifyContent: 'center', gap: 5 },
  clubChoiceActive: { borderColor: '#16834B', backgroundColor: '#EAF7EF', borderWidth: 2 },
  clubName: { fontFamily: Fonts.bodySemi, fontSize: 10, lineHeight: 13, color: '#52635A', textAlign: 'center' },
  clubNameActive: { color: '#145A37' },
  optional: { color: '#997120', fontSize: 9, letterSpacing: 0.8 },
  clearText: { color: '#A52D2D', fontFamily: Fonts.bodySemi, fontSize: 12 },
  search: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: '#D6E2DA', paddingHorizontal: 13, color: '#18372B', fontFamily: Fonts.body, marginBottom: 8 },
  playerChoice: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: '#ECF0ED' },
  playerName: { fontFamily: Fonts.bodySemi, color: '#18372B', fontSize: 13 },
  playerClub: { fontFamily: Fonts.body, color: '#718078', fontSize: 11, marginTop: 2 },
  selectedPlayer: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: '#FBF4E4', marginBottom: 6 },
  selectedPlayerText: { fontFamily: Fonts.bodySemi, color: '#624D1B', fontSize: 13 },
  emptyHint: { paddingVertical: 10, color: '#718078', fontFamily: Fonts.body, fontSize: 12 },
  error: { color: '#A52D2D', fontFamily: Fonts.bodySemi, marginBottom: 10, paddingHorizontal: 4 },
  continueButton: { minHeight: 54, borderRadius: 16, paddingHorizontal: 18, backgroundColor: '#16834B', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, ...Shadow },
  disabled: { opacity: 0.65 },
  continueText: { color: '#FFFFFF', fontFamily: Fonts.bodyBold, fontSize: 15 },
  privacyNote: { textAlign: 'center', fontFamily: Fonts.body, color: '#718078', fontSize: 11, marginTop: 11 },
});
