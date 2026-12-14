# The look: Pachca's design system or the person's own style

## Which one

The look is one line of the first answer, the line in step 2 of `pachca-apps`. Go on without waiting for a discussion.

- **Pachca's design system, recommended.** The app looks like a part of Pachca, and the apps of one workspace look alike. There is nothing to do: the components look so already and take the workspace colour by themselves, the same as Pachca around the app.
- **Their own style.** The team has its colour and font, or the person simply wants it. The same components take five values, a font file and a logo. The screens do not change, and the own colour replaces the workspace colour.
- **An interface of its own.** The app is not a work tool: a game, a drawing or music toy, a quiz show, a greeting, a full-screen picture. Do not ask and do not wrap it in Pachca's header and cards: say in that line that the app gets its own look, and build it so: [An interface of its own](#an-interface-of-its-own).

No answer means Pachca's design system for a work tool. Write the answer into «Заметки этого приложения» of `AGENTS.md`.

`npx pachca-app preview --shots` shoots the screens in Pachca's standard colours, and with `--space-color 155,0.15,0.56` in a workspace colour. The three numbers are the hue («Оттенок» in the workspace settings), the saturation and the lightness.

## Own style

Take what the person sent: the main colour, the font, the logo, or a picture (their site, a brand page, a screen they like). From a picture take by eye the colour of its main buttons and links, the font of its text, the corners of its cards and of its buttons. Write the five values to the person in one line and go on.

| Variable                 | What it paints                                                                                                             | In Pachca's design system                              |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `--pachca-primary`       | The main button, the chosen tab, filter and row, links, the focus                                                          | The workspace colour, Pachca's blue by default         |
| `--pachca-primary-fg`    | Text and icon on the main button                                                                                           | White, near black on a light colour in the light theme |
| `--pachca-font`          | Every text                                                                                                                 | The system font                                        |
| `--pachca-radius`        | Cards of a catalog (`Card` with `onClick`) whole. Cards, fields, windows and tables take a part of it: 6 of the default 10 | `10px`                                                 |
| `--pachca-radius-button` | Buttons                                                                                                                    | `999px`, round                                         |

<!-- prettier-ignore-start -->

The whole `src/styles.css` of an own style. The first line stays as it is, your own classes go below `:root`.

```css
@import "@pachca/app-react/ui.css";

@font-face {
  font-family: "Golos Text";
  src: url("./golos.woff2") format("woff2");
  font-display: swap;
}

:root {
  --pachca-primary: light-dark(#0a7d4f, #34c98a);
  --pachca-primary-fg: light-dark(#fff, #06291a);
  --pachca-font: "Golos Text", system-ui, sans-serif;
  --pachca-radius: 8px;
  --pachca-radius-button: 8px;
}
```

1. A colour is a pair, `light-dark(light theme, dark theme)`. In the dark theme take a lighter shade of the same colour. The text on the main button reads in both themes: white on a dark colour, near black on a light one.
2. An own `--pachca-primary` replaces the workspace colour everywhere: links, focus and the chosen row follow it, and in a workspace colour the backgrounds take its hue. The shots with `--space-color` show the own colour too. When only the font or the corners change, drop the colour lines.
3. A font needs its `.woff2` file in `src/`, next to `styles.css`. Without the file the name falls back to the system font. Take a file from the person or one whose licence allows it. No file: leave `--pachca-font` out.
4. The style has one theme only: add `:root[data-pachca-theme] { color-scheme: light; }` after `:root` and tell the person that the app stays light in the dark theme of Pachca.
5. A picture of a whole screen: build its order from components (`Page`, `Toolbar`, `Card`, `List`, `Table`) and its distinctive things (a cover, a coloured strip) with your own classes. Tell the person in one line what differs from the picture.
6. Several apps of one team: the same `:root` block in each, the values in the notes.

## Logo

A logo is two files in `src/`: `logo.svg` (or `.png`) for the light theme and `logo-dark.svg` that reads on a dark background. Ask the person for both: a logo in one dark colour vanishes in the dark theme. It stands left of the tabs, in `src/router.tsx`:

```tsx
import { usePachca } from "@pachca/app-react";
import logo from "./logo.svg";
import logoDark from "./logo-dark.svg";

function Layout() {
  const { theme } = usePachca();
  return (
    <Page
      tabs={
        <>
          <img src={theme === "dark" ? logoDark : logo} alt="" height={24} style={{ marginLeft: 10 }} />
          <NavTabs items={[{ label: "Договоры", render: <Link to="/contracts" /> }]} />
        </>
      }
    >
      <Outlet />
    </Page>
  );
}
```

<!-- prettier-ignore-end -->

Keep the other lines of your `Layout` and every item of `NavTabs`. An app with one screen has its `Page` in the file of the screen, `src/screens/<Screen>.tsx`: the imports there start with `"../`, and the logo goes in as `tabs={<div><img … /></div>}` (a lone `img` in `tabs` is stretched). A wrong path fails `build`, `check` does not see it. The icon of the app in the menu is set apart from the logo: step 9 of `pachca-apps`.

Result: `npx pachca-app build` passes, and `npx pachca-app preview --shots --view all` shows the logo, the main button, a chosen tab and a form in both themes, in the sidebar and on the phone: look at the PNGs first. Then the person looks at the same in Pachca.

