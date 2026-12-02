import { cloneElement, type CSSProperties, type JSX, type ReactElement, type Ref } from "react";
import { cx } from "./cx.js";

type Props = { className?: string; style?: CSSProperties; ref?: Ref<never> } & Record<string, unknown>;

const isHandler = (name: string, value: unknown): value is (...args: unknown[]) => unknown =>
  /^on[A-Z]/.test(name) && typeof value === "function";

/** Отдать свой вид чужому элементу (ссылке роутера): классы и стили складываются, обработчики вызываются оба. */
export function withRender(render: ReactElement, props: Props): JSX.Element {
  const own = render.props as Props;
  const merged: Props = { ...props };
  for (const [name, value] of Object.entries(own)) {
    const ours = props[name];
    if (value === undefined) continue;
    if (isHandler(name, value) && isHandler(name, ours)) {
      merged[name] = (...args: unknown[]) => {
        value(...args);
        ours(...args);
      };
    } else merged[name] = value;
  }
  merged.className = cx(props.className, own.className);
  merged.style = { ...props.style, ...own.style };
  return cloneElement(render, merged, own.children === undefined ? (props.children as never) : (own.children as never));
}
