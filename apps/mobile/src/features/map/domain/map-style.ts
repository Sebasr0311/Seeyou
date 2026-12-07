/**
 * Client-side tuning of the OpenFreeMap (OpenMapTiles schema) styles so the map
 * reads like a people-finder map: detailed streets and buildings, but without
 * transit clutter, and with labels in the app language.
 */

type Expression = unknown;

export interface MapLayerLike {
  id: string;
  type: string;
  minzoom?: number;
  filter?: Expression;
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface MapStyleLike {
  version: number;
  layers: MapLayerLike[];
  [key: string]: unknown;
}

/** POI layers whose low-rank entries get pushed one zoom level further in. */
const MINOR_POI_LAYERS = new Set(['poi_r1', 'poi_r7', 'poi_r20']);
const TRANSIT_LAYERS = new Set(['poi_transit']);

function referencesName(expr: Expression): boolean {
  return JSON.stringify(expr ?? null).includes('"name');
}

export function tuneMapStyle<S extends MapStyleLike>(style: S, lang: 'es' | 'en'): S {
  const localized = ['coalesce', ['get', `name:${lang}`], ['get', 'name'], ['get', 'name_en']];
  const layers = style.layers.map((layer): MapLayerLike => {
    if (layer.type !== 'symbol') return layer;
    let next: MapLayerLike = layer;
    if (TRANSIT_LAYERS.has(layer.id)) {
      const busFree = ['!=', ['get', 'class'], 'bus'];
      next = { ...next, filter: layer.filter ? ['all', layer.filter, busFree] : busFree };
    }
    if (MINOR_POI_LAYERS.has(layer.id) && typeof layer.minzoom === 'number') {
      next = { ...next, minzoom: layer.minzoom + 1 };
    }
    const textField = layer.layout?.['text-field'];
    if (textField !== undefined && referencesName(textField)) {
      next = { ...next, layout: { ...layer.layout, 'text-field': localized } };
    }
    return next;
  });
  return { ...style, layers };
}
