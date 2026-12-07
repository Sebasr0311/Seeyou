import { describe, expect, it } from 'vitest';
import { tuneMapStyle, type MapStyleLike } from './map-style';

const nameExpr = ['coalesce', ['get', 'name_en'], ['get', 'name']];

function style(): MapStyleLike {
  return {
    version: 8,
    sources: {},
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#fff' } },
      {
        id: 'poi_transit',
        type: 'symbol',
        filter: ['match', ['get', 'class'], ['airport', 'bus', 'rail'], true, false],
        layout: { 'text-field': nameExpr },
      },
      { id: 'poi_r1', type: 'symbol', minzoom: 15, layout: { 'text-field': nameExpr } },
      { id: 'label_city', type: 'symbol', layout: { 'text-field': nameExpr } },
      { id: 'highway-shield-non-us', type: 'symbol', layout: { 'text-field': ['to-string', ['get', 'ref']] } },
      { id: 'road_one_way_arrow', type: 'symbol', layout: { 'icon-image': 'arrow' } },
    ],
  };
}

const layer = (s: MapStyleLike, id: string) => s.layers.find((l) => l.id === id);

describe('tuneMapStyle', () => {
  it('drops bus stops but keeps rail stations and airports', () => {
    const out = tuneMapStyle(style(), 'es');
    expect(layer(out, 'poi_transit')?.filter).toEqual([
      'all',
      ['match', ['get', 'class'], ['airport', 'bus', 'rail'], true, false],
      ['!=', ['get', 'class'], 'bus'],
    ]);
  });

  it('prefers names in the app language, falling back to the local name', () => {
    const out = tuneMapStyle(style(), 'es');
    expect(layer(out, 'label_city')?.layout?.['text-field']).toEqual([
      'coalesce',
      ['get', 'name:es'],
      ['get', 'name'],
      ['get', 'name_en'],
    ]);
    const en = tuneMapStyle(style(), 'en');
    expect(layer(en, 'poi_r1')?.layout?.['text-field']).toEqual([
      'coalesce',
      ['get', 'name:en'],
      ['get', 'name'],
      ['get', 'name_en'],
    ]);
  });

  it('leaves shields and non-text symbols untouched', () => {
    const out = tuneMapStyle(style(), 'es');
    expect(layer(out, 'highway-shield-non-us')?.layout?.['text-field']).toEqual(['to-string', ['get', 'ref']]);
    expect(layer(out, 'road_one_way_arrow')?.layout).toEqual({ 'icon-image': 'arrow' });
  });

  it('shows fewer minor POIs by delaying them one zoom level', () => {
    expect(layer(tuneMapStyle(style(), 'es'), 'poi_r1')?.minzoom).toBe(16);
  });

  it('does not mutate the input style', () => {
    const input = style();
    const snapshot = JSON.stringify(input);
    tuneMapStyle(input, 'es');
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});
