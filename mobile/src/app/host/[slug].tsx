import { useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { useHost } from '@/api/hooks';
import { Artwork } from '@/components/Artwork';
import { ArrowSquareOut } from '@/components/icons';
import { ShowRow } from '@/components/rows';
import { Header, Screen, useContentInset } from '@/components/Screen';
import { ErrorState } from '@/components/states';
import { AppText, Button, Loading, SectionHeader } from '@/components/ui';
import { fmt, useT } from '@/i18n';
import { openUrl } from '@/lib/navigation';
import { colors, spacing, type } from '@/theme';

export default function HostScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t } = useT();
  const host = useHost(slug);
  const bottom = useContentInset();
  const data = host.data;

  return (
    <Screen>
      <Header eyebrow={t.show.hosts} />
      {host.isLoading ? (
        <Loading />
      ) : host.isError || !data ? (
        <ErrorState onRetry={() => void host.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: bottom }}>
          <View style={{ alignItems: 'center', gap: spacing.sm, marginTop: spacing.md }}>
            <Artwork uri={data.presenter.imageUrl} seed={data.presenter.slug} size={140} radius={70} />
            <Text style={[type.displaySm, { textAlign: 'center', marginTop: spacing.md }]}>{data.presenter.name.toUpperCase()}</Text>
            <AppText variant="caption" style={{ fontSize: 15 }}>
              {[data.presenter.city, fmt(t.search.hostShows, { n: data.shows.length })].filter(Boolean).join(' · ')}
            </AppText>
          </View>
          {data.presenter.bio ? <AppText style={{ color: colors.textMuted, marginTop: spacing.xl, lineHeight: 22 }}>{data.presenter.bio}</AppText> : null}
          <View style={{ flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg }}>
            {data.presenter.instagramUrl ? (
              <Button label="Instagram" icon={ArrowSquareOut} variant="outline" compact style={{ flex: 1 }} onPress={() => openUrl(data.presenter.instagramUrl)} />
            ) : null}
            {data.presenter.websiteUrl ? (
              <Button label={t.show.website} icon={ArrowSquareOut} variant="outline" compact style={{ flex: 1 }} onPress={() => openUrl(data.presenter.websiteUrl)} />
            ) : null}
          </View>
          <View style={{ marginTop: spacing.xl }}>
            <SectionHeader title={t.search.shows} />
            {data.shows.map((s) => (
              <ShowRow key={s.id} show={s} />
            ))}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
