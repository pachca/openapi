'use client';

import { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

interface MermaidProps {
  chart: string;
  title?: string;
}

// Расширяем Window для хранения темы Mermaid
declare global {
  interface Window {
    __mermaidTheme?: 'light' | 'dark';
  }
}

// Схема вписывается в колонку, но её текст не мельче этого кегля
const MIN_FONT_SIZE = 9;

// Инициализируем mermaid один раз
let mermaidInitialized = false;

// Определяем, активна ли тёмная тема (учитываем системную тему)
function getIsDark(): boolean {
  const { classList } = document.documentElement;
  if (classList.contains('dark')) return true;
  if (classList.contains('light')) return false;
  // Системная тема — ни dark, ни light класса нет
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function Mermaid({ chart, title }: MermaidProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgWrapperRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [themeKey, setThemeKey] = useState(0);
  const [transform, setTransform] = useState({ scale: 1, x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const isTouchingRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current) return;

    const renderDiagram = async () => {
      try {
        // Динамический импорт mermaid (только на клиенте)
        const mermaid = (await import('mermaid')).default;

        // Определяем текущую тему (светлая/тёмная), учитывая системную
        const isDark = getIsDark();

        // Цвета для светлой и темной темы (из globals.css)
        // Exception: mermaid API requires hex values, OKLCH not supported
        const colors = isDark
          ? {
              // Тёмная тема — тёплые тона (hue 70, warm stone)
              textPrimary: '#ebe7e3', // oklch(93% 0.007 70)
              textSecondary: '#a39d97', // oklch(70% 0.012 70)
              textTertiary: '#76706a', // oklch(55% 0.012 70)
              bgPrimary: '#1a1510', // oklch(20% 0.012 70) — elevated
              bgSecondary: '#15110c', // oklch(18% 0.012 70)
              bgTertiary: '#211c17', // oklch(23% 0.012 70)
              bgBorder: '#2c2721', // oklch(27.5% 0.012 70)
              primaryColor: '#211c17', // bg-background-tertiary
              primaryBorder: '#2c2721', // border-background-border
              warningBg: '#211208', // opaque approx of callout-warning-bg
              warningBorder: '#331f10', // opaque approx of callout-warning-border
              warningText: '#e89960', // oklch(75% 0.12 55)
              containerBg: '#15110e', // page bg + 3% white glass overlay
            }
          : {
              // Светлая тема — тёплые тона (surfaces hue 80, text hue 70)
              textPrimary: '#191511', // oklch(20% 0.01 70)
              textSecondary: '#5e574f', // oklch(46% 0.015 70)
              textTertiary: '#8b857f', // oklch(62% 0.012 70)
              bgPrimary: '#fefdfb', // oklch(99.5% 0.003 80) — elevated
              bgSecondary: '#f5f1ea', // oklch(96% 0.01 80)
              bgTertiary: '#ece7df', // oklch(93% 0.012 80)
              bgBorder: '#e5e1d9', // oklch(91% 0.012 80)
              primaryColor: '#ece7df', // bg-background-tertiary
              primaryBorder: '#e5e1d9', // border-background-border
              warningBg: '#fff5ec', // oklch(98% 0.02 55)
              warningBorder: '#fbdecc', // oklch(92% 0.04 55)
              warningText: '#ad5600', // oklch(55% 0.14 55)
              containerBg: '#f5f3ee', // page bg + 3% black glass overlay
            };

        // Сбрасываем флаг инициализации при смене темы
        const currentTheme = isDark ? 'dark' : 'light';
        if (mermaidInitialized && window.__mermaidTheme !== currentTheme) {
          mermaidInitialized = false;
        }

        // Инициализируем mermaid
        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            theme: 'base',
            themeVariables: {
              // Используем цвета из дизайн-системы
              primaryColor: colors.primaryColor,
              primaryTextColor: colors.textPrimary,
              primaryBorderColor: colors.primaryBorder,
              lineColor: colors.textTertiary,
              secondaryColor: colors.bgTertiary,
              tertiaryColor: colors.bgSecondary,
              background: colors.containerBg,
              mainBkg: colors.bgSecondary,
              secondBkg: colors.bgTertiary,
              border1: colors.bgBorder,
              border2: colors.textTertiary,
              // Цвета для стрелок
              arrowheadColor: colors.textTertiary,
              edgeLabelBackground: colors.containerBg,
              // Note блоки - используем цвета warning callout
              note: colors.warningText,
              noteBkgColor: colors.warningBg,
              noteTextColor: colors.warningText,
              noteBorderColor: colors.warningBorder,
              // Скругления
              borderRadius: '8px',
              fontSize: '14px',
              fontFamily:
                'ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"',
            },
            flowchart: {
              htmlLabels: true,
              curve: 'basis',
              padding: 12,
              nodeSpacing: 30,
              rankSpacing: 36,
            },
            sequence: {
              diagramMarginX: 20,
              diagramMarginY: 20,
              actorMargin: 50,
              width: 150,
              height: 60,
              boxMargin: 10,
              boxTextMargin: 4,
              noteMargin: 10,
              messageMargin: 40,
              // Длинная подпись стрелки переносится, а не раздвигает участников
              wrap: true,
              mirrorActors: true,
              bottomMarginAdj: 1,
              useMaxWidth: true,
              rightAngles: false,
            },
          });
          mermaidInitialized = true;
          window.__mermaidTheme = currentTheme;
        }

        // Генерируем уникальный ID для диаграммы
        const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`;

        // Рендерим диаграмму
        const { svg } = await mermaid.render(id, chart);

        // Вставляем SVG в контейнер
        if (containerRef.current) {
          containerRef.current.innerHTML = svg;

          // Применяем скругления и цвета к элементам диаграммы
          const svgElement = containerRef.current.querySelector('svg');
          if (svgElement) {
            // Схему шире колонки двигают вбок
            const label = svgElement.querySelector('.messageText, .nodeLabel');
            const fontSize = label ? parseFloat(getComputedStyle(label).fontSize) : 14;
            const minWidth = (svgElement.viewBox.baseVal.width * MIN_FONT_SIZE) / fontSize;
            containerRef.current.style.minWidth = `${Math.floor(minWidth)}px`;

            // Скругляем все rect элементы (блоки в диаграмме)
            const rects = svgElement.querySelectorAll('rect');
            rects.forEach((rect) => {
              rect.setAttribute('rx', '8');
              rect.setAttribute('ry', '8');
            });

            // Применяем мягкий цвет ко всем path элементам (стрелки и линии)
            const allPaths = svgElement.querySelectorAll('path');
            allPaths.forEach((path) => {
              const element = path as SVGPathElement;
              // Пропускаем path внутри clipPath
              if (!path.closest('clipPath')) {
                element.style.stroke = colors.textTertiary;
                element.setAttribute('stroke', colors.textTertiary);
                element.style.strokeWidth = '1';
                element.setAttribute('stroke-width', '1');

                // Убираем прерывистость (делаем границы блоков сплошными)
                element.removeAttribute('stroke-dasharray');
                element.style.strokeDasharray = 'none';
              }
            });

            // Применяем цвет к линиям и делаем вертикальные прерывистыми
            const lines = svgElement.querySelectorAll('line');
            lines.forEach((line) => {
              const element = line as SVGLineElement;
              const x1 = parseFloat(element.getAttribute('x1') || '0');
              const x2 = parseFloat(element.getAttribute('x2') || '0');

              // Применяем цвет и толщину
              element.style.stroke = colors.textTertiary;
              element.setAttribute('stroke', colors.textTertiary);
              element.style.strokeWidth = '1';
              element.setAttribute('stroke-width', '1');

              // Вертикальные линии (lifelines) делаем прерывистыми
              const isVertical = Math.abs(x1 - x2) < 1;
              if (isVertical) {
                // Убираем старый dasharray и устанавливаем новый
                element.removeAttribute('stroke-dasharray');
                element.style.strokeDasharray = '';
                element.style.strokeDasharray = '8 4';
                element.setAttribute('stroke-dasharray', '8 4');
              }
            });

            // Применяем цвет к маркерам стрелок (наконечники)
            const markerPaths = svgElement.querySelectorAll('marker path, marker polygon');
            markerPaths.forEach((marker) => {
              const element = marker as SVGElement;
              element.style.fill = colors.textTertiary;
              element.style.stroke = colors.textTertiary;
              element.setAttribute('fill', colors.textTertiary);
              element.setAttribute('stroke', colors.textTertiary);
            });

            // Применяем цвет к polyline элементам и убираем прерывистость
            const polylines = svgElement.querySelectorAll('polyline');
            polylines.forEach((polyline) => {
              const element = polyline as SVGPolylineElement;
              element.style.stroke = colors.textTertiary;
              element.setAttribute('stroke', colors.textTertiary);
              element.style.strokeWidth = '1';
              element.setAttribute('stroke-width', '1');

              // Убираем прерывистость (делаем границы блоков сплошными)
              element.removeAttribute('stroke-dasharray');
              element.style.strokeDasharray = 'none';
            });

            // Убираем прерывистость у линий с классом loopLine (границы блоков alt/opt/loop)
            const loopLines = svgElement.querySelectorAll('.loopLine');
            loopLines.forEach((loopLine) => {
              const element = loopLine as SVGLineElement;
              element.style.strokeDasharray = 'none';
              element.setAttribute('stroke-dasharray', 'none');
            });

            // Применяем цвет предупреждения к заметкам с временными ограничениями (3 секунды)
            const allTextElements = svgElement.querySelectorAll('text');
            allTextElements.forEach((textElement) => {
              const textContent = textElement.textContent || '';

              // Обрабатываем заметки с "секунд" (цвет предупреждения)
              if (textContent.includes('секунд')) {
                // Находим родительскую группу
                let noteGroup = textElement.parentElement;
                // Поднимаемся вверх, пока не найдем группу с rect
                while (noteGroup && noteGroup.tagName === 'g') {
                  const rect = noteGroup.querySelector(':scope > rect');
                  if (rect) {
                    // Нашли группу с rect - это наша заметка
                    const rectElement = rect as SVGRectElement;
                    rectElement.setAttribute('fill', colors.warningBg);
                    rectElement.setAttribute('stroke', colors.warningBorder);
                    rectElement.style.fill = colors.warningBg;
                    rectElement.style.stroke = colors.warningBorder;

                    // Применяем цвет предупреждения ко всем текстовым элементам в этой группе
                    const textElements = noteGroup.querySelectorAll('text, tspan');
                    textElements.forEach((text) => {
                      const textEl = text as SVGElement;
                      textEl.setAttribute('fill', colors.warningText);
                      textEl.style.fill = colors.warningText;
                    });
                    break;
                  }
                  noteGroup = noteGroup.parentElement;
                }
              }
            });

            // Применяем обводку ко всем текстам в блоках alt/opt/loop
            // Ищем все text элементы, которые содержат текст в квадратных скобках
            const loopTexts = svgElement.querySelectorAll('text');
            loopTexts.forEach((textElement) => {
              const textContent = textElement.textContent || '';
              // Проверяем, содержит ли текст квадратные скобки
              if (textContent.includes('[') || textContent.includes(']')) {
                // В светлой теме используем белую обводку, в темной - темную
                const strokeColor = colors.containerBg;

                const textEl = textElement as SVGTextElement;
                textEl.style.setProperty('paint-order', 'stroke fill', 'important');
                textEl.style.setProperty('stroke', strokeColor, 'important');
                textEl.style.setProperty('stroke-width', '8px', 'important');
                textEl.style.setProperty('stroke-linecap', 'round', 'important');
                textEl.style.setProperty('stroke-linejoin', 'round', 'important');

                // Применяем те же стили ко всем вложенным tspan элементам
                const tspans = textElement.querySelectorAll('tspan');
                tspans.forEach((tspan) => {
                  const tspanEl = tspan as SVGTSpanElement;
                  tspanEl.style.setProperty('paint-order', 'stroke fill', 'important');
                  tspanEl.style.setProperty('stroke', strokeColor, 'important');
                  tspanEl.style.setProperty('stroke-width', '8px', 'important');
                  tspanEl.style.setProperty('stroke-linecap', 'round', 'important');
                  tspanEl.style.setProperty('stroke-linejoin', 'round', 'important');
                });
              }
            });
          }
        }

        setError(null);
        setIsLoading(false);
      } catch (err) {
        console.error('Mermaid rendering error:', err);
        setError(err instanceof Error ? err.message : 'Failed to render diagram');
        setIsLoading(false);
      }
    };

    renderDiagram();

    // Слушаем изменения темы (класс 'dark' на documentElement)
    const observer = new MutationObserver(() => {
      setThemeKey((prev) => prev + 1);
      setIsLoading(true);
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    // Слушаем изменения системной темы (для режима «Системная»)
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemThemeChange = () => {
      // Перерисовываем только если активна системная тема (нет классов dark/light)
      const { classList } = document.documentElement;
      if (!classList.contains('dark') && !classList.contains('light')) {
        setThemeKey((prev) => prev + 1);
        setIsLoading(true);
      }
    };
    mediaQuery.addEventListener('change', handleSystemThemeChange);

    return () => {
      observer.disconnect();
      mediaQuery.removeEventListener('change', handleSystemThemeChange);
    };
  }, [chart, themeKey]);

  // Добавляем обработчик wheel с { passive: false } для предотвращения зума страницы
  useEffect(() => {
    const wrapper = svgWrapperRef.current;
    if (!wrapper) return;

    const handleWheelNative = (e: WheelEvent) => {
      if (!e.ctrlKey) return;

      e.preventDefault();
      e.stopPropagation();

      const rect = wrapper.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      const delta = e.deltaY > 0 ? 0.96 : 1.04;
      setTransform((prev) => {
        const newScale = Math.max(0.1, Math.min(5, prev.scale * delta));
        const ratio = newScale / prev.scale;
        return {
          scale: newScale,
          x: cursorX - (cursorX - prev.x) * ratio,
          y: cursorY - (cursorY - prev.y) * ratio,
        };
      });
    };

    wrapper.addEventListener('wheel', handleWheelNative, { passive: false });
    return () => wrapper.removeEventListener('wheel', handleWheelNative);
  }, []);

  // Touch-события: pinch-to-zoom и панорамирование одним пальцем
  useEffect(() => {
    const wrapper = svgWrapperRef.current;
    if (!wrapper) return;

    let lastTouchDist = 0;
    let lastTouchCenter = { x: 0, y: 0 };
    let lastSingleTouch = { x: 0, y: 0 };
    let isTouchPanning = false;

    const getTouchDistance = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const getTouchCenter = (t1: Touch, t2: Touch) => ({
      x: (t1.clientX + t2.clientX) / 2,
      y: (t1.clientY + t2.clientY) / 2,
    });

    const handleTouchStart = (e: TouchEvent) => {
      isTouchingRef.current = true;
      if (e.touches.length === 2) {
        e.preventDefault();
        lastTouchDist = getTouchDistance(e.touches[0], e.touches[1]);
        lastTouchCenter = getTouchCenter(e.touches[0], e.touches[1]);
        isTouchPanning = false;
      } else if (e.touches.length === 1) {
        isTouchPanning = true;
        lastSingleTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const newDist = getTouchDistance(e.touches[0], e.touches[1]);
        const newCenter = getTouchCenter(e.touches[0], e.touches[1]);
        const rect = wrapper.getBoundingClientRect();

        const factor = newDist / lastTouchDist;
        const cx = newCenter.x - rect.left;
        const cy = newCenter.y - rect.top;
        const dx = newCenter.x - lastTouchCenter.x;
        const dy = newCenter.y - lastTouchCenter.y;

        setTransform((prev) => {
          const newScale = Math.max(0.1, Math.min(5, prev.scale * factor));
          const ratio = newScale / prev.scale;
          return {
            scale: newScale,
            x: cx - (cx - prev.x) * ratio + dx,
            y: cy - (cy - prev.y) * ratio + dy,
          };
        });

        lastTouchDist = newDist;
        lastTouchCenter = newCenter;
      } else if (e.touches.length === 1 && isTouchPanning) {
        e.preventDefault();
        const dx = e.touches[0].clientX - lastSingleTouch.x;
        const dy = e.touches[0].clientY - lastSingleTouch.y;

        setTransform((prev) => ({
          ...prev,
          x: prev.x + dx,
          y: prev.y + dy,
        }));

        lastSingleTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    };

    const handleTouchEnd = () => {
      isTouchingRef.current = false;
      isTouchPanning = false;
      lastTouchDist = 0;
    };

    wrapper.addEventListener('touchstart', handleTouchStart, { passive: false });
    wrapper.addEventListener('touchmove', handleTouchMove, { passive: false });
    wrapper.addEventListener('touchend', handleTouchEnd);
    wrapper.addEventListener('touchcancel', handleTouchEnd);

    return () => {
      wrapper.removeEventListener('touchstart', handleTouchStart);
      wrapper.removeEventListener('touchmove', handleTouchMove);
      wrapper.removeEventListener('touchend', handleTouchEnd);
      wrapper.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, []);

  // Зум относительно центра видимой области
  const zoomToCenter = (factor: number) => {
    const wrapper = svgWrapperRef.current;
    if (!wrapper) {
      setTransform((prev) => ({ ...prev, scale: Math.max(0.1, Math.min(5, prev.scale * factor)) }));
      return;
    }
    const rect = wrapper.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    setTransform((prev) => {
      const newScale = Math.max(0.1, Math.min(5, prev.scale * factor));
      const ratio = newScale / prev.scale;
      return {
        scale: newScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  };

  // Обработчики для перетаскивания
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Только левая кнопка мыши
    setIsPanning(true);
    setPanStart({ x: e.clientX - transform.x, y: e.clientY - transform.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    setTransform((prev) => ({
      ...prev,
      x: e.clientX - panStart.x,
      y: e.clientY - panStart.y,
    }));
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  if (error) {
    return (
      <div className="my-6 rounded-xl border border-callout-warning-border bg-callout-warning-bg p-4">
        <p className="text-sm text-callout-warning-text">
          <strong>Ошибка отображения диаграммы:</strong> {error}
        </p>
      </div>
    );
  }

  const controls = [
    { label: 'Увеличить', icon: ZoomIn, onClick: () => zoomToCenter(1.5) },
    { label: 'Уменьшить', icon: ZoomOut, onClick: () => zoomToCenter(1 / 1.5) },
    {
      label: 'Сбросить',
      icon: RotateCcw,
      onClick: () => setTransform({ scale: 1, x: 0, y: 0 }),
    },
  ];

  return (
    <div className="not-prose my-6">
      <div className="mb-3 flex min-h-[34px] items-center justify-between gap-4">
        <div className="text-sm font-medium text-text-primary">{title}</div>
        {/* Кнопки над рамкой: внутри они закрывают узлы схемы */}
        {!isLoading && (
          <div className="flex shrink-0 gap-1">
            {controls.map(({ label, icon: Icon, onClick }) => (
              <button
                key={label}
                onClick={onClick}
                className="p-2 rounded-md bg-glass backdrop-blur-md border border-glass-border hover:bg-glass-hover transition-colors"
                title={label}
                aria-label={label}
                type="button"
              >
                <Icon className="w-4 h-4 text-text-secondary" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="relative flex items-center justify-center overflow-hidden rounded-xl border border-glass-border bg-glass backdrop-blur-md p-3 sm:p-6 min-h-[200px]">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex items-center gap-2 text-text-secondary text-sm">
              <svg
                className="animate-spin h-4 w-4"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              Загрузка диаграммы...
            </div>
          </div>
        )}

        <div
          ref={svgWrapperRef}
          className="w-full h-full select-none"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          style={{ cursor: isPanning ? 'grabbing' : 'grab', touchAction: 'none' }}
        >
          {/* Mermaid оборачивает подписи в <p> и меряет их шрифтом из темы,
              а .prose p увеличивает шрифт — подпись не влезает в рамку и обрезается */}
          <div
            ref={containerRef}
            className="w-full h-full [&>svg]:mx-auto [&_p]:[font-size:inherit]! [&_p]:[line-height:inherit]!"
            style={{
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
              transformOrigin: '0 0',
            }}
          />
        </div>
      </div>
    </div>
  );
}
