import { Component, type ReactNode } from "react";
import { Banner, errorText } from "@pachca/app-react/ui";

/** Отказ запроса закрывает только свой блок, а не весь экран. */
export class Boundary extends Component<{ children: ReactNode }, { error?: Error }> {
  override state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override render() {
    return this.state.error ? <Banner tone="red">{errorText(this.state.error)}</Banner> : this.props.children;
  }
}
