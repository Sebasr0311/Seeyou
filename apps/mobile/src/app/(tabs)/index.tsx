import { Camera, GeoJSONSource, Layer, Map, UserLocation, type CameraRef } from '@maplibre/maplibre-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Bell, LocateFixed, PauseCircle, Radio, Scan, Siren, Users } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/core/api/api';
import { useApiMutation, useAudience, useMe, useNotifications, useVisiblePeople } from '@/core/api/hooks';
import { useMapStyle } from '@/features/map/hooks/useMapStyle';
import { useStrings } from '@/core/i18n/i18n';
import { qk } from '@/core/query/query-client';
import { useAppTheme } from '@/core/theme/theme';
import { elevation, radius, spacing } from '@/core/theme/tokens';
import { useEngineStatus } from '@/features/location/engine/location-engine';
import { boundsOf } from '@/features/location/domain/geo';
import { PeopleSheet } from '@/features/map/components/PeopleSheet';
import { useDevicePosition } from '@/features/map/hooks/useDevicePosition';
import { LivePersonMarker } from '@/features/map/components/LivePersonMarker';
import { MapLoadError, MapLoadingPlaceholder } from '@/features/map/components/MapStatusOverlay';
import { PersonPanel } from '@/features/map/components/PersonPanel';
import { swapEntering, swapExiting } from '@/features/map/components/swap-transitions';
import { isInBounds, type ViewBounds } from '@/features/map/domain/marker-glide';
import { accuracyFeatures, sortPeople, toPersonView } from '@/features/map/domain/person-view';
import { mapStrings } from '@/features/map/strings';
import { useNow } from '@/shared/hooks/useNow';
import { Button, haptic, IconButton, PressableScale, Text, toast } from '@/shared/ui';
import { uiStrings } from '@/shared/ui/strings';

/** Fallback view before any fix is known (no location is ever invented). */
const WORLD_VIEW = { center: [-74.08, 4.6] as [number, number], zoom: 2.5 };
const TAB_BAR_SPACE = 104;
/** If the style never finishes loading (stalled network), surface the error card. */
const MAP_LOAD_TIMEOUT_MS = 15_000;

