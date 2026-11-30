# PNG slides in Pachca

The rules are in the PNG slides section of the skill. Here: how the gallery lays pictures out, a slide template, and the render, upload and send steps.

## How the gallery shows pictures

- A picture goes to the gallery when its `file_type` is `image`, or when `file_type` is left out and the name or type says it is an image: `png`, `jpg`, `jpeg`, `gif`, `webp`, `avif`, `bmp`. An `svg` or `heic` file is not a picture for Pachca and shows as a file card. Render slides to PNG.
- One picture shows whole, in a box up to 380 px tall: a wide one up to 378 px wide, a tall one up to 378 px high.
- Two or more form a grid of tiles cropped to fill. A tall picture takes a 136×232 tile in a wide chat when its width is at most 3/5 of its height, and an 88×136 tile in a narrower chat when it is at most 2/3. In a very narrow window the grid has two columns of square tiles. A picture more than five times wider than tall, or the other way round, is shown whole inside its tile.
- The layout comes from `width` and `height` in the file record. The server does not measure pictures: they come only from what you send. Without them a tile takes a default size, and a single picture shows 197 px wide in a 197×146 box.
- A click on a sent picture opens a viewer that pages through all the pictures and videos of the chat.

A 390×665 slide has a ratio of 0.59, just under 3/5: it fills the 136×232 tile almost exactly and loses about a tenth of its height in the 88×136 one. In the narrowest chat the tiles are square and hide about 140 px at the top and at the bottom of the slide; a click opens it whole. Keep the heading and the «N/M» number at least 40 px from the top and bottom edges.

## A slide template

One HTML file per slide, all with the same styles. Change the colors and type to yours or the user's.

```html
<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <style>
      html,
      body {
        margin: 0;
        width: 390px;
        height: 665px;
        overflow: hidden;
      }
      body {
        box-sizing: border-box;
        padding: 48px 28px;
        display: flex;
        flex-direction: column;
        background: #ffffff;
        color: #1d1d1f;
        font-family:
          system-ui,
          -apple-system,
          'Segoe UI',
          Roboto,
          sans-serif;
      }
      h1 {
        font-size: 30px;
        line-height: 1.2;
        margin: 0 0 20px;
      }
      p {
        font-size: 19px;
        line-height: 1.45;
        margin: 0;
      }
      .n {
        margin-top: auto;
        align-self: flex-end;
        font-size: 15px;
        color: #6e6e73;
      }
    </style>
  </head>
  <body>
    <h1>Переезд займёт две недели</h1>
    <p>Первую неделю переносим данные, вторую проверяем отчёты. Работа в чатах не прерывается.</p>
    <div class="n">3/7</div>
  </body>
</html>
```

The `meta` tag here is for the browser that renders the PNG: the slide is a picture, so the `.html` rules of Pachca do not apply to it.

## Render

Name the files `slide-01.html`, `slide-02.html` and so on, so the order sorts by name, and render them all:

```bash
CHROME="${CHROME:-google-chrome}"   # chromium, or the Chrome app path on macOS
for f in slide-*.html; do
  "$CHROME" --headless --hide-scrollbars --force-device-scale-factor=3 \
    --window-size=390,665 --screenshot="$PWD/${f%.html}.png" "file://$PWD/$f"
done
```

On macOS the path is `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`. Check every PNG: 1170×1995 (`sips -g pixelWidth -g pixelHeight slide-01.png` on macOS, `file slide-01.png` on Linux), and look at it for text running off the slide.

For a PDF of the same deck, put the slides into one HTML page with a page break after each slide and `@page { size: 390px 665px; margin: 0 }`, then print it with `--print-to-pdf="$PWD/deck.pdf"` in place of `--screenshot`.

## Upload and send

Through the CLI, upload each slide and send them in one message:

```bash
files='['
for f in slide-*.png; do
  key=$(pachca upload "$f" -o json | jq -r '.key')
  size=$(wc -c < "$f" | tr -d ' ')
  files+="{\"key\":\"$key\",\"name\":\"$f\",\"file_type\":\"image\",\"width\":1170,\"height\":1995,\"size\":$size},"
done
files="${files%,}]"
pachca messages create --entity-type thread --entity-id 12345 \
  --content "План переезда на семи слайдах: две недели, работа не прерывается. Анна, посмотри шаг 4 до пятницы." \
  --files "$files"
```

Through MCP with a shell, upload each PNG by the steps of the `pachca-messaging` skill (`pachca_get_upload_params` once per file), then call `pachca_send_message` with every record in `files`: `key`, `name`, `file_type: "image"`, `width: 1170`, `height: 1995`, `size`. A PNG cannot go as contents in the call: a model cannot pass a real binary file that way.

## Change slides after sending

The edit keeps the files you pass again by `key` as the same attachments and puts them first, and the new ones after them, whatever order you send. A change of order alone is ignored. So to replace one slide in the middle:

1. Render the whole deck again with the fix.
2. Upload every slide again, so each gets a new key.
3. Edit the message with only the new records in `files`, in reading order: the old slides are removed. Or send the new deck as a reply, by the editing rule of the `pachca-messaging` skill (who has read the message decides).