## Own markup

Something no component covers (a seat map, a floor plan): your own classes in `src/styles.css` below `:root`, colours by `--pachca-fg`, `--pachca-muted`, `--pachca-line`, `--pachca-card`, `--pachca-primary-text`, `--pachca-primary-soft`, `--pachca-green`, `--pachca-yellow`, `--pachca-red`. They follow both themes and the own style, the neutral and primary ones also the workspace colour. A colour written as a hex stays the same in the dark theme: write it as a `light-dark()` pair. Never a rule on a tag (`button`, `a`, `input`, `main`): it repaints the components too. Charts and calendars are components (`BarChart`, `Calendar` and the rest): their first colour is the main colour, so they take the own style too. In the workspace colour it stays Pachca's blue when that colour is grey or close to one of their other colours. A canvas reads the theme from `usePachca().theme` and a ready colour from `getComputedStyle(el).color` of an element styled `color: var(--pachca-primary)`, read at each draw: `usePachca` reports theme changes only (`getPropertyValue` returns a formula, not a colour). A second component library brings its own look into the app: take the components of Pachca.

## An interface of its own

Pachca's design system and the header of `Page` are defaults for a work tool. A game, a toy or a full-screen picture is designed as what it is: its own layout, colours, type and motion, the whole window as its field. The person who asked for a game would be surprised by tabs and cards of Pachca around it.

- No root `Page` and no header: the screen is own markup with own classes, as in [Own markup](#own-markup). The line `@import "@pachca/app-react/ui.css"` stays, the components are still there.
- Take a component where the part is ordinary work and nobody looks at it as a design: `Dialog` for settings and rules, `confirm`, `toast`, a `Table` of results, a form of a new room. They take the five values of [Own style](#own-style), so set them to the colours and the font of the game.
- One dark theme: `:root[data-pachca-theme] { color-scheme: dark; }`, then the components are dark in both themes of Pachca. `Card`, `List` and `Table` keep their own grey surface: on a coloured scene use `<List plain>`, which has none, inside a panel of your own, and leave `Table` and `Card` to windows and usual screens.
- A countdown: the end of the round is a number in the base, the recipe is «Обратный отсчёт» at <https://dev.pachca.com/guides/apps/data.md>. Redraw the digits once a second and give the movement (a ring, a bar) to a CSS animation.
- The first row of own markup leaves room for Pachca's corner by the `calc` of [Pachca's corner](#pachcas-corner), and its buttons wrap in the sidebar: `data-pachca-row` acts only inside `Page`, and `narrowIcon` only in the header of `Page`.
- The rest holds for any app: it works from 350 pixels and on a phone, by touch as well as by the mouse, nothing that can be pressed goes under [Pachca's corner](#pachcas-corner), both themes or one stated in `src/styles.css`, the screens are checked with `npx pachca-app preview --shots`.
- The person asks for Pachca's look after all (a table of records around the game, a settings screen): that part is a usual screen from the components.

## Pachca's corner

On a computer Pachca draws its buttons «⋯ ✕» over the top right corner of the app (the cross closes it) and passes their place in the parameter `controls`. The mobile apps of Pachca draw nothing over the app.

- The headers of `Page` and `Sheet` and a `Dialog` below 720 pixels (it fills the screen, its header starts below the buttons) leave the corner free themselves.
- A screen without a header starts with a row: `Toolbar`, `Heading`, `Tabs`, `Banner`, `Row`, the header of a calendar or of a `Card` with `title`. That row stays at the top, in line with the buttons of Pachca, and steps back from them. With any other first block the whole screen starts below the buttons. An own first row in `Page` marked `data-pachca-row` behaves the same.
- Menus, the lists of fields, `Popover`, `HoverCard` and `PersonCard` never open under the buttons: a band down to their bottom plus 8 pixels stays free on top, and a popup with no room above its element opens below it. `Tooltip` and chart hints go round the corner itself, `Drawer` stays below it.
- Nothing that can be pressed goes under the corner. Own markup at the top edge (an own header, a game, a canvas) keeps free on the right `calc(var(--pachca-controls-right, 0px) + var(--pachca-controls-width, 0px) + 8px)`, the corner is `--pachca-controls-top` plus `--pachca-controls-height` high, and an own popup goes no higher than `calc(var(--pachca-controls-top, 0px) + var(--pachca-controls-height, 0px) + 8px)`. In the mobile apps the variables are absent and the `0px` fallbacks give the app the whole screen.
- No close button of your own in that corner. `Sheet` closes with the icon «Скрыть панель» left of its title.
- `npx pachca-app preview --shots` draws the buttons on the shots, names what lies under them with a `✖` and notes a screen that starts lower because of them: give it a first row, not a gap.

## Back to Pachca's design system

«Верни как в Пачке»: delete from `src/styles.css` the `@font-face`, the `:root` block and the rule with `data-pachca-theme`, keep the first line and your own classes. Delete the logo `<img>`, its imports and `usePachca` if nothing else uses it, then the files of the logo and the font. Result: `check` and `build` pass, and `grep -rn -e "pachca-primary:" -e "pachca-space-" src` finds nothing.
