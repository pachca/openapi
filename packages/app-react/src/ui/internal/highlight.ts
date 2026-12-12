// Раскраска кода входит в сборку только у приложений с блоками кода, а запускается при первом блоке кода на экране.
// Одна загрузка на все блоки; не загрузилась, следующий блок попробует снова
type Core = typeof import("./highlightCore.js");

let core: Core | undefined;
let loading: Promise<Core> | undefined;

export function loadHighlighter(): Promise<Core> {
  loading ??= import("./highlightCore.js").then(
    (module) => (core = module),
    (error: unknown) => {
      loading = undefined;
      throw error;
    }
  );
  return loading;
}

/** Уже загруженная раскраска, чтобы блок кода, появившийся позже, был раскрашен с первого кадра. */
export const loadedHighlighter = (): Core | undefined => core;
