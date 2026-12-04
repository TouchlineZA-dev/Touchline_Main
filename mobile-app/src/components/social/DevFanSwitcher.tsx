/**
 * Local testing only: a small floating "Test fan: <name> ▾" control that swaps which local test fan Fan Zone acts as.
 * Development builds only: SocialScreen requires it inside an `if (__DEV__)` block, which release bundles drop.
 */
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { currentDevFan, devFans, onDevFanChange, selectDevFan } from '@/src/lib/social/devFans';
import { Brand, Fonts, Shadow } from '@/src/theme/design';

export default function DevFanSwitcher() {
  const [current, setCurrent] = useState(() => currentDevFan()?.name ?? null);
  const [open, setOpen] = useState(false);
  useEffect(() => onDevFanChange(() => setCurrent(currentDevFan()?.name ?? null)), []);
  if (devFans.length === 0 || current === null) return null;

  return (
    <>
      <TouchableOpacity style={styles.pill} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Test fan: ${current}. Change test fan`}>
        <Text style={styles.pillText}>Test fan: {current} ▾</Text>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.title}>Local test fans (dev build only)</Text>
            {devFans.map((fan) => (
              <TouchableOpacity
                key={fan.name}
                style={styles.row}
                onPress={() => {
                  setOpen(false);
                  selectDevFan(fan.name);
                }}
              >
                <Text style={[styles.rowText, fan.name === current && { fontFamily: Fonts.bodyBold }]}>
                  {fan.name === current ? '✓ ' : ''}
                  {fan.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 12,
    ...Shadow,
  },
  pillText: { fontFamily: Fonts.bodySemi, fontSize: 12, color: '#78350F' },
  backdrop: { flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'flex-end', padding: 16 },
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, ...Shadow },
  title: { fontFamily: Fonts.bodySemi, fontSize: 12, color: Brand.muted, marginBottom: 6 },
  row: { minHeight: 44, justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E5E7EB' },
  rowText: { fontFamily: Fonts.body, fontSize: 15, color: Brand.ink },
});
