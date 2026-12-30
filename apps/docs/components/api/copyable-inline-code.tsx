'use client';

import { useState } from 'react';
import { CopiedTooltip } from './copied-tooltip';

/** Флаг, имя файла или пакета до этой длины помещается в строку на любом экране. */
const WHOLE_WORD = 18;

/** Браузер переносит строку после каждого дефиса, и `--from` рвётся на `--` и `from`.
    Короткие слова с дефисом держим целыми, длинные переносятся как обычно. */
function keepWords(code: string) {
  return code.split(/(\s+)/).map((word, i) =>
    word.includes('-') && word.length <= WHOLE_WORD ? (
      <span key={i} className="whitespace-nowrap">
        {word}
      </span>
    ) : (
      word
    )
  );
}

export function CopyableInlineCode({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      await navigator.clipboard.writeText(children);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = children;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {}
      document.body.removeChild(textArea);
    }
  };

  return (
    <CopiedTooltip open={copied}>
      <code
        onClick={handleCopy}
        className={`bg-glass border border-glass-border px-1 py-0.5 rounded-md text-[13px] font-mono text-text-primary mx-0.5 cursor-pointer hover:bg-glass-hover transition-colors whitespace-nowrap max-sm:whitespace-normal max-sm:wrap-anywhere max-sm:box-decoration-clone ${className || ''}`}
      >
        {keepWords(children)}
      </code>
    </CopiedTooltip>
  );
}
