import { router, useLocalSearchParams } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { api } from '@/core/api/api';
import { useApiMutation, usePlaces } from '@/core/api/hooks';
import type { Place, PlaceIcon as PlaceIconName } from '@/core/api/types';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { currentFix, quickFix } from '@/features/location/engine/location-engine';
import { AlertsEditor } from '@/features/places/components/AlertsEditor';
import { Choice, Choices } from '@/features/places/components/Choices';
import { PlaceIcon, placeIcons } from '@/features/places/components/PlaceIcon';
import { PlaceMap } from '@/features/places/components/PlaceMap';
import { useActionError } from '@/features/places/components/feedback';
import { placesStrings } from '@/features/places/strings';
import { Button, EmptyState, Screen, Section, Skeleton, Text, TextField, toast } from '@/shared/ui';

export default function PlaceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useStrings(placesStrings);
  const places = usePlaces();
  if (typeof id !== 'string' || !id.trim()) return <Screen title={t('notFound')} nav="close" />;
  if (id === 'new') return <PlaceEditor key="new" />;
  if (places.isPending)
    return (
      <Screen nav="close">
        <Section style={{ gap: spacing.lg }}>
          <Skeleton height={340} />
          <Skeleton height={100} />
        </Section>
      </Screen>
    );
  if (places.isError)
    return (
      <Screen nav="close">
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
      </Screen>
    );
  const place = places.data.find((p) => p.id === id);
  return place ? (
    <PlaceEditor key={place.id} place={place} />
  ) : (
    <Screen nav="close">
      <Section>
        <EmptyState icon={MapPin} title={t('notFound')} />
      </Section>
    </Screen>
  );
}

function PlaceEditor({ place }: { place?: Place }) {
  const t = useStrings(placesStrings);
  const onError = useActionError();
  const [label, setLabel] = useState(place?.label ?? '');
  const [icon, setIcon] = useState<PlaceIconName>(place?.icon ?? 'home');
  const [radius, setRadius] = useState(place?.radius_m ?? 200);
  const [center, setCenter] = useState<[number, number]>(place ? [place.lng, place.lat] : [-74.08, 4.65]);
  const [mapKey, setMapKey] = useState(0);
  const moved = useRef(false);
  const editable = !place || place.is_owner;
  const save = useApiMutation(api.upsertPlace, [qk.places]);
  const remove = useApiMutation(api.deletePlace, [qk.places, qk.geofenceRequests]);
  const busy = save.isPending || remove.isPending;
  useEffect(() => {
    if (place) return;
    let alive = true;
    let last: [number, number] | null = null;
    const apply = (fix: Awaited<ReturnType<typeof currentFix>>) => {
      if (!alive || moved.current || !fix) return;
      const next: [number, number] = [fix.coords.longitude, fix.coords.latitude];
      // Skip re-mounting the map for a refinement of a few metres.
      if (last && Math.abs(last[0] - next[0]) < 5e-4 && Math.abs(last[1] - next[1]) < 5e-4) return;
      last = next;
      setCenter(next);
      setMapKey((v) => v + 1);
    };
    // Instant guess first, then refine with a fresh fix.
    void quickFix()
      .then(apply)
      .then(() => currentFix())
      .then(apply);
    return () => {
      alive = false;
    };
  }, [place]);
  return (
    <Screen
      title={t(place ? 'edit' : 'create')}
      nav="close"
      footer={
        editable ? (
          <Button
            testID="save-place"
            label={t('save')}
            loading={save.isPending}
            disabled={busy || !label.trim()}
            onPress={() =>
              save.mutate(
                { id: place?.id, label: label.trim(), icon, lat: center[1], lng: center[0], radius },
                {
                  onSuccess: () => {
                    toast.success(t('saved'));
                    router.back();
                  },
                  onError,
                },
              )
            }
          />
        ) : undefined
      }
    >
      <View style={{ marginBottom: spacing.lg }}>
        <PlaceMap
          key={mapKey}
          center={center}
          radiusM={radius}
          picker={editable}
          places={place && !editable ? [place] : []}
          height={340}
          onCenterChange={(value) => {
            moved.current = true;
            setCenter(value);
          }}
        />
      </View>
      <Section>
        <Text variant="footnote" tone="secondary">
          {t(editable ? 'moveMap' : 'readOnly')}
        </Text>
      </Section>
      <Section>
        <TextField
          label={t('name')}
          testID="place-name"
          placeholder={t('nameHint')}
          value={label}
          onChangeText={setLabel}
          editable={editable && !busy}
          maxLength={40}
        />
      </Section>
      <Section title={t('radius')}>
        <Choices>
          {[100, 200, 300, 500, 750, 1000].map((value) => (
            <Choice
              key={value}
              label={t('radiusValue', { value })}
              selected={radius === value}
              disabled={!editable || busy}
              onPress={() => setRadius(value)}
            />
          ))}
        </Choices>
      </Section>
      <Section title={t('icon')}>
        <Choices>
          {(Object.keys(placeIcons) as PlaceIconName[]).map((value) => (
            <Choice
              key={value}
              label={t(value)}
              selected={value === icon}
              disabled={!editable || busy}
              onPress={() => setIcon(value)}
            >
              <PlaceIcon name={value} size={28} />
            </Choice>
          ))}
        </Choices>
      </Section>
      {place ? (
        <Section title={t('alerts')}>
          <AlertsEditor place={place} />
        </Section>
      ) : null}
      {place?.is_owner ? (
        <Section>
          <Button
            label={t('delete')}
            variant="dangerSoft"
            disabled={busy}
            loading={remove.isPending}
            onPress={() =>
              Alert.alert(t('deleteTitle'), t('deleteBody'), [
                { text: t('cancel'), style: 'cancel' },
                {
                  text: t('delete'),
                  style: 'destructive',
                  onPress: () =>
                    remove.mutate(place.id, {
                      onSuccess: () => {
                        toast.success(t('deleted'));
                        router.back();
                      },
                      onError,
                    }),
                },
              ])
            }
          />
        </Section>
      ) : null}
    </Screen>
  );
}
