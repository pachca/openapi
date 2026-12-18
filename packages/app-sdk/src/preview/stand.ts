// Скрипт стенда `/_pachca/stand/`: тема и снимок для всех трёх фреймов сразу. Каждый фрейм грузит приложение заново,
// у каждого свои примеры в памяти.
export {};

type Target = { shot: string } | { path: string };

const frames = Array.from(document.querySelectorAll<HTMLIFrameElement>("iframe[data-frame]"));
const cards = Array.from(document.querySelectorAll<HTMLIFrameElement>("iframe[data-widget]"));
const widthInput = document.getElementById("widget-width") as HTMLInputElement | null;
const widthOutput = document.getElementById("widget-size");
const shotSelect = document.getElementById("shot") as HTMLSelectElement | null;
const pathInput = document.getElementById("path") as HTMLInputElement | null;
const form = document.getElementById("go") as HTMLFormElement | null;
const radios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="theme"]'));

let theme: "light" | "dark" = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
let target: Target = { path: "/" };

const address = () =>
  "shot" in target
    ? `/_pachca/shot/${encodeURIComponent(target.shot)}?theme=${theme}`
    : `/_pachca/shot/?to=${encodeURIComponent(target.path)}&theme=${theme}`;

// Сайдбар и окно получают место кнопки Пачки в углу, как на компьютере, мобильное приложение нет
const load = () => {
  const url = address();
  for (const f of frames) f.src = f.dataset.controls ? `${url}&controls=${encodeURIComponent(f.dataset.controls)}` : url;
  for (const f of cards) f.src = `/_pachca/widget/${f.dataset.widget}?theme=${theme}`;
};

for (const r of radios) {
  r.checked = r.value === theme;
  r.addEventListener("change", () => {
    if (!r.checked) return;
    theme = r.value === "dark" ? "dark" : "light";
    load();
  });
}

shotSelect?.addEventListener("change", () => {
  target = shotSelect.value ? { shot: shotSelect.value } : { path: "/" };
  if (pathInput && !shotSelect.value) pathInput.value = "/";
  load();
});

form?.addEventListener("submit", (e) => {
  e.preventDefault();
  const raw = (pathInput?.value ?? "/").trim() || "/";
  const path = raw.startsWith("/") ? raw.replace(/^\/+/, "/") : `/${raw}`;
  if (pathInput) pathInput.value = path;
  if (shotSelect) shotSelect.value = "";
  target = { path };
  load();
});

// Ширина карточки в чате меняется вместе с окном Пачки: ползунок двигает все виджеты, отступ страницы прибавляет widget-page.ts
widthInput?.addEventListener("input", () => {
  if (widthOutput) widthOutput.textContent = widthInput.value;
  for (const f of cards) f.width = String(Number(widthInput.value) + 32);
});

load();
