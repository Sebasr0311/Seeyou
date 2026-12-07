import { describe, expect, it } from 'vitest';
import { deviceLabel, looksLikeRawModel } from './device-label';

describe('looksLikeRawModel', () => {
  it('flags emulator and raw build ids', () => {
    expect(looksLikeRawModel('sdk_gphone64_x86_64')).toBe(true);
    expect(looksLikeRawModel('SDK_gphone')).toBe(true);
    expect(looksLikeRawModel('generic_x86_arm')).toBe(true);
  });

  it('keeps marketing model names', () => {
    expect(looksLikeRawModel('Pixel 8')).toBe(false);
    expect(looksLikeRawModel('iPhone 15 Pro')).toBe(false);
    expect(looksLikeRawModel('Galaxy S24')).toBe(false);
  });
});

describe('deviceLabel', () => {
  it('uses the model when it is a friendly name', () => {
    expect(deviceLabel('Pixel 8', 'android')).toEqual({ title: 'Pixel 8', detail: null });
  });

  it('falls back to the platform name for raw ids and keeps the model as detail', () => {
    expect(deviceLabel('sdk_gphone64_x86_64', 'android')).toEqual({
      title: 'Android',
      detail: 'sdk_gphone64_x86_64',
    });
    expect(deviceLabel('iPhone_x86_sim', 'ios')).toEqual({ title: 'iPhone', detail: 'iPhone_x86_sim' });
  });

  it('returns a null title when nothing useful is known', () => {
    expect(deviceLabel(null, 'web')).toEqual({ title: null, detail: null });
    expect(deviceLabel('  ', 'android')).toEqual({ title: 'Android', detail: null });
    expect(deviceLabel('sdk_web', 'web')).toEqual({ title: null, detail: 'sdk_web' });
  });
});