export default function MapScreen() {
  const t = useStrings(mapStrings);
  const tu = useStrings(uiStrings);
  const { colors, dark } = useAppTheme();
  const { mapStyle, ready: styleReady, retry: retryStyle } = useMapStyle();
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);
  const now = useNow(10_000);

  const me = useMe();
  const visible = useVisiblePeople();
  const audience = useAudience();
  const notifications = useNotifications();
  const last = useEngineStatus((s) => s.last);
  const isSource = useEngineStatus((s) => s.isLocationSource);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { focus } = useLocalSearchParams<{ focus?: string }>();

  const units = me.data?.settings.units ?? 'metric';
  const paused = me.data?.settings.sharing_paused ?? false;
  // Engine fix when sharing; otherwise a one-shot device read just to frame the map.
  const device = useDevicePosition(!last);
  const myPos = last ? { latitude: last.latitude, longitude: last.longitude } : device;

  const people = useMemo(
    () => sortPeople((visible.data ?? []).map((p) => toPersonView(p, myPos, now))),
    // Distance is refreshed with `now`; avoid recomputing for every sub-metre fix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible.data, now, myPos?.latitude.toFixed(4), myPos?.longitude.toFixed(4)],
  );
  const located = useMemo(() => people.filter((p) => p.lngLat), [people]);
  const selected = people.find((p) => p.id === selectedId) ?? null;
  const accuracy = useMemo(() => accuracyFeatures(located), [located]);
  const unread = (notifications.data ?? []).filter((n) => !n.read_at).length;
  const audienceCount = audience.data?.length ?? 0;

  const resume = useApiMutation(() => api.setPaused(false), [qk.me, qk.audience]);

  // Drop the selection if that person stops sharing.
  useEffect(() => {
    if (selectedId && !people.some((p) => p.id === selectedId)) setSelectedId(null);
  }, [people, selectedId]);

  // Measured height of whatever sits at the bottom (panel, strip or empty card),
  // so the rail and camera padding never end up hidden behind it.
  const [bottomHeight, setBottomHeight] = useState(0);
  const onBottomLayout = useCallback((e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    setBottomHeight((prev) => (Math.abs(prev - h) > 1 ? h : prev));
  }, []);
  const bottomPadding = bottomHeight > 0 ? bottomHeight : TAB_BAR_SPACE + insets.bottom + (selected ? 230 : 80);
  // Selecting swaps the sheet for the taller person panel, so never pad less than the panel estimate.
  const selectBottomPadding = Math.max(bottomHeight, TAB_BAR_SPACE + insets.bottom + 200);

  const fitAll = useCallback(() => {
    const pts = located.map((p) => ({ latitude: p.lngLat![1], longitude: p.lngLat![0] }));
    if (myPos) pts.push(myPos);
    if (pts.length === 0) return;
    if (pts.length === 1) {
      camera.current?.flyTo({ center: [pts[0]!.longitude, pts[0]!.latitude], zoom: 14.5, duration: 900 });
      return;
    }
    const b = boundsOf(pts, 0.2);
    if (!b) return;
    camera.current?.fitBounds(b, {
      padding: { top: insets.top + 90, bottom: bottomPadding, left: 48, right: 72 },
      duration: 900,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [located, myPos?.latitude, myPos?.longitude, insets.top, bottomPadding]);

  // Frame everyone once, the first time data arrives. Camera commands issued
  // before the style finishes loading are dropped natively, so wait for it.
  const [mapReady, setMapReady] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [mapAttempt, setMapAttempt] = useState(0);
  const [viewBounds, setViewBounds] = useState<ViewBounds | null>(null);
  const framed = useRef(false);

  useEffect(() => {
    if (mapReady || mapFailed) return;
    const id = setTimeout(() => setMapFailed(true), MAP_LOAD_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [mapReady, mapFailed, mapAttempt]);

  const retryMap = useCallback(() => {
    haptic('light');
    framed.current = false;
    setMapFailed(false);
    setMapReady(false);
    setMapAttempt((n) => n + 1);
    retryStyle();
  }, [retryStyle]);
  useEffect(() => {
    if (framed.current || !mapReady) return;
    if (located.length > 0 || myPos) {
      // Only mark as framed once it actually ran: layout changes in the debounce
      // window re-run this effect and would otherwise cancel the only attempt.
      const id = setTimeout(() => {
        framed.current = true;
        fitAll();
      }, 350);
      return () => clearTimeout(id);
    }
  }, [located.length, myPos, fitAll, mapReady]);

  // Native marker taps can also bubble a map press; ignore it right after a selection.
  const lastSelectAt = useRef(0);
  const select = useCallback(
    (id: string) => {
      lastSelectAt.current = Date.now();
      haptic('selection');
      setSelectedId(id);
      const p = people.find((x) => x.id === id);
      if (p?.lngLat) {
        camera.current?.easeTo({
          center: p.lngLat,
          zoom: p.approximate ? 13 : 15.5,
          duration: 650,
          padding: { top: 0, bottom: selectBottomPadding, left: 0, right: 0 },
        });
      }
    },
    [people, selectBottomPadding],
  );

  // Deep focus from other screens (person detail → "View on map").
  useEffect(() => {
    if (!focus || !located.some((p) => p.id === focus)) return;
    select(focus);
    router.setParams({ focus: undefined });
  }, [focus, located, select]);

  const openInvite = useCallback(() => router.push('/invite'), []);

  const recenter = () => {
    if (!myPos) {
      toast.info(t('noLocation'));
      return;
    }
    setSelectedId(null);
    camera.current?.flyTo({ center: [myPos.longitude, myPos.latitude], zoom: 15.5, duration: 700 });
  };

  const statusLabel = paused
    ? t('paused')
    : !isSource
      ? t('notSource')
      : audienceCount > 0
        ? t('sharingWith', { n: audienceCount })
        : t('sharingNone');
  const statusColor = paused ? colors.warning : audienceCount > 0 && isSource ? colors.success : colors.textTertiary;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {styleReady ? (
        <Map
          key={mapAttempt}
          style={StyleSheet.absoluteFill}
          mapStyle={mapStyle}
          logo={false}
          attribution
          attributionPosition={{ bottom: bottomPadding + 8, left: 8 }}
          compass={false}
          onDidFinishLoadingStyle={() => {
            setMapFailed(false);
            setMapReady(true);
          }}
          onDidFailLoadingMap={() => setMapFailed(true)}
          onRegionDidChange={(e) => setViewBounds(e.nativeEvent.bounds as ViewBounds)}
          onPress={() => {
            if (Date.now() - lastSelectAt.current > 400) setSelectedId(null);
          }}
        >
          <Camera ref={camera} initialViewState={WORLD_VIEW} />

          <GeoJSONSource id="accuracy" data={accuracy}>
            <Layer
              type="fill"
              id="accuracy-fill"
              paint={{
                'fill-color': ['case', ['==', ['get', 'approximate'], 1], colors.warning, colors.primary],
                'fill-opacity': ['case', ['==', ['get', 'approximate'], 1], 0.1, 0.12],
              }}
            />
            <Layer
              type="line"
              id="accuracy-line"
              paint={{
                'line-color': ['case', ['==', ['get', 'approximate'], 1], colors.warning, colors.primary],
                'line-opacity': 0.35,
                'line-width': 1,
                'line-dasharray': [2, 2],
              }}
            />
          </GeoJSONSource>

          <UserLocation animated accuracy heading />

          {located.map((p) => (
            <LivePersonMarker
              key={p.id}
              person={p}
              selected={p.id === selectedId}
              onScreen={isInBounds(p.lngLat!, viewBounds)}
              onSelect={select}
            />
          ))}
        </Map>
      ) : null}

      {!mapReady && !mapFailed ? <MapLoadingPlaceholder /> : null}

      {/* Top bar: sharing status + notifications */}
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + spacing.sm }]}>
        {/* Wait for real data so the chip never flashes a wrong "not sharing" state. */}
        {me.isSuccess && audience.isSuccess ? (
          <Animated.View entering={FadeInDown.delay(80).springify().damping(18)} style={styles.statusWrap}>
            <PressableScale
              onPress={() => (paused ? resume.mutate(undefined) : router.push('/privacy'))}
              accessibilityRole="button"
              accessibilityLabel={paused ? `${statusLabel}. ${t('resume')}` : statusLabel}
              style={[
                styles.status,
                { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: dark ? 1 : 0 },
                elevation(2, colors.shadow),
              ]}
            >
              {paused ? <PauseCircle size={16} color={statusColor} /> : <Radio size={16} color={statusColor} />}
              <Text
                variant="callout"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                maxFontSizeMultiplier={1.3}
                style={styles.statusText}
              >
                {statusLabel}
              </Text>
              {paused && (
                <Text variant="callout" tone="accent" maxFontSizeMultiplier={1.3}>
                  {t('resume')}
                </Text>
              )}
            </PressableScale>
          </Animated.View>
        ) : (
          <View />
        )}
        <IconButton
          icon={Bell}
          floating
          badge={unread}
          onPress={() => router.push('/notifications')}
          accessibilityLabel={t('notifications')}
        />
      </View>

      {mapFailed ? <MapLoadError onRetry={retryMap} top={insets.top + spacing.sm + 56} /> : null}

      {/* Right rail */}
      <Animated.View
        entering={FadeIn.delay(200)}
        pointerEvents="box-none"
        style={[styles.rail, { bottom: bottomPadding + spacing.sm }]}
      >
        <IconButton
          icon={Siren}
          variant="danger"
          floating
          onPress={() => router.push('/sos')}
          accessibilityLabel={t('sos')}
        />
        {located.length > 0 && <IconButton icon={Users} floating onPress={fitAll} accessibilityLabel={t('fitAll')} />}
        <IconButton icon={LocateFixed} floating onPress={recenter} accessibilityLabel={t('recenter')} />
      </Animated.View>

      {/* Bottom: selection panel, people strip or empty state */}
      <View
        pointerEvents="box-none"
        onLayout={onBottomLayout}
        style={[styles.bottom, { paddingBottom: TAB_BAR_SPACE + insets.bottom }]}
      >
        {selected ? (
          <Animated.View
            key={`panel-${selected.id}`}
            entering={swapEntering(reduceMotion)}
            exiting={swapExiting}
            style={styles.panelWrap}
          >
            <PersonPanel
              key={selected.id}
              person={selected}
              now={now}
              units={units}
              onClose={() => setSelectedId(null)}
            />
          </Animated.View>
        ) : people.length > 0 ? (
          <Animated.View key="sheet" entering={swapEntering(reduceMotion)} exiting={swapExiting}>
            <PeopleSheet people={people} now={now} units={units} onSelect={select} onInvite={openInvite} />
          </Animated.View>
        ) : visible.isSuccess ? (
          <Animated.View
            entering={FadeInDown.springify().damping(18)}
            style={[
              styles.empty,
              { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: dark ? 1 : 0 },
              elevation(3, colors.shadow),
            ]}
          >
            <Text variant="headline">{t('emptyTitle')}</Text>
            <Text variant="footnote" tone="secondary">
              {t('emptyBody')}
            </Text>
            <View style={styles.emptyActions}>
              <Button label={t('invite')} size="md" style={styles.flex} onPress={() => router.push('/invite')} />
              <IconButton
                icon={Scan}
                variant="soft"
                size={48}
                onPress={() => router.push('/scan')}
                accessibilityLabel={tu('scan')}
              />
            </View>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  // The chip takes the room left of the bell instead of a fixed max width.
  statusWrap: { flex: 1, flexDirection: 'row' },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    maxWidth: '100%',
    flexShrink: 1,
  },
  statusText: { flexShrink: 1 },
  rail: { position: 'absolute', right: spacing.lg, gap: spacing.sm, alignItems: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  panelWrap: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  empty: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.xxl,
    gap: spacing.sm,
  },
  emptyActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs, alignItems: 'center' },
  flex: { flex: 1 },
});
