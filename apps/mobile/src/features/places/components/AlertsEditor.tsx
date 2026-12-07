import { useState } from 'react';
import { View } from 'react-native';
import { Users } from 'lucide-react-native';
import { api } from '@/core/api/api';
import { useApiMutation, useContacts, useMe } from '@/core/api/hooks';
import type { GeofenceEventType, Place } from '@/core/api/types';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { spacing } from '@/core/theme/tokens';
import { Avatar, Button, Card, EmptyState, Segmented, Skeleton, Text, toast } from '@/shared/ui';
import { placesStrings } from '../strings';
import { Choice, Choices } from './Choices';
import { RuleRow } from './RuleRow';
import { useActionError } from './feedback';

export function AlertsEditor({ place }: { place: Place }) {
  const t = useStrings(placesStrings);
  const contacts = useContacts();
  const me = useMe();
  const onError = useActionError();
  const [contactId, setContactId] = useState<string | null>(null);
  const [direction, setDirection] = useState<'me' | 'contact'>('me');
  const [event, setEvent] = useState<GeofenceEventType>('both');
  const contact = contacts.data?.find((c) => c.id === contactId);
  const create = useApiMutation(api.requestGeofence, [qk.places, qk.geofenceRequests]);
  const revoke = useApiMutation(api.revokeGeofence, [qk.places, qk.geofenceRequests]);
  const busy = create.isPending || revoke.isPending;
  return (
    <View style={{ gap: spacing.lg }}>
      <Card>
        {place.rules.length ? (
          place.rules.map((rule) => (
            <RuleRow
              key={rule.id}
              rule={rule}
              busy={busy}
              revoke={
                me.data &&
                (place.is_owner ||
                  rule.subject_id === me.data.id ||
                  rule.recipient_id === me.data.id ||
                  rule.requested_by === me.data.id)
                  ? () => revoke.mutate(rule.id, { onSuccess: () => toast.success(t('revokedMessage')), onError })
                  : undefined
              }
            />
          ))
        ) : (
          <Text variant="callout" tone="secondary">
            {t('noAlerts')}
          </Text>
        )}
      </Card>
      <Text variant="headline">{t('addAlert')}</Text>
      {contacts.isPending || me.isPending ? (
        <Skeleton height={100} />
      ) : contacts.isError || me.isError ? (
        <EmptyState
          icon={Users}
          title={t('error')}
          action={
            <Button
              label={t('retry')}
              onPress={() => {
                void contacts.refetch();
                void me.refetch();
              }}
            />
          }
        />
      ) : !contacts.data.length ? (
        <EmptyState icon={Users} title={t('noContacts')} body={t('noContactsBody')} />
      ) : (
        <>
          <Text variant="caption" tone="secondary">
            {t('contact')}
          </Text>
          <Choices>
            {contacts.data.map((c) => (
              <Choice
                key={c.id}
                label={c.display_name}
                selected={c.id === contactId}
                disabled={busy}
                onPress={() => setContactId(c.id)}
              >
                <Avatar name={c.display_name} hue={c.avatar_hue} path={c.avatar_path} size={32} />
              </Choice>
            ))}
          </Choices>
          <Text variant="caption" tone="secondary">
            {t('direction')}
          </Text>
          <Choices>
            <Choice
              label={t('notifyMe')}
              selected={direction === 'me'}
              disabled={busy}
              onPress={() => setDirection('me')}
            />
            <Choice
              label={t('notifyContact')}
              selected={direction === 'contact'}
              disabled={busy}
              onPress={() => setDirection('contact')}
            />
          </Choices>
          {contact ? (
            <Card tone="primary">
              <Text variant="callout">
                {t(direction === 'me' ? 'notifyMeBody' : 'notifyContactBody', { name: contact.display_name })}
              </Text>
            </Card>
          ) : null}
          <Text variant="caption" tone="secondary">
            {t('event')}
          </Text>
          <Segmented
            value={event}
            onChange={setEvent}
            options={(['arrival', 'departure', 'both'] as const).map((value) => ({ value, label: t(value) }))}
          />
          <Button
            testID="create-place-alert"
            label={t('addAlert')}
            loading={create.isPending}
            disabled={busy || !contact || !me.data}
            onPress={() => {
              if (!contact || !me.data) return;
              create.mutate(
                {
                  placeId: place.id,
                  subjectId: direction === 'me' ? contact.id : me.data.id,
                  recipientId: direction === 'me' ? me.data.id : contact.id,
                  event,
                },
                { onSuccess: () => toast.success(t('alertAdded')), onError },
              );
            }}
          />
        </>
      )}
    </View>
  );
}
