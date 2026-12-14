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

describe('check: вложенные фреймы в приложении с device.ts', () => {
  const warnings = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'device-warn-'));
    try {
      for (const [name, text] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, name)), { recursive: true });
        writeFileSync(join(dir, name), text);
      }
      return deviceWarnings(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const device = { 'device.ts': 'export default defineDevice({ camera: true })' };

  test('один файл называется целиком', () => {
    expect(warnings({ ...device, 'src/frame.ts': 'document.createElement("iframe")' })).toEqual([
      'src/frame.ts: вложенный фрейм (iframe, srcdoc) в приложении с device.ts. Пачка перезапустит такое приложение без камеры, микрофона и геолокации: уберите вложенные фреймы',
    ]);
  });

  test.each([
    ['src/App.tsx', 'export const A = () => <iframe src="x" />'],
    ['src/deep/view.jsx', 'export const A = () => <div srcDoc="x" />'],
    ['src/lib.mjs', "document.createElement('iframe')"],
    ['index.html', '<body><iframe></iframe></body>'],
    ['public/help.html', '<iframe srcdoc="x"></iframe>'],
  ])('%s предупреждает', (file, text) => {
    expect(warnings({ ...device, [file]: text })).toEqual([expect.stringMatching(new RegExp(`^${file}: вложенный фрейм`))]);
  });

  test('несколько файлов: первый и число остальных', () => {
    expect(warnings({ ...device, 'src/a.tsx': '<iframe />', 'src/b.tsx': '<iframe />' })).toEqual([
      expect.stringMatching(/^src\/[ab]\.tsx и ещё 1: /),
    ]);
  });

  test('window.open, чистый код, без src и без device.ts не предупреждают', () => {
    expect(warnings({ ...device, 'src/open.ts': 'window.open("https://example.com")', 'src/ok.ts': 'export const x = 1' })).toEqual([]);
    expect(warnings(device)).toEqual([]);
    expect(warnings({ 'src/App.tsx': 'document.createElement("iframe")' })).toEqual([]);
  });
});
