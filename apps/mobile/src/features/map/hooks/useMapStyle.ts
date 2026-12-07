import type { ComponentProps } from 'react';
import type { Map } from '@maplibre/maplibre-react-native';
import { useQuery } from '@tanstack/react-query';
import { env } from '@/core/config/env';
import { useLang } from '@/core/i18n/i18n';
import { useAppTheme } from '@/core/theme/theme';
import { tuneMapStyle, type MapStyleLike } from '../domain/map-style';

const FETCH_TIMEOUT_MS = 4000;

async function fetchStyle(url: string): Promise<MapStyleLike> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`map style ${res.status}`);
    return (await res.json()) as MapStyleLike;
  } finally {
    clearTimeout(timer);
  }
}

type MapStyleProp = ComponentProps<typeof Map>['mapStyle'];

/**
 * Theme- and language-aware map style. Resolves to the tuned style JSON, or to
 * the raw style URL if it cannot be fetched, so the map always renders.
 * `ready` stays false until one of the two is known, to avoid a style swap
 * (and visible flash) right after the map mounts. `retry` refetches the style
 * after a failure.
 */
export function useMapStyle(): { mapStyle: MapStyleProp; ready: boolean; retry: () => void } {
  const { dark } = useAppTheme();
  const lang = useLang();
  const url = dark ? env.mapStyleDark : env.mapStyleLight;
  const q = useQuery({
    queryKey: ['map-style', url, lang],
    queryFn: async () => tuneMapStyle(await fetchStyle(url), lang),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  });
  const retry = () => {
    void q.refetch();
  };
  if (q.data) return { mapStyle: q.data as unknown as MapStyleProp, ready: true, retry };
  // While a retry is in flight, report not ready so the map remounts with the fresh result.
  return { mapStyle: url, ready: q.isError && !q.isFetching, retry };
}
