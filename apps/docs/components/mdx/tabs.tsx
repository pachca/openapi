'use client';

import {
  useId,
  useState,
  Children,
  isValidElement,
  type ReactNode,
  type ReactElement,
} from 'react';

interface TabsProps {
  children: ReactNode;
}

interface TabProps {
  /** Tab label displayed in the tab bar */
  label: string;
  children: ReactNode;
}

export function Tabs({ children }: TabsProps) {
  const id = useId();
  const [activeIndex, setActiveIndex] = useState(0);

  // A page is rendered on the server, so here a <Tab> is a reference to a client
  // component and not the function itself: a tab is told by its label.
  const tabs = Children.toArray(children).filter(
    (child): child is ReactElement<TabProps> =>
      isValidElement<Partial<TabProps>>(child) && typeof child.props.label === 'string'
  );
  if (tabs.length === 0) return null;

  return (
    <div className="not-prose my-8">
      <div
        role="tablist"
        className="flex gap-6 overflow-x-auto overflow-y-hidden border-b border-glass-border [scrollbar-width:none]"
      >
        {tabs.map((tab, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={i === activeIndex}
            aria-controls={`${id}-panel-${i}`}
            onClick={() => setActiveIndex(i)}
            className={`pb-2 text-[14px] font-medium whitespace-nowrap transition-colors cursor-pointer select-none border-b-2 -mb-px ${
              i === activeIndex
                ? 'border-primary text-primary'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            {tab.props.label}
          </button>
        ))}
      </div>

      {/* Every panel is in the page: the pictures of the others are loaded by the time they are chosen. */}
      {tabs.map((tab, i) => (
        <div
          key={i}
          role="tabpanel"
          id={`${id}-panel-${i}`}
          aria-labelledby={`${id}-tab-${i}`}
          hidden={i !== activeIndex}
        >
          {tab.props.children}
        </div>
      ))}
    </div>
  );
}

export function Tab({ children }: TabProps) {
  return <>{children}</>;
}
