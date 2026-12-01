import { Component, type ReactNode } from "react";
import { errorText } from "./errors";

/** Отказ запроса закрывает только свой блок, а не весь экран. */
export class Boundary extends Component<{ children: ReactNode }, { error?: Error }> {
  override state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override render() {
    return this.state.error ? <p>{errorText(this.state.error)}</p> : this.props.children;
  }
}
