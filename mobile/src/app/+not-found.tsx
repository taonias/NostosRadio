import { router } from 'expo-router';

import { Broadcast } from '@/components/icons';
import { Header, Screen } from '@/components/Screen';
import { EmptyState } from '@/components/states';
import { useT } from '@/i18n';

export default function NotFound() {
  const { t } = useT();
  return (
    <Screen>
      <Header />
      <EmptyState icon={Broadcast} title={t.common.somethingWrong} action={t.tabs.live} onAction={() => router.replace('/(tabs)')} />
    </Screen>
  );
}
