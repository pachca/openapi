import { describe, expect, test } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { deviceWarnings } from '../src/build/index.ts';
import { deviceProblems, defineDevice } from '../src/device.ts';

describe('defineDevice', () => {
  test('берёт только отмеченные устройства и держит порядок camera, geolocation, microphone', () => {
    expect(defineDevice({ microphone: true, geolocation: true, camera: true }).names).toEqual(['camera', 'geolocation', 'microphone']);
    expect(defineDevice({ camera: true }).names).toEqual(['camera']);
    expect(defineDevice({}).names).toEqual([]);
  });

  test('чужое имя называет device.ts', () => {
    expect(deviceProblems(['camera', 'Usb'])).toEqual(['device.ts: "Usb": нужно camera, geolocation или microphone']);
    expect(deviceProblems(['Geolocation'])).toEqual([]);
    expect(deviceProblems(undefined)).toEqual([]);
  });
});

describe('check: вложенные окна в приложении с device.ts', () => {
  const app = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'device-warn-'));
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return dir;
  };
  test('iframe, srcdoc и window.open с device.ts дают предупреждение', () => {
    const dir = app({
      'device.ts': 'export default defineDevice({ camera: true })',
      'src/App.tsx': 'export const A = () => <iframe srcDoc="x" />',
      'src/open.ts': 'window.open("https://example.com")',
      'src/ok.ts': 'export const x = 1',
    });
    try {
      const [w, ...rest] = deviceWarnings(dir);
      expect(rest).toEqual([]);
      expect(w).toMatch(/^src\/(App\.tsx|open\.ts) и ещё 1: вложенное окно/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  test('без device.ts вложенные окна не предупреждают', () => {
    const dir = app({ 'src/App.tsx': 'document.createElement("iframe")' });
    try {
      expect(deviceWarnings(dir)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
