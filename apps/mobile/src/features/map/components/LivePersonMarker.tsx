import { Marker } from '@maplibre/maplibre-react-native';
import { memo } from 'react';
import type { PersonView } from '../domain/person-view';
import { useAnimatedLngLat } from '../hooks/useAnimatedLngLat';
import { PersonMarker } from './PersonMarker';

/**
 * Map marker for one person. Position changes glide from the previous fix
 * (only while the marker is on screen); the avatar pin itself is memoised so
 * glide frames only move the native marker.
 */
export const LivePersonMarker = memo(function LivePersonMarker({
  person,
  selected,
  onScreen,
  onSelect,
}: {
  person: PersonView;
  selected: boolean;
  onScreen: boolean;
  onSelect: (id: string) => void;
}) {
  const lngLat = useAnimatedLngLat(person.lngLat, onScreen);
  if (!lngLat) return null;
  return (
    <Marker
      id={`p-${person.id}`}
      lngLat={lngLat}
      anchor={person.approximate ? 'center' : 'bottom'}
      onPress={() => onSelect(person.id)}
    >
      <PersonMarker person={person} selected={selected} />
    </Marker>
  );
});
