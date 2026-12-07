import { router } from 'expo-router';
import { History, Route } from 'lucide-react-native';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useActiveTrip, useTrips } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { spacing } from '@/core/theme/tokens';
import { LiveTripCard, RecentTripCard } from '@/features/trips/components/TripCard';
import { tripsStrings } from '@/features/trips/strings';
import { Button, Card, EmptyState, ListRow, Screen, Section, Skeleton, Text } from '@/shared/ui';

export default function TripsScreen() {
  const t = useStrings(tripsStrings);
  const active = useActiveTrip();
  const trips = useTrips();
  return (
    <Screen
      tabBarInset
      title={t('title')}
      subtitle={t('subtitle')}
      refreshing={active.isRefetching || trips.isRefetching}
      onRefresh={() => {
        void active.refetch();
        void trips.refetch();
      }}
    >
      <Section>
        {active.isPending ? (
          <Skeleton height={300} />
        ) : active.isError ? (
          <EmptyState
            icon={Route}
            title={t('error')}
            action={
              <Button
                label={t('retry')}
                onPress={() => {
                  void active.refetch();
                }}
              />
            }
          />
        ) : active.data ? (
          <LiveTripCard trip={active.data} />
        ) : (
          <Animated.View entering={FadeInDown.springify()}>
            <Card tone="primary" style={{ gap: spacing.lg }}>
              <Text variant="title">{t('heroTitle')}</Text>
              <Text tone="secondary">{t('heroBody')}</Text>
              <Button label={t('start')} testID="start-trip" icon={Route} onPress={() => router.push('/trip/new')} />
            </Card>
          </Animated.View>
        )}
      </Section>
      <Section>
        <Card>
          <ListRow
            title={t('history')}
            subtitle={t('historyLink')}
            icon={History}
            onPress={() => router.push('/history')}
            chevron
          />
        </Card>
      </Section>
      <Section title={t('recent')}>
        {trips.isPending ? (
          <Skeleton height={160} />
        ) : trips.isError ? (
          <EmptyState
            icon={Route}
            title={t('error')}
            action={
              <Button
                label={t('retry')}
                onPress={() => {
                  void trips.refetch();
                }}
              />
            }
          />
        ) : trips.data.length ? (
          <View style={{ gap: spacing.md }}>
            {trips.data.map((trip, i) => (
              <Animated.View key={trip.id} entering={FadeInDown.delay(i * 40).springify()}>
                <RecentTripCard trip={trip} />
              </Animated.View>
            ))}
          </View>
        ) : (
          <EmptyState icon={Route} title={t('empty')} body={t('emptyBody')} />
        )}
      </Section>
    </Screen>
  );
}
