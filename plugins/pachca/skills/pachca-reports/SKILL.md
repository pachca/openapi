---
name: pachca-reports
description: 'Оформить результат для коллег в Пачке: выбрать форму (текст сообщения, файл .md карточкой, самодостаточный .html, слайды PNG, PDF) и собрать её так, чтобы она показалась в чате целиком и читалась с телефона. Когда: «отправь отчёт файлом .md», «оформи отчёт для команды в Пачке», «пришли коллеге разбор файлом», «сделай презентацию для чата в Пачке», «покажи план команде в Пачке слайдами», «сделай карточки для команды в Пачке», «чтобы в Пачке читалось с телефона», «оформи итоги в html для чата», "send the report as an .md file", "make slides for the team chat", "a deck for colleagues in Pachca", "format the results for the chat". Not for: a tool colleagues reopen, fill in or vote in → pachca-apps; sending a file that already exists, uploads, the files field, editing attachments → pachca-messaging; building an AI agent bot (webhook, thread context) → pachca-ai-agent; uploads from code → pachca-api.'
---

# Shaping a result for colleagues

## When to use

When a result goes to colleagues in Pachca and does not fit a short message: a report, a technical write-up, a review, meeting notes, a plan or a result to show the team, a dashboard for one period, a deck. This skill picks the form and builds it. Sending it (where to post, when to ask first, the upload, the `files` field, at most 10 files, editing) follows the `pachca-messaging` skill.

The user's preference comes first: a form they ask for, or a rule in the instructions their program reads (`AGENTS.md`, `CLAUDE.md` or the program's own rules). Otherwise pick by the table below.

## Pick the form

| Result                                                                                                              | Form                                          |
| ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| A conclusion and a few points                                                                                       | Message text, by the `pachca-messaging` rules |
| Tables, checklists, a long report, a code review, a diagram, a technical write-up for a colleague                   | An `.md` file, shown as a card                |
| An exact layout: a dashboard for one day or period, a report in your own styling, a presentation read on a computer | A self-contained `.html` file                 |
| A plan or a result to show the team, flipped through on a phone                                                     | PNG slides                                    |
| A deck that must stay one file, to forward outside Pachca or to print                                               | A PDF                                         |
| Numbers or records the team keeps reopening, filling in or refreshing                                               | A Pachca app (→ `pachca-apps`)                |

- Take the simplest form that carries the result: text, then `.md`, then `.html` or slides. A table or a checklist is reason enough for `.md`: message text does not render lists or tables.
- Text over 40,000 bytes in UTF-8 (about 20,000 Cyrillic characters) does not fit a message: send it as `.md`.
- Slides, a PDF and a check of an `.html` need a browser you can run from the command line (see PNG slides). With none in this session, as in Claude chat, send `.md` or `.html` and say why.

## The message around the file

- The message carries the conclusion and the ask, at most three short sentences: what happened, what you need, from whom and by when. Do not retell the file: a colleague who reads only the message should still know what to do.
- The card of an `.md` and the thumbnail of an `.html`, `.txt`, `.json`, PDF or office file show only when the file is the only document of the message. Pictures and videos do not count, so slides next to an `.md` keep its card. A picture sent with `file_type: file` counts as a document.
- Two documents in one message both show as plain file cards. When each needs its card or thumbnail, send one document per message, keeping in mind that every message notifies.
- Name the file for its readers, in their language: `итоги-ноябрь.md`, not `output.md`. The extension of `name` must match the one in the uploaded key.

## .md file

The default for anything structured. Pachca renders headings, lists, quotes, links, images, tables, task checklists, code blocks with highlighting, `diff` blocks and `mermaid` diagrams.

- In the chat the card is 540 px wide and 200 px tall until a click expands it, so the first lines are what people see: a title that states the conclusion, then two or three lines of summary, then the details.
- The card shows up to 150 KB, the full-screen view opens up to 1 MB, and a bigger file is offered as a download. Keep a report under 150 KB or split it.
- Write for people outside your session: no paths on your disk, no tool names, no ids without a link.

A technical write-up for a colleague (a bug or vulnerability report, an analysis with code references, steps to reproduce, several proposals) keeps this order:

1. A title that states the conclusion: «Выгрузка падает на файлах больше 2 ГБ», not «Анализ выгрузки».
2. A summary: what happens, whom it affects, what you ask.
3. The evidence: steps to reproduce, logs, code references as links.
4. Proposals, each with what it costs and what it changes for people.
5. Open questions, and what you did not check.

What renders, how to attach the file by MCP, CLI or API, and an `.html` skeleton: [references/md-and-html.md](references/md-and-html.md).

## .html file

For an exact layout. Pachca opens the file full screen in an isolated frame and shows a thumbnail in the chat, so the file must be self-contained:

