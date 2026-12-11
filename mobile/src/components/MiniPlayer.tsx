import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { useEpisode, useToggleLike } from '@/api/hooks';
import { togglePlayback } from '@/audio/engine';
import { usePlayer } from '@/audio/store';
import { useT } from '@/i18n';
import { useIsSignedIn } from '@/stores/auth';
import { colors, fonts, MINI_PLAYER_HEIGHT, radius, spacing } from '@/theme';

import { Artwork } from './Artwork';
import { Heart, Pause, Play } from './icons';
import { IconButton } from './ui';

function LikeButton({ episodeId }: { episodeId: string }) {
  const { t } = useT();
  const signedIn = useIsSignedIn();
  const { data } = useEpisode(signedIn ? episodeId : undefined);
  const toggle = useToggleLike();
  const liked = data?.isLiked ?? false;
  return (
    <IconButton
      icon={Heart}
      label={liked ? t.player.unlike : t.player.like}
      weight={liked ? 'fill' : 'regular'}
      color={liked ? colors.accentText : colors.text}
      onPress={() => (signedIn ? toggle.mutate({ episodeId, like: !liked }) : router.push('/sign-in'))}
    />
  );
}

export function MiniPlayer() {
  const { t } = useT();
  const current = usePlayer((s) => s.current);
  const status = usePlayer((s) => s.status);
  const buffering = usePlayer((s) => s.buffering);
  const progress = usePlayer((s) => (s.duration > 0 ? s.position / s.duration : 0));
  if (!current) return null;

  const playing = status === 'playing';
  const loading = status === 'loading' || (buffering && playing);
  const subtitle = current.kind === 'live' ? current.subtitle : current.showTitle;
  const seed = current.kind === 'live' ? (current.showSlug ?? 'live') : current.episodeId;

  return (
    <Animated.View entering={FadeInDown} exiting={FadeOutDown} style={styles.wrapper}>
      <View style={styles.container}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${current.title}, ${subtitle}`}
          accessibilityHint={t.player.playingLive}
          onPress={() => router.push('/player')}
          style={({ pressed }) => [styles.main, pressed && { opacity: 0.85 }]}
        >
          <Artwork uri={current.imageUrl} seed={seed} size={48} radius={radius.sm} />
          <View style={styles.text}>
            <Text style={styles.title} numberOfLines={1}>
              {current.title}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
        </Pressable>
        {current.kind === 'episode' ? <LikeButton episodeId={current.episodeId} /> : null}
        <View style={styles.playButton}>
          {loading ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <IconButton icon={playing ? Pause : Play} label={playing ? t.common.pause : t.common.play} variant="accent" size={20} onPress={togglePlayback} />
          )}
        </View>
        {current.kind === 'episode' ? (
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minWidth: 0 },
  container: {
    height: MINI_PLAYER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    paddingLeft: spacing.sm,
    paddingRight: spacing.sm,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  text: { flex: 1 },
  title: { color: colors.text, fontFamily: fonts.bold, fontSize: 16 },
  subtitle: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: 13 },
  playButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  progressTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: 'rgba(255,255,255,0.12)' },
  progressFill: { height: 2, backgroundColor: colors.accent },
});
