import { router } from 'expo-router';
import { Users } from 'lucide-react-native';
import { useState } from 'react';
import { api } from '@/core/api/api';
import { useApiMutation, useContacts, usePlaces } from '@/core/api/hooks';
import type { TripModeLabel } from '@/core/api/types';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { Choice, Choices } from '@/features/places/components/Choices';
import { PlaceIcon } from '@/features/places/components/PlaceIcon';
import { useActionError } from '@/features/places/components/feedback';
import { ModeIcon, modeIcons } from '@/features/trips/components/ModeIcon';
import { tripsStrings } from '@/features/trips/strings';
import { Avatar, Button, Card, EmptyState, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';

const durations = [
  { value: 30, key: 'minutes30' },
  { value: 60, key: 'hour1' },
  { value: 120, key: 'hours2' },
  { value: 240, key: 'hours4' },
  { value: 480, key: 'hours8' },
] as const;

export default function NewTripScreen() {
  const t = useStrings(tripsStrings);
  const contacts = useContacts();
  const places = usePlaces();
  const onError = useActionError();
  const [mode, setMode] = useState<TripModeLabel>('unspecified');
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [duration, setDuration] = useState(60);
  const [selected, setSelected] = useState<string[]>([]);
  const destination = places.data?.find((p) => p.id === destinationId);
  const viewers = selected.filter((id) => contacts.data?.some((c) => c.id === id));
  const start = useApiMutation(api.startTrip, [qk.activeTrip, qk.trips]);
  const ready =
    contacts.isSuccess && places.isSuccess && viewers.length > 0 && (destinationId === null || !!destination);
  const durationKey = durations.find((d) => d.value === duration)?.key ?? 'hour1';
  return (
    <Screen
      title={t('newTitle')}
      nav="close"
      footer={
        <Button
          testID="confirm-start-trip"
          label={t('start')}
          loading={start.isPending}
          disabled={!ready || start.isPending}
          onPress={() =>
            start.mutate(
              {
                mode,
                destinationLabel: destination?.label ?? null,
                destLat: destination?.lat ?? null,
                destLng: destination?.lng ?? null,
                durationMinutes: duration,
                viewers,
              },
              {
                onSuccess: () => {
                  toast.success(t('started'));
                  router.back();
                },
                onError,
              },
            )
          }
        />
      }
    >
      <Section title={t('transport')}>
        <Choices>
          {(Object.keys(modeIcons) as TripModeLabel[]).map((value) => (
            <Choice
              key={value}
              testID={`trip-mode-${value}`}
              label={t(value)}
              selected={mode === value}
              disabled={start.isPending}
              onPress={() => setMode(value)}
            >
              <ModeIcon mode={value} size={20} />
            </Choice>
          ))}
        </Choices>
        <Text variant="footnote" tone="secondary" style={{ marginTop: spacing.sm }}>
          {t('indicated')}
        </Text>
      </Section>
      <Section title={t('destination')}>
        {places.isPending ? (
          <Skeleton height={80} />
        ) : places.isError ? (
          <EmptyState
            icon={Users}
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
        ) : (
          <Choices>
            <Choice
              label={t('noDestination')}
              selected={destinationId === null}
              disabled={start.isPending}
              onPress={() => setDestinationId(null)}
            />
            {places.data.map((place) => (
              <Choice
                key={place.id}
                label={place.label}
                selected={destinationId === place.id}
                disabled={start.isPending}
                onPress={() => setDestinationId(place.id)}
              >
                <PlaceIcon name={place.icon} size={28} />
              </Choice>
            ))}
          </Choices>
        )}
      </Section>
      <Section title={t('duration')}>
        <Choices>
          {durations.map((d) => (
            <Choice
              key={d.value}
              label={t(d.key)}
              selected={duration === d.value}
              disabled={start.isPending}
              onPress={() => setDuration(d.value)}
            />
          ))}
        </Choices>
      </Section>
      <Section title={t('viewers')}>
        {contacts.isPending ? (
          <Skeleton height={100} />
        ) : contacts.isError ? (
          <EmptyState
            icon={Users}
            title={t('error')}
            action={
              <Button
                label={t('retry')}
                onPress={() => {
                  void contacts.refetch();
                }}
              />
            }
          />
        ) : contacts.data.length ? (
          <Choices>
            {contacts.data.map((c) => (
              <Choice
                key={c.id}
                label={c.display_name}
                testID={`trip-viewer-${c.id}`}
                multiple
                selected={viewers.includes(c.id)}
                disabled={start.isPending}
                onPress={() =>
                  setSelected((ids) => (ids.includes(c.id) ? ids.filter((id) => id !== c.id) : [...ids, c.id]))
                }
              >
                <Avatar name={c.display_name} hue={c.avatar_hue} path={c.avatar_path} size={36} />
              </Choice>
            ))}
          </Choices>
        ) : (
          <EmptyState icon={Users} title={t('noContacts')} body={t('noContactsBody')} />
        )}
      </Section>
      <Section>
        <Card tone="primary" style={{ gap: spacing.sm }}>
          <Text variant="headline">{t('summary')}</Text>
          {viewers.length > 0 ? (
            <Text variant="callout">{t('summaryBody', { count: viewers.length, duration: t(durationKey) })}</Text>
          ) : (
            <Text variant="callout" tone="secondary" accessibilityLiveRegion="polite">
              {t('summaryNoViewers')}
            </Text>
          )}
        </Card>
      </Section>
      <Section>
        <Text variant="footnote" align="center" tone="secondary">
          {t('driving')}
        </Text>
      </Section>
    </Screen>
  );
}
