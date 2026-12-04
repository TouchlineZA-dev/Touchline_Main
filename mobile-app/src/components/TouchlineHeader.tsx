import React, { useState } from 'react';
import { Alert, View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Fonts } from '../theme/design';
import { useAuth } from '../lib/auth/AuthContext';

interface HeaderProps {
  onProfilePress?: () => void;
}

export const TouchlineHeader: React.FC<HeaderProps> = ({ onProfilePress }) => {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);

  const onProfile = () => {
    if (!user) {
      onProfilePress?.();
      if (!onProfilePress) router.push('/modal');
      return;
    }
    setProfileOpen((open) => !open);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 12 }]}>
      <View style={styles.left}>
        <Image source={require('@/assets/images/touchline-logo.png')} style={styles.logoBadge} resizeMode="cover" />
        <Text style={styles.title}>TOUCHLINE SA</Text>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity accessibilityLabel="Notifications" style={styles.iconButton} onPress={() => Alert.alert('Notifications', 'Notifications are not connected yet.')}>
          <Ionicons name="notifications-outline" size={20} color="#111827" />
        </TouchableOpacity>
        <TouchableOpacity accessibilityLabel="Account" style={styles.iconButton} onPress={onProfile}>
          <Ionicons name="person-circle-outline" size={23} color="#111827" />
        </TouchableOpacity>
      </View>
      {profileOpen && user ? (
        <View style={styles.profileMenu}>
          <Text style={styles.profileEmail} numberOfLines={1}>{user.email ?? 'Touchline account'}</Text>
          <TouchableOpacity style={styles.preferencesButton} onPress={() => { setProfileOpen(false); router.push('/modal'); }}>
            <Ionicons name="shield-checkmark-outline" size={18} color="#175C3A" />
            <Text style={styles.preferencesText}>Team preferences</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.signOutButton} onPress={async () => { setProfileOpen(false); await signOut(); }}>
            <Ionicons name="log-out-outline" size={18} color="#A52D2D" />
            <Text style={styles.signOutText}>Sign out</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    position: 'relative',
    zIndex: 20,
    paddingHorizontal: 18,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E1E8E3',
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
  },
  title: {
    fontFamily: Fonts.display,
    fontSize: 17,
    color: '#111827',
    letterSpacing: 0.2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconButton: {
    width: 30,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileMenu: {
    position: 'absolute',
    top: '100%',
    right: 14,
    width: 230,
    padding: 10,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE7E1',
    shadowColor: '#18392B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 10,
  },
  profileEmail: { color: '#58665E', fontSize: 12, paddingHorizontal: 8, paddingVertical: 7 },
  preferencesButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 8, borderRadius: 10, marginBottom: 5, backgroundColor: '#EEF7F1' },
  preferencesText: { color: '#175C3A', fontFamily: Fonts.bodySemi, fontSize: 14 },
  signOutButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 8, borderRadius: 10, backgroundColor: '#FFF3F1' },
  signOutText: { color: '#A52D2D', fontFamily: Fonts.bodySemi, fontSize: 14 },
});