- No scripts: the page is static.
- Styles in a `style` tag or attribute, pictures embedded as `data:image/` URIs. Nothing loads from other addresses, and fonts and video do not load even when embedded: use system fonts.
- In the web and desktop apps `<html>` gets the Pachca theme in `data-pachca-theme` (`dark` or `light`). Style the dark theme with `html[data-pachca-theme="dark"]`: `prefers-color-scheme` inside the frame follows the system, not Pachca.
- The thumbnail shows up to 150 KB and only when the size is known: when you send by key, pass `size`. Without it the server fills the size later, and the thumbnail shows only after the message is loaded again. The full-screen view opens up to 2 MB.
- When something was stripped, the view shows «Превью может отличаться от оригинала». What causes it: [references/md-and-html.md](references/md-and-html.md).

## PNG slides

For a plan or a result the team flips through, often on a phone. Pachca shows pictures as a gallery under the message, and a click opens a slide full size in a viewer that pages through the chat's pictures.

Content:

- One idea per slide, 15–30 words. The heading states the conclusion, not the topic: «Переезд займёт две недели», not «Сроки».
- A number «N/M» in a corner of every slide.
- The order: a cover with the topic and the main conclusion, why it matters, the list of steps, then a slide per step.
- A message takes at most 10 files, so a deck has at most 10 slides. A longer story goes as `.md` or `.html`.
- Style is yours or the user's: one set of colors, type sizes and spacing across the deck, large type and strong contrast. A heading of about 28–32 px and body text of at least 18 px on a 390 px wide slide stay readable on a phone.

Size and layout:

- Every slide the same size and tall: 390×665 CSS pixels rendered at 3x, a PNG of 1170×1995.
- Two or more pictures form a grid of tiles cropped to fill. In a wide chat a slide of this shape fills its 136×232 tile almost exactly. In a narrower one the tile is 88×136 and about a tenth of the height is cut, and in a very narrow window tiles are square. Keep the heading and the number away from the top and bottom edges.
- A single picture shows whole, up to 378 px on its long side.

Render each slide as an HTML page with a headless browser from the command line:

```bash
chrome --headless --hide-scrollbars --force-device-scale-factor=3 \
  --window-size=390,665 --screenshot="$PWD/slide-01.png" "file://$PWD/slide-01.html"
```

The browser is `google-chrome` or `chromium` on Linux, and `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"` on macOS. Open every PNG before sending: 1170×1995, nothing cut at the edges, no text overflowing. With no browser in the session, send `.md` or `.html` instead and say so.

Sending:

- Upload every PNG from disk and send them in one message in reading order, by the `pachca-messaging` skill (Files).
- `file_type` is `image` or left out, never `file`: a picture sent as `file` becomes a document card instead of a gallery tile.
- Always pass `width` and `height` in pixels (`1170` and `1995`). Pachca does not measure pictures: without them the grid falls back to default tiles, and a single slide shows in a 197×146 box, about 86 px wide.
- In an edit, files you keep stay first and new ones go last, whatever order you send, and a change of order alone is ignored. To replace or reorder slides, upload all of them again under new keys and pass the whole set in the edit, following the editing rule of the `pachca-messaging` skill.

A slide template, a script that renders, uploads and sends the deck, and the gallery in detail: [references/slides.md](references/slides.md).

## PDF

For a deck that must stay one file: to forward outside Pachca, print or download. Put the slides into one HTML page with a page break after each and `@page { size: 390px 665px; margin: 0 }`, then Chrome prints it to PDF with `--print-to-pdf="$PWD/deck.pdf"` in place of `--screenshot`: [references/slides.md](references/slides.md). A PDF up to 50 MB gets a preview of its first page when it is the only document of the message, so put the conclusion on the cover. A `.pptx` up to 25 MB gets the same preview, a `.ppt` none.

## Pitfalls

- The report retold in the message text, or a message with no conclusion and only «см. файл».
- An `.md` sent next to another document, or over 150 KB: no card.
- An `.html` with scripts, web fonts, outside images or `prefers-color-scheme` for the dark theme.
- An `.html` sent by key without `size`: no thumbnail until the message is loaded again.
- A slide sent with `file_type: file`: a document card, and the message's `.md` loses its card.
- Slides without `width` and `height`, or of different sizes: default tiles, uneven crops, a single slide small.
- Replacing one slide by an edit: the new one goes last.
- Disk paths, tool names or internal ids in a file for colleagues.

## Read more

- Formatting answers, sizes for the view: <https://dev.pachca.com/guides/ai-agents/markdown.md>
- Text formatting in a message: <https://dev.pachca.com/guides/markdown.md>
- Files: <https://dev.pachca.com/api/file-uploads.md>, MCP file sending: <https://dev.pachca.com/guides/mcp/tools.md>
