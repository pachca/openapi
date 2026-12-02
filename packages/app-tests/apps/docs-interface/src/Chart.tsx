import { useEffect, useRef } from "react";
import { usePachca } from "@pachca/app-react";

export function Chart({ values }: { values: number[] }) {
  const { theme } = usePachca();
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, 300, 100);
    g.fillStyle = theme === "dark" ? "#6aa5ff" : "#2e7cf6";
    values.forEach((value, i) => g.fillRect(i * 20, 100 - value, 16, value));
  }, [theme, values]);

  return (
    <figure className="chart">
      <canvas ref={canvas} width={300} height={100} />
      <figcaption className="chart-note">Заявки по неделям</figcaption>
    </figure>
  );
}
