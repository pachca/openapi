import { DonutChart, type DonutChartProps } from "./DonutChart.js";

export type PieChartProps<T> = Omit<DonutChartProps<T>, "centerLabel" | "pie">;

/** Круг: доли целого сплошными секторами, с легендой, где значения и доли. Без суммы в центре, для неё есть `DonutChart`. */
export function PieChart<T>(props: PieChartProps<T>) {
  return <DonutChart {...props} pie />;
}
