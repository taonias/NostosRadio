import { HubConnectionState } from '@microsoft/signalr';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppConfig, useBlockUser, useLive, useReportMessage } from '@/api/hooks';
import type { ChatMessage } from '@/api/types';
import { Artwork } from '@/components/Artwork';
import { ChatCircle, Heart, PaperPlaneRight } from '@/components/icons';
import { Header, Screen } from '@/components/Screen';
import { EmptyState, SignInPrompt } from '@/components/states';
import { AppText, Chip, IconButton, LiveBadge, Loading } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import { formatTime } from '@/lib/format';
import { useChat } from '@/services/chat';
import { useCurrentUser } from '@/stores/auth';
import { toast } from '@/stores/toast';
import { colors, fonts, radius, spacing } from '@/theme';

function Bubble({ message, own, onLongPress }: { message: ChatMessage; own: boolean; onLongPress: () => void }) {
  const { locale } = useT();
  return (
    <Pressable onLongPress={own ? undefined : onLongPress} delayLongPress={350} style={[styles.bubbleRow, own && { justifyContent: 'flex-end' }]}>
      <View style={[styles.bubble, own ? styles.bubbleOwn : styles.bubbleOther]}>
        {!own ? <Text style={styles.author}>{message.displayName}</Text> : null}
        <Text style={styles.text}>{message.text}</Text>
        <Text style={[styles.time, own && { color: 'rgba(255,255,255,0.75)' }]}>{formatTime(message.createdAt, locale)}</Text>
      </View>
    </Pressable>
  );
}

export default function Chat() {
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const user = useCurrentUser();
  const live = useLive();
  const appConfig = useAppConfig();
  const { messages, isLoading, state, send } = useChat();
  const report = useReportMessage();
  const block = useBlockUser();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const show = live.data?.show;
  const maxLength = appConfig.data?.chat.maxMessageLength ?? 280;
  const enabled = appConfig.data?.features.chat !== false;

  const submit = async (value = text.trim()) => {
    if (!value || sending) return;
    setSending(true);
    try {
      const result = await send(value);
      if (result.ok) {
        if (value === text.trim()) setText('');
      } else {
        const errors = t.chat.errors as Record<string, string>;
        toast((result.error && errors[result.error]) || t.common.somethingWrong);
      }
    } catch {
      toast(t.common.somethingWrong);
    } finally {
      setSending(false);
    }
  };

  const moderate = (message: ChatMessage) =>
    Alert.alert(message.displayName, message.text, [
      { text: t.common.cancel, style: 'cancel' },
      { text: t.chat.report, onPress: () => report.mutate({ id: message.id }, { onSuccess: () => toast(t.chat.reported) }) },
      { text: t.chat.block, style: 'destructive', onPress: () => block.mutate(message.userId) },
    ]);

  const connecting = state === HubConnectionState.Connecting || state === HubConnectionState.Reconnecting;
  const data = [...messages].reverse();

  return (
    <Screen>
      <Header
        modal
        title={show ? fmt(t.chat.title, { show: show.title }) : t.chat.online}
        eyebrow={live.data?.listeners ? fmt(t.common.listening, { n: live.data.listeners }) : undefined}
      />
      {show ? (
        <View style={styles.nowCard}>
          <Artwork uri={show.imageUrl} seed={show.showSlug ?? show.title} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <LiveBadge label={t.common.live} small />
            <Text style={styles.nowTitle} numberOfLines={1}>
              {show.hosts.length ? fmt(t.chat.onAir, { name: show.hosts.join(', ') }) : show.title}
            </Text>
            {live.data?.nowPlaying ? (
              <AppText variant="caption" numberOfLines={1}>
                ♪ {[live.data.nowPlaying.artist, live.data.nowPlaying.title].filter(Boolean).join(' — ')}
              </AppText>
            ) : null}
          </View>
        </View>
      ) : null}

      {!enabled ? (
        <EmptyState icon={ChatCircle} title={t.chat.disabled} />
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top + 56}>
          {isLoading ? (
            <Loading style={{ flex: 1 }} />
          ) : (
            <FlatList
              inverted
              data={data}
              keyExtractor={(m) => m.id}
              contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}
              renderItem={({ item }) => <Bubble message={item} own={item.userId === user?.id} onLongPress={() => moderate(item)} />}
              ListFooterComponent={
                <AppText variant="caption" style={{ textAlign: 'center', marginVertical: spacing.md }}>
                  {t.chat.rules}
                </AppText>
              }
            />
          )}

          {user ? (
            <View style={[styles.composer, { paddingBottom: insets.bottom + spacing.sm }]}>
              <View style={styles.quick}>
                {show?.showId && appConfig.data?.features.trackRequests ? (
                  <Chip label={`♪ ${t.chat.requestTrack}`} onPress={() => router.push({ pathname: '/request-track', params: { showId: show.showId ?? '', title: show.title } })} />
                ) : null}
                <Pressable style={styles.heart} onPress={() => void submit('❤️')} accessibilityRole="button" accessibilityLabel={t.player.like}>
                  <Heart size={20} color={colors.accentText} weight="fill" />
                </Pressable>
                {connecting ? (
                  <View style={styles.connecting}>
                    <ActivityIndicator size="small" color={colors.textMuted} />
                    <AppText variant="caption">{t.chat.connecting}</AppText>
                  </View>
                ) : null}
              </View>
              <View style={styles.inputRow}>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  placeholder={t.chat.placeholder}
                  placeholderTextColor={colors.textFaint}
                  maxLength={maxLength}
                  multiline
                  style={styles.input}
                  accessibilityLabel={t.chat.placeholder}
                />
                <IconButton
                  icon={PaperPlaneRight}
                  label={t.chat.send}
                  variant="accent"
                  disabled={!text.trim() || sending || state !== HubConnectionState.Connected}
                  onPress={() => void submit()}
                />
              </View>
            </View>
          ) : (
            <View style={{ paddingBottom: insets.bottom }}>
              <SignInPrompt icon={ChatCircle} body={t.chat.signInToChat} />
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  nowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  nowTitle: { color: colors.text, fontFamily: fonts.bold, fontSize: 15 },
  bubbleRow: { flexDirection: 'row', marginVertical: 4 },
  bubble: { maxWidth: '80%', borderRadius: radius.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: 2 },
  bubbleOwn: { backgroundColor: colors.accent, borderBottomRightRadius: 6 },
  bubbleOther: { backgroundColor: colors.surface, borderBottomLeftRadius: 6 },
  author: { color: colors.accentText, fontFamily: fonts.bold, fontSize: 13 },
  text: { color: colors.text, fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  time: { color: colors.textFaint, fontFamily: fonts.regular, fontSize: 11, alignSelf: 'flex-end' },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm, backgroundColor: colors.background },
  quick: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heart: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  connecting: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginLeft: 'auto' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    backgroundColor: colors.surface,
    borderRadius: 23,
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    paddingBottom: 12,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 16,
  },
});
