import { describe, expect, test } from 'vitest';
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
