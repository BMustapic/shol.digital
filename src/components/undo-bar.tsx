import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MaxWidth, Radius, Space } from '@/constants/theme';
import { showError } from '@/lib/confirm';
import { useLanguage } from '@/store/language';
import { useStore } from '@/store/store';
import { useTheme } from '@/store/theme';

import { Chip, Txt } from './ui';

/** Screen readers skip a text that appears together with its screen, so it comes a moment later. */
const DELAY_MS = 150;

/** Offers to bring back the entry that was just deleted. `bottom` keeps it above the tabs. */
export function UndoBar({ bottom }: { bottom: number }) {
  const { colors } = useTheme();
  const language = useLanguage();
  const text = language.undo;
  const { lastDeleted, undoDelete } = useStore();
  const focused = useIsFocused();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!focused) return;
    const timer = setTimeout(() => setReady(true), DELAY_MS);
    return () => {
      clearTimeout(timer);
      setReady(false);
    };
  }, [focused]);

  const onUndo = async () => {
    if (!lastDeleted) return;
    try {
      await undoDelete(lastDeleted.id);
    } catch {
      showError(text.failed, language.tryAgain);
    }
  };

  return (
    // Always there, because screen readers only announce changes in a region they already know.
    <View accessibilityLiveRegion="polite" style={[styles.place, { bottom: bottom + Space.md }]}>
      {ready && lastDeleted && (
        <View style={[styles.bar, { backgroundColor: colors.text }]}>
          <Txt variant="small" color="background" style={styles.text}>
            {lastDeleted.fromSeries ? text.onlyThis : text.deleted}
          </Txt>
          <Chip label={text.undo} selected={false} onPress={onUndo} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: Space.lg,
    right: Space.lg,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  bar: {
    width: '100%',
    maxWidth: MaxWidth - 2 * Space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingVertical: Space.sm,
    paddingLeft: Space.lg,
    paddingRight: Space.sm,
    borderRadius: Radius.card,
  },
  text: { flex: 1 },
});
