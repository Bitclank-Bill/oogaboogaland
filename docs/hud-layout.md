# The new HUD layout (`ui=next`)

The new layout is an early version that replaces the banner. It runs only when the page is opened with `?ui=next`, and
the browser then remembers that choice in localStorage `ooga-ui`. `?ui=classic` puts the old banner back and forgets
the choice. Without either, a page runs the classic banner, as the suite does.

## What goes where

- **Top left**: the equipment row (the Ooga's face, its weapons, the jetpack and the exit sign), on every screen. It
  sits beside the rail when it fits and under it when it doesn't. Where the place has its own strip of buttons (its
  views, a game's buttons), the strip follows it on the same row, or goes under it. The title, the zone line, the clock
  and the block height are gone from the screen; the menu says where the visitor is and when.
- **Messages** (who came online, Commons lines, notices) come down from the top left, under all of that. The newest is
  at the foot. At most six lines show, four on a phone, and the oldest leave first. On a phone, a hint or notice in the
  same corner stands above them.
- **Top right**, the rail, left to right:
  - Sign in, a gold button, shown only while signed out where the page has a backend
  - the bell, with every notification (`docs/review-notices.md`)
  - People, which opens and closes the panels' drawer (`sheet.toggle`)
  - Map, shown only where the place has one
  - the menu
- **The menu**, under its button. Its header names the place and gives the time and block height. Below that it lists:
  - Map
  - People
  - Controls
  - Sound
  - the account: who is signed in, with Sign out, or Sign in with GitHub
  - the way out, where the place has one

  Each item presses the control it stands for, so no scene's wiring changes. Escape, × or a press outside closes it.
- **The people drawer**: the panels as before. While the drawer is closed their tabs are hidden; while it is open its
  tabs always show. On a phone it is the same bottom drawer, opened from People.
- **The bottom** keeps only what is pressed: the Space action, and on a phone the sticks.

## The look

It follows the Ember Den's den pages (the poker tab): dark glass with a hairline edge, system lettering, quiet
translucent buttons, green for what is switched on and gold for the one thing to press. The classic wood and stone come
from tokens (`--planks`, `--wood`, `--stone`, `--ink` and their kin in `src/native.css`), and the new layout sets those
tokens to glass on `body[data-ui="next"]`, so every panel follows. The rest of its rules in `src/style.css` take off
what glass has no use for (carved lettering, nail heads, drop shadows) and place the rail, the menu, the drawer and the
equipment row.

## Files

- `src/js/game-menu.js`: `choose(params)` (the director's, before any HUD is made) and `create()` (the rail and the
  menu; it does nothing under the classic layout)
- `src/js/hud.js` `fitNext`: places the equipment row, the place's strip, the messages and the drawer's top under the
  new layout
- `src/js/sheet.js` `toggle` and `opened`
- `src/js/sound-panel.js`: opens under the menu button when its own button is not shown

## Not yet done

- No suite checks run under `ui=next`, and the phone-layout checks still measure the classic banner.
- The games' own HUDs, title cards and dialogs keep their wood. Only what reads the shared tokens has turned to glass.
- Escape does not open the menu, and there is no key for People.
- The exit sign rides in the equipment row as before. It might belong in the menu alone.
- A game whose own HUD stands at the top left may meet the messages there.
