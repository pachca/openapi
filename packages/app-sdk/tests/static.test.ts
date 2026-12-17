import { expect, test } from 'vitest';
import { hasInlineScript, staticPathError } from '../src/build/static.ts';

test('static: имена файлов, которые примет платформа', () => {
  for (const p of ['index.html', 'a/b/c.js', 'assets/index-D1_x~y@2.js', 'img/.hidden', 'a.b.c', '-x', 'apis.json', 'a/api/x.js', 'API/x.js']) expect(staticPathError(p), p).toBeNull();
  for (const p of ['лого.svg', 'my logo.svg', 'a//b', 'a/', '', 'a+b.js', 'a(1).png', '.well-known/x', '_headers', 'a/_b.js', 'a/../b', 'a..b', 'api', 'api/data.json'])
    expect(staticPathError(p), p).not.toBeNull();
  expect(staticPathError('api/data.json')).toBe('адрес /api занят внешним API приложения');
});

test('inline-скрипт: код внутри <script>, блоки данных и комментарии не считаются', () => {
  for (const h of ['<script>a()</script>', '<script type="module">a()</script>', "<SCRIPT type='text/javascript'>a()</SCRIPT>", '<script type=importmap>{}</script>', '<script\n>a()</script>', '<script data-type="json">a()</script>', '<script data-src="x">a()</script>', '<template></template><script>a()</script>', '<SCRIPT\tTYPE="module">a()</SCRIPT>'])
    expect(hasInlineScript(h), h).toBe(true);
  for (const h of ['<script src="/a.js"></script>', '<script type="module" src="/a.js"> </script>', '<script type="application/json">{}</script>', '<script type="application/ld+json">{}</script>', '<!-- <script>a()</script> -->', '<p>script</p>', '<template><script>a()</script></template>', '<textarea rows="2"><script>a()</script></textarea>', '<script SRC="/a.js">a()</script>', '<noscript><script>a()</script></noscript>'])
    expect(hasInlineScript(h), h).toBe(false);
});
