import { router } from 'expo-router';
import { Plus, ScanLine, Search, UserPlus, Users } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useCircles, useContacts, useVisiblePeople } from '@/core/api/hooks';
import { useStrings } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { radius, spacing } from '@/core/theme/tokens';
import { toPersonView, type PersonView } from '@/features/map/domain/person-view';
import { ContactRow } from '@/features/people/components/ContactRow';
import { filterContacts, sortContacts } from '@/features/people/domain/contacts';
import { peopleStrings } from '@/features/people/strings';
import { useNow } from '@/shared/hooks/useNow';
import {
  Avatar,
  Button,
  EmptyState,
  IconButton,
  PressableScale,
  Screen,
  Section,
  SkeletonRow,
  Text,
  TextField,
} from '@/shared/ui';

export default function PeopleScreen() {
  const t = useStrings(peopleStrings);
  const { colors } = useAppTheme();
  const now = useNow(15_000);
  const contacts = useContacts();
  const circles = useCircles();
  const visible = useVisiblePeople();
  const [query, setQuery] = useState('');

  const list = useMemo(
    () => sortContacts(filterContacts(contacts.data ?? [], query), now),
    [contacts.data, query, now],
  );
  // Presence per person from the same source as the map, so rings agree across tabs.
  const presence = useMemo(() => {
    const byId = new Map<string, PersonView>();
    for (const p of visible.data ?? []) byId.set(p.id, toPersonView(p, null, now));
    return byId;
  }, [visible.data, now]);
  const openContact = useCallback((id: string) => router.push({ pathname: '/person/[id]', params: { id } }), []);
  const total = contacts.data?.length ?? 0;

  const refresh = () => {
    void contacts.refetch();
    void circles.refetch();
  };

  return (
    <Screen
      title={t('title')}
      subtitle={t('subtitle')}
      tabBarInset
      refreshing={contacts.isRefetching}
      onRefresh={refresh}
      right={
        <View style={styles.headerActions}>
          <IconButton
            icon={ScanLine}
            variant="soft"
            onPress={() => router.push('/scan')}
            accessibilityLabel={t('scan')}
          />
          <IconButton
            icon={UserPlus}
            variant="primary"
            onPress={() => router.push('/invite')}
            accessibilityLabel={t('invite')}
          />
        </View>
      }
    >
      {total > 4 && (
        <TextField
          icon={Search}
          placeholder={t('search')}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel={t('search')}
        />
      )}

      <Section
        title={t('circles')}
        action={
          <PressableScale
            onPress={() => router.push('/circles/new')}
            accessibilityRole="button"
            accessibilityLabel={t('newCircle')}
            style={styles.inlineAction}
          >
            <Plus size={16} color={colors.primary} />
            <Text variant="callout" tone="accent">
              {t('newCircle')}
            </Text>
          </PressableScale>
        }
      >
        {(circles.data?.length ?? 0) > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.circles}>
            {circles.data!.map((c, i) => (
              <Animated.View
                key={c.id}
                entering={FadeInDown.delay(i * 40)
                  .springify()
                  .damping(18)}
              >
                <PressableScale
                  onPress={() => router.push({ pathname: '/circle/[id]', params: { id: c.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.name}, ${t('members', { n: c.members.length })}`}
                  style={[styles.circle, { backgroundColor: colors.surface }]}
                >
                  <Text style={styles.emoji}>{c.emoji}</Text>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {c.name}
                  </Text>
                  <View style={styles.stack}>
                    {c.members.slice(0, 4).map((m, idx) => (
                      <Avatar
                        key={m.id}
                        name={m.display_name}
                        hue={m.avatar_hue}
                        path={m.avatar_path}
                        size={24}
                        ring={colors.surface}
                        style={{ marginLeft: idx === 0 ? 0 : -8 }}
                      />
                    ))}
                    <Text variant="caption" tone="tertiary" style={styles.count}>
                      {t('members', { n: c.members.length })}
                    </Text>
                  </View>
                </PressableScale>
              </Animated.View>
            ))}
          </ScrollView>
        ) : (
          <PressableScale
            onPress={() => router.push('/circles/new')}
            accessibilityRole="button"
            accessibilityLabel={t('newCircle')}
            style={[styles.circleEmpty, { borderColor: colors.border }]}
          >
            <Users size={18} color={colors.textSecondary} />
            <Text variant="callout" tone="secondary">
              {t('newCircle')}
            </Text>
          </PressableScale>
        )}
      </Section>

      <Section title={total > 0 ? `${t('contacts')} · ${total}` : t('contacts')}>
        {contacts.isLoading ? (
          <View style={styles.list}>
            {[0, 1, 2].map((i) => (
              <SkeletonRow key={i} />
            ))}
          </View>
        ) : total === 0 ? (
          <EmptyState
            icon={Users}
            title={t('emptyTitle')}
            body={t('emptyBody')}
            action={
              <View style={styles.emptyActions}>
                <Button label={t('invite')} icon={UserPlus} onPress={() => router.push('/invite')} />
                <Button label={t('enterCode')} variant="ghost" onPress={() => router.push('/scan')} />
              </View>
            }
          />
        ) : list.length === 0 ? (
          <Text variant="footnote" tone="secondary" align="center" style={styles.noResults}>
            {t('noResults', { q: query.trim() })}
          </Text>
        ) : (
          <View style={styles.list}>
            {list.map((c, i) => (
              <Animated.View
                key={c.id}
                entering={FadeInDown.delay(Math.min(i, 8) * 35)
                  .springify()
                  .damping(18)}
                layout={LinearTransition.springify().damping(20)}
              >
                <ContactRow contact={c} person={presence.get(c.id) ?? null} now={now} onPress={openContact} />
              </Animated.View>
            ))}
          </View>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', gap: spacing.sm },
  inlineAction: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  circles: { gap: spacing.sm, paddingRight: spacing.lg },
  circle: { width: 150, padding: spacing.md, borderRadius: radius.xl, gap: spacing.xs },
  emoji: { fontSize: 26, lineHeight: 32 },
  stack: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs },
  count: { marginLeft: spacing.xs },
  circleEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 56,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  list: { gap: spacing.sm },
  emptyActions: { gap: spacing.xs, alignSelf: 'stretch' },
  noResults: { paddingVertical: spacing.xl },
});
