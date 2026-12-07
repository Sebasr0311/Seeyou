import { History } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useHistory, useMe } from '@/core/api/hooks';
import type { Me } from '@/core/api/types';
import { localeTag, useLang, useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { Choice, Choices } from '@/features/places/components/Choices';
import { PlaceMap } from '@/features/places/components/PlaceMap';
import { useActionError } from '@/features/places/components/feedback';
import { historySegments, historyStats } from '@/features/trips/domain/history';
import { tripsStrings } from '@/features/trips/strings';
import { formatDistance, formatDuration } from '@/shared/domain/format';
import { Button, Card, EmptyState, Screen, Section, Skeleton, Text, toast } from '@/shared/ui';

export default function HistoryScreen() {
  const t = useStrings(tripsStrings);
  const me = useMe();
  return (
    <Screen title={t('historyTitle')} subtitle={t('historyPrivacy')} nav="close">
      {me.isPending ? (
        <Section>
          <Skeleton height={300} />
        </Section>
      ) : me.isError ? (
        <Section>
          <EmptyState
            icon={History}
            title={t('error')}
            action={
              <Button
                label={t('retry')}
                onPress={() => {
                  void me.refetch();
                }}
              />
            }
          />
        </Section>
      ) : (
        <HistorySettings me={me.data} />
      )}
    </Screen>
  );
}

function HistorySettings({ me }: { me: Me }) {
  const t = useStrings(tripsStrings);
  const onError = useActionError();
  const [retention, setRetention] = useState<1 | 7 | 30>(me.settings.retention_days);
  const settings = useApiMutation(api.updateSettings, [qk.me]);
  return (
    <>
      <Section title={t('retention')}>
        <Choices>
          {([1, 7, 30] as const).map((days) => (
            <Choice
              key={days}
              label={t(days === 1 ? 'days1' : days === 7 ? 'days7' : 'days30')}
              selected={retention === days}
              disabled={settings.isPending}
              onPress={() => {
                if (!me.settings.history_enabled) {
                  setRetention(days);
                  return;
                }
                settings.mutate(
                  { retention_days: days },
                  {
                    onSuccess: () => {
                      setRetention(days);
                      toast.success(t('retentionSaved'));
                    },
                    onError,
                  },
                );
              }}
            />
          ))}
        </Choices>
      </Section>
      {me.settings.history_enabled ? (
        <HistoryBody units={me.settings.units} />
      ) : (
        <Section>
          <EmptyState
            icon={History}
            title={t('historyOff')}
            body={t('historyOffBody')}
            action={
              <Button
                testID="enable-history"
                label={t('enable')}
                loading={settings.isPending}
                onPress={() =>
                  settings.mutate(
                    { history_enabled: true, retention_days: retention },
                    { onSuccess: () => toast.success(t('enabled')), onError },
                  )
                }
              />
            }
          />
        </Section>
      )}
    </>
  );
}

function HistoryBody({ units }: { units: Me['settings']['units'] }) {
  const t = useStrings(tripsStrings);
  const lang = useLang();
  const onError = useActionError();
  const [day, setDay] = useState(() => new Date());
  const query = useHistory(day);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    return d;
  });
  const segments = useMemo(() => historySegments(query.data ?? []), [query.data]);
  const stats = useMemo(() => historyStats(segments), [segments]);
  const remove = useApiMutation(() => api.deleteHistory(), [['history']]);
  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing.xl, gap: spacing.sm, paddingBottom: spacing.xl }}
      >
        {days.map((d, i) => {
          const label =
            i === 0 ? t('today') : d.toLocaleDateString(localeTag(lang), { weekday: 'short', day: 'numeric' });
          return (
            <Choice
              key={d.toISOString()}
              label={label}
              selected={d.toDateString() === day.toDateString()}
              onPress={() => setDay(d)}
            />
          );
        })}
      </ScrollView>
      {query.isPending ? (
        <Section>
          <Skeleton height={320} />
          <Skeleton height={100} style={{ marginTop: spacing.lg }} />
        </Section>
      ) : query.isError ? (
        <Section>
          <EmptyState
            icon={History}
            title={t('error')}
            action={
              <Button
                label={t('retry')}
                onPress={() => {
                  void query.refetch();
                }}
              />
            }
          />
        </Section>
      ) : (
        <>
          <Section>
            {stats.count ? (
              <PlaceMap key={day.toDateString()} segments={segments} height={320} />
            ) : (
              <EmptyState icon={History} title={t('noPoints')} body={t('noPointsBody')} />
            )}
          </Section>
          <Section>
            <Card style={{ gap: spacing.md }}>
              <View style={{ flexDirection: 'row', gap: spacing.lg, flexWrap: 'wrap' }}>
                <View>
                  <Text variant="caption" tone="secondary">
                    {t('distance')}
                  </Text>
                  <Text variant="title" tabular>
                    {formatDistance(stats.distance, units)}
                  </Text>
                </View>
                <View>
                  <Text variant="caption" tone="secondary">
                    {t('moving')}
                  </Text>
                  <Text variant="title" tabular>
                    {formatDuration(stats.movingMs)}
                  </Text>
                </View>
              </View>
              <Text variant="callout" tone="secondary">
                {t('pointCount', { count: stats.count })}
              </Text>
              <Text variant="footnote" tone="secondary">
                {t('mapGaps')}
              </Text>
            </Card>
          </Section>
        </>
      )}
      <Section>
        <Button
          testID="delete-history"
          label={t('deleteHistory')}
          variant="dangerSoft"
          loading={remove.isPending}
          onPress={() =>
            Alert.alert(t('deleteTitle'), t('deleteBody'), [
              { text: t('cancel'), style: 'cancel' },
              {
                text: t('deleteHistory'),
                style: 'destructive',
                onPress: () => remove.mutate(undefined, { onSuccess: () => toast.success(t('deleted')), onError }),
              },
            ])
          }
        />
      </Section>
    </>
  );
}
