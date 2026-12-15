import { describe, expect, it } from 'vitest';
import { nextThemePreference, resolveTheme } from './theme';

describe('theme preference helpers', () => {
  it('cycles cleanly between system, light, and dark', () => {
    expect(nextThemePreference('system')).toBe('light');
    expect(nextThemePreference('light')).toBe('dark');
    expect(nextThemePreference('dark')).toBe('system');
  });

  it('resolves system preference from OS media query and honors explicit overrides', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});
