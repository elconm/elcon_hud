# elcon_hud

A HUD for FasterMP that each player sets up their own way with `/hud`: job, rank and gang in
the style of the big RP servers, health and armour as the game's own bars or as custom icons
in six styles, hunger, thirst, stamina, stress and voice, money, compass, street and postal,
a speedometer and the ammo count. Every part can be dragged anywhere, resized, recoloured or
turned off, and it keeps its place on any screen size.

Works with XEL out of the box, with no framework at all, and with any other framework
through a two-line bridge.

![The HUD with its default look: money, job and gang top right, status icons and location bottom left, speedometer bottom right](docs/preview-hud.jpg)

| Another look | The `/hud` menu | Moving things |
| --- | --- | --- |
| ![Ring icons in a column, a digital speedometer and the compass strip](docs/preview-hud-alt.jpg) | ![The menu on its Status tab](docs/preview-menu.jpg) | ![The editor with the job line picked up](docs/preview-editor.jpg) |

**[Download the latest release](https://github.com/elconm/elcon_hud/releases/latest)**

## What's in it

- **Job and gang.** "COASTLINE AUTO WORKS - APPRENTICE [ON DUTY]" over
  "SALTWATER KINGS - SOLDIER", a crown for a boss. The wording is yours (`{job} - {grade}`).
- **Health and armour, native or custom.** Each player picks the game's own bars or custom
  icons. Six icon styles: fill, ring, diamond, frame, bars, minimal. They come in a row or a
  column, with numbers, hide when full and pulse when low, and each has its own colour.
- **Hunger, thirst, stamina, stress, voice.** Voice shows your range and lights up on the
  radio.
- **Money.** Cash, bank, dirty money and the company account for bosses. A "+$500" slides
  in when it changes.
- **Location.** Compass direction, neighbourhood, street and crossing, nearest postal,
  player ID, game time. There's also an optional compass strip at the top.
- **Speedometer.** A dial or digital readout, MPH or KM/H, with fuel, body damage, engine,
  lights and lock. It shows for passengers too, if they want.
- **Ammo.** The weapon's name and clip / reserve, while a gun is in your hands.
- **Cinematic mode.** Black bars and no HUD, for clips and photos.
- **The editor.** Drag parts, scroll on one to resize it, arrow keys to nudge. Parts snap to
  the screen's edges and middle and to each other, or to a grid.
- **Server control.** You set the look new players start with, and lock any setting so it's
  the same for everyone (for example native health bars for all).

## Install

1. On the [latest release](https://github.com/elconm/elcon_hud/releases/latest), download
   `elcon_hud-v….zip` under **Assets** (the "Source code" zips have the same two folders
   inside, one level down) and put both folders in your server's `resources/` folder:
   - `elcon_hud`: the HUD.
   - `elcon_hud_game`: a small FiveM-style helper that reads health and the car's speed
     (FasterMP gives those readings only to FiveM-style resources). Without it the HUD still
     works: health then comes from the server, a little later, and speed from how far you
     moved.
2. Both start by themselves. On a running server type `refresh`, then
   `start elcon_hud_game` and `start elcon_hud` in the console.
3. In game: `/hud`.

Players need FasterMP's browser pages (WebView2 on Windows), as for any resource with a page.
Made against FasterMP's API of December 2026. A reading an older build doesn't have is skipped
rather than breaking the HUD.

## In game

| Do | What happens |
| --- | --- |
| `/hud` | The menu. Every change shows on the HUD behind it at once and is kept on the player's PC |
| `/hud edit` | Straight into moving things |
| `/hud toggle` | The whole HUD off and on |
| `/hud cinema` | Black bars and no HUD |
| `/hud reset` | Back to the server's look |

## Frameworks

`framework` in `elcon_hud/config.luau` says where job, gang, money and needs come from.

- **XEL** (`"auto"` picks it when `xel_core` runs). The HUD shows once a character is in,
  with XEL's job and grade, on/off duty, gang, cash, bank, dirty money, company account,
  hunger and thirst. `elcon_hud/xel.luau` is XEL's SDK, unchanged: XEL's `tools/sdk.mjs`
  keeps it up to date with your XEL.
  XEL has its own money, job and needs lines too. Set `hud = "off"` in
  `xel_core/config/config.luau` to have them once.
- **No framework** (`"none"`, or `"auto"` without XEL). The HUD shows from the start: health,
  armour, stamina, voice, location, speedometer, ammo. Job, gang, money and needs show once a
  resource hands them over.
- **Any other framework.** From your game scripts:

  ```lua
  call("elcon_hud", "set", "job", { label = "Vice City PD", grade = "Sergeant", onDuty = true, boss = false })
  call("elcon_hud", "set", "gang", { label = "Saltwater Kings", grade = "OG" })   -- false: no gang
  call("elcon_hud", "set", "money", { cash = 120, bank = 5400 })                -- dirty, society too
  call("elcon_hud", "set", "hunger", 64)                                        -- thirst, stress: 0-100
  call("elcon_hud", "set", "loaded", false)  -- keep the HUD away until your character is in
  ```

  The same from the server, for one player:
  `call("elcon_hud", "set", playerId, "job", { label = "Taxi" })`. `grade` and `onDuty` can be
  left out (then they don't show). `nil` gives the framework's value back. What you set wins
  over XEL's, so you can also add stress or a job of your own on an XEL server.

## Settings

Everything the server decides is in `elcon_hud/config.luau`. After a change:
`restart elcon_hud`.

- `defaults`: the look a new player starts with, and what Reset goes back to. Every option of
  the menu is there, with every part's place.
- `lock`: settings players can't change, by their path in `defaults`. `lock = { "health" }`
  gives everyone the same health bars; `"elements.job.on"` keeps the job line on screen.
- `job`: how the job and gang lines read (`format`, `gangFormat`), the duty tags, jobs that
  never show duty or grade, and with XEL `counts`: a number in front of the job (how many of
  that job are on duty) and after the gang (how many of the gang are on). Off by default.
- `postal`: a postal resource, or `false`. See below.
- `game`: the game's own cash figure and stamina bar go while the HUD shows the same.
- `weapons`: the name over the ammo count, by weapon hash.
- `keys`: optional keys for the menu and for the HUD on and off. None by default.

## Optional extras

### Voice range

The voice icon shows with FasterMP's `voice` resource and lights up while you talk on the
radio. Stock `voice` keeps each player's range (`/voicerange`) to itself. To show it in the HUD,
add these lines to `resources/voice/server.luau`:

```lua
-- At the top of the file:
local labels = { [0] = "whisper", [1] = "normal", [2] = "shout" }
local chosen = {}
net.limit("voice:ask", 2, 2000)
net.on("voice:ask", function(src)
    local mode = chosen[src] or 1
    local metres = voice.set_mode(src, mode)
    if metres ~= nil then net.emit(src, "voice:range", labels[mode], metres) end
end)
on("player_left", function(p) chosen[p.id] = nil end)

-- In the voicerange command, right after `local metres = voice.set_mode(src, mode)`:
    if metres ~= nil then chosen[src] = mode; net.emit(src, "voice:range", label, metres) end
```

FasterMP updates keep a bundled file you changed. The new version goes to `resources/.new/` for
you to merge.

### Postal

The location line asks a postal resource for the nearest postal:
`call(resource, fn, x, y)`, set in `postal` (by default `elcon_postal`, `nearest`). It should
answer `{ code = "3104", area = "Vice Beach" }` (the area shows as the neighbourhood) or just
the code. Nothing happens while that resource isn't running.

## For your other scripts

In the game, while a screen of yours is up:

```lua
call("elcon_hud", "hide", "myscreen") -- the HUD goes
call("elcon_hud", "show", "myscreen") -- and comes back once nothing else hides it
local on = call("elcon_hud", "visible")
```

## Limits

- FasterMP can't hide the game's own health bar yet (it can hide its cash and stamina). With
  custom bars, the game's still comes up for a few seconds with the rest of its HUD (D-pad
  down). "When: With the game's HUD" in the menu makes this HUD come and go with the game's.
- Who is talking is known only to the `voice` resource, so the voice icon doesn't light up for
  plain talking.
- The game gives no gear or engine revs: the dial shows speed, fuel and body damage.
- The game has no area names: the neighbourhood comes from a postal resource that has them.
- Settings are kept in each player's game, per server.

Found a bug or want something added? [Open an issue](https://github.com/elconm/elcon_hud/issues).

## Licence

Made by eLcon. elcon_hud is under the [MIT licence](LICENSE): free to use, change and share,
as long as the copyright notice and the licence stay with it. Each resource folder carries a
copy as `LICENSE.txt`.

Parts by others keep their own licences:

- Fonts in `elcon_hud/ui/fonts/` (Bebas Neue, Oswald, Barlow Condensed, Rajdhani, Teko,
  Chakra Petch, Figtree) are under the SIL Open Font License; each one's licence is beside it.
- Icons are from [Tabler Icons](https://tabler.io/icons), MIT, with its notice at the top of
  `elcon_hud/ui/js/icons.js`, plus a few drawn for this HUD.
- `elcon_hud/xel.luau` is XEL's SDK, LGPL-3.0-or-later. See `elcon_hud/xel-LICENSE.txt`.
