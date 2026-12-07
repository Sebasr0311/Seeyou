import { router } from 'expo-router';
import { MapPin, Plus } from 'lucide-react-native';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { api } from '@/core/api/api';
import { useApiMutation, useGeofenceRequests, usePlaces } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { radius, spacing } from '@/core/theme/tokens';
import { PlaceIcon } from '@/features/places/components/PlaceIcon';
import { PlaceMap } from '@/features/places/components/PlaceMap';
import { RuleRow } from '@/features/places/components/RuleRow';
import { useActionError } from '@/features/places/components/feedback';
import { placesStrings } from '@/features/places/strings';
import { Avatar, Button, Card, EmptyState, ListRow, Screen, Section, Skeleton, SkeletonRow, Text, toast } from '@/shared/ui';

export default function PlacesScreen() {
  const t = useStrings(placesStrings);
  const places = usePlaces();
  const requests = useGeofenceRequests();
  const onError = useActionError();
  const response = useApiMutation(
    ({ id, accept }: { id: string; accept: boolean }) => api.respondGeofence(id, accept),
    [qk.places, qk.geofenceRequests],
  );
  const add = () => router.push('/place/new');
  const refresh = () => {
    void Promise.all([places.refetch(), requests.refetch()]);
  };
  return (
    <Screen
      tabBarInset
      title={t('title')}
      subtitle={t('subtitle')}
      onRefresh={refresh}
      refreshing={places.isRefetching || requests.isRefetching}
    >
      {/* Requests are rare: render nothing while they load instead of a block that then vanishes. */}
      {requests.isPending ? null : requests.isError ? (
        <Section>
          <EmptyState
            icon={MapPin}
            title={t('error')}
            action={
              <Button
                label={t('retry')}
                onPress={() => {
                  void requests.refetch();
                }}
              />
            }
          />
        </Section>
      ) : requests.data.length ? (
        <Section title={t('requests')}>
          <View style={{ gap: spacing.md }}>
            {requests.data.map((request, i) => (
              <Animated.View key={request.id} entering={FadeInDown.delay(i * 40).springify()}>
                <Card style={{ gap: spacing.md }}>
                  <ListRow
                    title={request.place_label}
                    leading={<Avatar name={request.requester_name} hue={request.requester_hue} />}
                    subtitle={t('radiusValue', { value: request.radius_m })}
                  />
                  <Text variant="callout">
                    {t(
                      request.event_type === 'arrival'
                        ? 'requestArrival'
                        : request.event_type === 'departure'
                          ? 'requestDeparture'
                          : 'requestBody',
                      { name: request.requester_name, place: request.place_label },
                    )}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <Button
                      testID={`accept-geofence-${request.id}`}
                      label={t('accept')}
                      style={{ flex: 1 }}
                      disabled={response.isPending}
                      onPress={() =>
                        response.mutate(
                          { id: request.id, accept: true },
                          { onSuccess: () => toast.success(t('accepted')), onError },
                        )
                      }
                    />
                    <Button
                      label={t('decline')}
                      variant="secondary"
                      style={{ flex: 1 }}
                      disabled={response.isPending}
                      onPress={() =>
                        response.mutate(
                          { id: request.id, accept: false },
                          { onSuccess: () => toast.success(t('declinedMessage')), onError },
                        )
                      }
                    />
                  </View>
                </Card>
              </Animated.View>
            ))}
          </View>
        </Section>
      ) : null}
      {places.isPending ? (
        <Section>
          <Skeleton height={220} rounded={radius.xl} />
          <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
            <SkeletonRow leading="square" />
            <SkeletonRow leading="square" />
          </View>
        </Section>
      ) : places.isError ? (
        <Section>
          <EmptyState
            icon={MapPin}
            title={t('error')}
            action={
              <Button
                label={t('retry')}
                onPress={() => {
                  void places.refetch();
                }}
              />
            }
          />
        </Section>
      ) : (
        <>
          {places.data.length ? (
            <Section>
              <PlaceMap places={places.data} />
              <Button label={t('add')} icon={Plus} testID="add-place" onPress={add} style={{ marginTop: spacing.lg }} />
            </Section>
          ) : (
            <Section>
              <EmptyState
                icon={MapPin}
                title={t('empty')}
                body={t('emptyBody')}
                action={<Button label={t('add')} icon={Plus} testID="add-place" onPress={add} />}
              />
            </Section>
          )}
          <Section title={places.data.length ? t('myPlaces') : undefined}>
            <View style={{ gap: spacing.md }}>
              {places.data.map((place, i) => (
                <Animated.View key={place.id} entering={FadeInDown.delay(i * 40).springify()}>
                  <Card>
                    <ListRow
                      title={place.label}
                      subtitle={t('radiusValue', { value: place.radius_m })}
                      leading={<PlaceIcon name={place.icon} />}
                      onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id } })}
                      chevron
                    />
                    {place.rules
                      .filter((r) => r.status === 'active' || r.status === 'pending')
                      .map((rule) => (
                        <RuleRow key={rule.id} rule={rule} />
                      ))}
                  </Card>
                </Animated.View>
              ))}
            </View>
          </Section>
        </>
      )}
    </Screen>
  );
}
