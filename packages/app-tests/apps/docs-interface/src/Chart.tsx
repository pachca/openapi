import { useEffect, useRef } from "react";
import { usePachca } from "@pachca/app-react";

export function Chart({ values }: { values: number[] }) {
  const { theme } = usePachca();
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext("2d");
    if (!el || !g) return;
    g.clearRect(0, 0, 300, 100);
    // Готовый цвет: у canvas в стилях color: var(--pachca-primary).
    // Он читается при каждой отрисовке, график перерисовывается при смене темы и данных
    g.fillStyle = getComputedStyle(el).color;
    values.forEach((value, i) => g.fillRect(i * 20, 100 - value, 16, value));
  }, [theme, values]);

  return (
    <figure className="chart">
      <canvas ref={canvas} width={300} height={100} />
      <figcaption className="chart-note">Заявки по неделям</figcaption>
    </figure>
  );
}
