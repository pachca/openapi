# Icon of an app

The icon is an emoji of the task on a coloured background: one picture, set as the avatar of the app's bot. Pachca shows it in the menu, in «Обзор», in the app window and at the bot's messages. A bare emoji from `npx pachca-app edit --icon` looks unfinished next to other apps: it only stands in until the picture is uploaded. You prepare the picture, and the owner or an administrator uploads it in the settings of the app. Do not set it with `pachca bots update-avatar` or `pachca_update_bot_avatar`: they are for ordinary bots.

- A square of 512 by 512, filled to the edges with one soft colour, no text, no frame, no rounded corners: Pachca rounds them.
- One emoji in the centre, about 60% of the side. Pick an object that stands out on the background: 🛒, 🌴, 📊, 🎨. An emoji that is itself a coloured square (✅, 🅿️) makes a square on a square: take another.
- Apps of one team get different colours: `#DCE6FF` blue, `#FFE7C2` orange, `#E9DFFF` purple, `#FFDDE6` pink, `#D3F2DF` green.
- The person has a logo or a picture of their own: use it instead.

Write `icon.html` into a temporary folder outside the app:

```html
<!doctype html>
<meta charset="utf-8" />
<body
  style="margin:0;width:512px;height:512px;display:grid;place-items:center;background:#DCE6FF;font-size:280px;line-height:1"
>
  🛒
</body>
```

Shoot it with the same browser that `preview --shots` uses, `<browser>` being the path to it:

```bash
"<browser>" --headless --hide-scrollbars --window-size=512,512 --screenshot=icon.png icon.html
```

Open `icon.png` and look: the emoji is in colour, whole and in the centre. Then set the emoji (without a terminal it is `icon` of `pachca_update_app`):

```bash
npx pachca-app edit --icon "🛒"
```

Give the person the full path to `icon.png` or the file itself and the way to upload it in Pachca on a computer: **Интеграции** > **Приложения**, the app, **Редактировать** on the tab **Основное**, the avatar, **Загрузить изображение** (**Обновить изображение** when the app already has an icon or an avatar). The copy (`--mode staging`) has its own bot: it needs no icon until the person asks.
