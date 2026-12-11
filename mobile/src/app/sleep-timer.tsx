import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { cancelSleepTimer, startSleepTimer } from '@/audio/engine';
import { usePlayer } from '@/audio/store';
import { Sheet } from '@/components/Sheet';
import { AppText, Button, Chip, ToggleRow } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import { formatClock, formatTime } from '@/lib/format';
import { useNow } from '@/lib/useNow';
import { useSettings } from '@/stores/settings';
import { spacing } from '@/theme';

type Choice = { key: string; label: string; mode: 'minutes' | 'endOfShow' | 'endOfEpisode'; minutes: number };

export default function SleepTimerSheet() {
  const { t, locale } = useT();
  const timer = usePlayer((s) => s.sleepTimer);
  const kind = usePlayer((s) => s.current?.kind);
  const fade = useSettings((s) => s.sleepFade);
  const set = useSettings((s) => s.set);
  const now = useNow(1000, Boolean(timer));

  const choices: Choice[] = [
    ...[5, 15, 30, 45, 60].map((m) => ({ key: `m${m}`, label: fmt(t.common.minutes, { n: m }), mode: 'minutes' as const, minutes: m })),
    kind === 'episode'
      ? { key: 'end', label: t.sleep.endOfEpisode, mode: 'endOfEpisode' as const, minutes: 0 }
      : { key: 'end', label: t.sleep.endOfShow, mode: 'endOfShow' as const, minutes: 0 },
  ];
  const [selected, setSelected] = useState<Choice>(choices[2]);

  return (
    <Sheet title={t.sleep.title} subtitle={timer ? fmt(t.sleep.active, { time: formatClock((timer.endsAt - now) / 1000) }) : undefined}>
      <View style={styles.body}>
        <View style={styles.grid}>
          {choices.map((choice) => (
            <Chip key={choice.key} label={choice.label} selected={selected.key === choice.key} onPress={() => setSelected(choice)} style={styles.chip} />
          ))}
        </View>
        <ToggleRow title={t.sleep.fade} subtitle={t.sleep.fadeBody} value={fade} onValueChange={(v) => set({ sleepFade: v })} />
        {timer ? <AppText variant="caption">{fmt(t.player.stopsAt, { time: formatTime(timer.endsAt, locale) })}</AppText> : null}
        <Button
          label={fmt(t.sleep.start, { label: selected.label })}
          onPress={() => {
            startSleepTimer(selected.mode, selected.minutes, selected.label);
            router.back();
          }}
        />
        {timer ? (
          <Button
            label={t.sleep.cancel}
            variant="outline"
            onPress={() => {
              cancelSleepTimer();
              router.back();
            }}
          />
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: spacing.xl, gap: spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minWidth: '30%', alignItems: 'center' },
});
