import { describe, expect, it } from 'vitest';
import { interpolate } from './interpolate';

describe('interpolate', () => {
  it('replaces variables and leaves unknown ones visible', () => {
    expect(interpolate('Hola {name}', { name: 'Ana' })).toBe('Hola Ana');
    expect(interpolate('Hola {name}')).toBe('Hola {name}');
    expect(interpolate('Hola {other}', { name: 'Ana' })).toBe('Hola {other}');
  });

  it('picks singular or plural forms from a numeric variable', () => {
    const tpl = 'Enviada a {count} {count|contacto|contactos}';
    expect(interpolate(tpl, { count: 1 })).toBe('Enviada a 1 contacto');
    expect(interpolate(tpl, { count: 0 })).toBe('Enviada a 0 contactos');
    expect(interpolate(tpl, { count: 3 })).toBe('Enviada a 3 contactos');
  });

  it('keeps plural markers untouched when the variable is missing', () => {
    expect(interpolate('{n|uno|varios}')).toBe('{n|uno|varios}');
  });
});
