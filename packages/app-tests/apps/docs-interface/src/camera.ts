/** Включает камеру и показывает её в `video`. `false`, если сотрудник не разрешил или камеры нет. */
export async function startCamera(video: HTMLVideoElement, onOff: () => void): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, facingMode: "environment" } });
    // Сотрудник отключил камеру: покажите кнопку, которая включит её снова
    stream.getVideoTracks()[0]?.addEventListener("ended", onOff);
    video.srcObject = stream;
    return true;
  } catch {
    return false;
  }
}
