import { describe, expect, test } from 'vitest';
import { deviceProblems, defineDevice } from '../src/device.ts';

describe('defineDevice', () => {
  test('берёт только отмеченные устройства и держит порядок camera, microphone', () => {
    expect(defineDevice({ microphone: true, camera: true }).names).toEqual(['camera', 'microphone']);
    expect(defineDevice({ camera: true }).names).toEqual(['camera']);
    expect(defineDevice({}).names).toEqual([]);
  });

  test('чужое имя называет device.ts', () => {
    expect(deviceProblems(['camera', 'Geolocation'])).toEqual(['device.ts: "Geolocation": нужно camera или microphone']);
    expect(deviceProblems(undefined)).toEqual([]);
  });
});
