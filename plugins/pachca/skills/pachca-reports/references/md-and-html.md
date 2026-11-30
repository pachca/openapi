# .md and .html files in Pachca

Source: [Formatting answers](https://dev.pachca.com/guides/ai-agents/markdown.md). The inline set of message text is in [Text formatting](https://dev.pachca.com/guides/markdown.md).

## .md card

An attached `.md` shows as a formatted card in the chat, with a full-screen view. The `.md` extension in the file name turns the card on, and everything renders the same whether a bot or an employee sent it. Rendered:

- headings, lists, quotes, links, images;
- tables and task checklists (`- [ ]`, `- [x]`);
- code blocks with highlighting (name the language after the opening fence);
- `diff` blocks, with added and removed lines coloured;
- `mermaid` diagrams.

When the card shows:

- The `.md` is the only document of the message. Pictures and videos do not count, a picture sent with `file_type: file` does. Among several documents the `.md` shows as a file card and opens in the same view on click.
- The file is up to 150 KB. An `.md` whose size is not known yet also gets the card. A bigger one shows as a plain file.
- In the chat the card is 540 px wide and 200 px tall. A click expands it in place, or opens the full-screen view when the content already fits.
- The full-screen view opens up to 1 MB and offers a bigger file as a download.

In the web and desktop apps the author of the message opens their own `.md` in the view and can switch it to an editor with the pencil button: Pachca replaces the file in the message with the new version, and the message text stays. So an employee can fix a report the agent sent on their behalf. A file from a bot's message opens only for viewing.

## Writing an .md report

- The first lines decide whether people open it: a `#` title that states the conclusion, then two or three lines of summary.
- Short sections under `##` headings, one topic each.
- Narrow tables, four or five columns at most: many colleagues read on a phone.
- A checklist for what someone has to do, with the person in each line.
- Links as `https://` addresses readers can open: a path on your disk or a link into your own tools means nothing to them.
- Small `mermaid` diagrams: a dozen nodes at most stay readable.

## Attaching the file

Every path needs `uploads:write` on the token.

- **MCP:** a file you wrote yourself goes by its contents in `files` of `pachca_send_message`, and the server uploads it and fills its size. One call carries up to 4 MB including base64, about 3 MB of source files. A bigger call is refused whole (`413`), and nothing is uploaded. A file from disk is uploaded first and attached by key.
- **CLI:** `pachca upload report.md -o json` uploads the file and returns its `key`. Then `pachca messages create --entity-type thread --entity-id <id> --content "<conclusion and ask>" --files '[{"key":"<key>","name":"report.md","file_type":"file","size":<bytes>}]'`. From stdin, name the file: `pachca upload - --name report.md`. Without `--name` the key ends in `stdin`, and the file cannot be sent as `report.md`.
- **API:** the three-step [file upload](https://dev.pachca.com/api/file-uploads.md), then `files` in the new message with `key`, `name`, `file_type` and `size`.

How the upload works, the file record and the errors: the `pachca-messaging` skill, its Files section.

## .html, .txt and .json

Pachca shows an attached `.html`, `.htm`, `.txt` or `.json` as a thumbnail in the chat and opens it full screen on click. `.txt` and `.json` show as is, with no formatting: a fit for an export or a log.

- The thumbnail shows only when the file is the only document of the message and is up to 150 KB. An `.html` also needs a known size: when you send by key, pass `size`. Without it the server fills the size from storage after sending, and the thumbnail shows only after the message is loaded again. With contents sent through MCP the server knows the size.
- The full-screen view opens `.txt` and `.json` up to 1 MB and `.html` up to 2 MB, and offers a bigger file as a download.

An `.html` opens in an isolated frame. Build it self-contained:

- Scripts do not run: the page is static.
- External resources do not load: embed pictures as `data:image/` URIs, keep styles in a `style` tag or attribute.
- Fonts and video do not load even when embedded: use system fonts.
- Forms are cut out, together with `link`, `base`, `meta` and `area` tags.
- Only `https` links (they open in a new tab) and anchor links stay links. `http`, `mailto` and relative paths stop being links.
- In the web and desktop apps `<html>` gets the Pachca theme in `data-pachca-theme` (`dark` or `light`). Style the dark theme with `html[data-pachca-theme="dark"]`. `prefers-color-scheme` inside the frame follows the system theme, not Pachca's.

The view shows «Превью может отличаться от оригинала» when the file had any of these, so check for them before sending:

- CSS `@import`, or `url()` pointing anywhere but `#id` or a `data:image/` URI;
- a `src`, `srcset`, `poster` or `background` attribute that is not a `data:image/` URI;
- an `href` other than `#…` or `data:image/` on anything but a link;
- a link that stopped being one (`http`, `mailto`, a relative path);
- any removed element, such as a `script`, a form or a `link` tag. A `meta` tag and comments are removed without the note.

## A starting point for .html

```html
<!doctype html>
<html lang="ru">
  <head>
    <style>
      :root {
        --bg: #ffffff;
        --text: #1d1d1f;
        --muted: #6e6e73;
        --line: #d2d2d7;
      }
      html[data-pachca-theme='dark'] {
        --bg: #1c1c1e;
        --text: #f2f2f7;
        --muted: #a1a1a6;
        --line: #3a3a3c;
      }
      body {
        margin: 0;
        padding: 24px;
        background: var(--bg);
        color: var(--text);
        font:
          16px/1.5 system-ui,
          -apple-system,
          'Segoe UI',
          Roboto,
          sans-serif;
      }
      table {
        border-collapse: collapse;
      }
      td,
      th {
        border-bottom: 1px solid var(--line);
        padding: 6px 10px;
        text-align: left;
      }
    </style>
  </head>
  <body>
    <h1>Вывод одной фразой</h1>
    <p>Две-три строки сути: что произошло и что нужно от читателя.</p>
  </body>
</html>
```

Pick the colors yourself or from the user's brand, and keep both themes readable. Open the file in a browser before sending, and once with `data-pachca-theme="dark"` set on `<html>`.
