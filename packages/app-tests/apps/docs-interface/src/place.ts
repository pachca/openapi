/** Где сотрудник сейчас. `null`, если он не разрешил или место не определилось. */
export const place = (): Promise<GeolocationCoordinates | null> =>
  new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(coords),
      () => resolve(null),
      { timeout: 10_000 },
    ),
  );
