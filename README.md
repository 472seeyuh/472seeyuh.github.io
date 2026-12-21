# Personal website

A futurist, minimal one-page site in plain HTML, CSS and JavaScript (ES modules). There's no build step and no libraries, and it's ready for GitHub Pages.

## What's in it

| Feature | File | What it does |
|---|---|---|
| Agent swarm | `js/swarm.js` | Six cursor "agents" type the page out as you scroll, character by character, highlighting what they type in their own color with a blinking caret, drop the cats into their box, and launch the pendulums. Click **build %** in the top bar to skip. |
| Particle shape | `js/particles.js` | 150,000 particles simulated on the GPU (WebGL2); a slider beside it sets anywhere from 5,000 to 300,000. Your cursor blasts them apart. Break the shape enough and it re-forms as the next one: icosahedron, torus knot, tesseract, gyroscope, double helix. |
| Box of cats | `js/cats.js` | A box of cat emojis that behaves like a liquid, sitting unannounced between Work and About. Swipe to slosh them around (each cat you hit changes color); click to shove. Everything is slippery: your cursor pushes cats but never drags them, and they slide off each other and the walls. One slider under the box sets how many cats there are, from 1 to 25,000 on a logarithmic scale; their size follows, so together they always fill about the same share of the box. A single cat grows to fill it top to bottom. The liquid is a FLIP fluid simulation on a coarse grid, the method used for film and game water, so it flows smoothly and settles calmly. Cats are drawn on one canvas, so even 25,000 stay smooth. |
| Double pendulums | `js/pendulum.js` | A second box, at the bottom of the page: rainbow double pendulums (10 to start, at 0.4× gravity) on one pivot, each launched 0.001° further round than the last. For a few seconds they swing as one, a single pendulum slowly shifting through the rainbow, then chaos splits them into a rainbow: a difference far too small to see decides where each one ends up. Click anywhere inside the dotted circle to launch them from there (press and drag to aim; a ghost shows the pose first). High launches turn chaotic; low ones swing together for much longer. Three sliders under the box set gravity (0.1× to 3×), how many pendulums there are (1 to 1,000, on a logarithmic scale) and the angle between neighbouring launches (0.000001° to 1°, also logarithmic); changing the count or the angle launches them again from the same spot. The readout shows how far apart the weights have drifted. Exact equations of motion, stepped with RK4, so they keep their energy. |
| Buddies | `js/buddy.js`, `js/pets.js` | Collect 20 pixel-art pets in five rarities. Common ones are house pets drawn at 16×16; each rarer tier is drawn at higher resolution (20, 24, 28, then 32×32) and gets stranger, up to a dragon and a phoenix. A free roll comes every minute and a special roll every 3 minutes; the special roll is much likelier to land something rare (50% rare or better, against 18%). The pet you roll (or pick from your collection) is your buddy: it rests at the bottom of the screen and now and then wanders somewhere, then rests again. Click it and it hops and says its name; drag it to pick it up and put it down somewhere else. It swings as you carry it, tilting more the faster you move, and glides a little if you let go mid-throw. Everything (collection, names, levels, bits, timers, tint) is saved in the visitor's browser (localStorage), so it stays across visits on that browser; clearing site data or switching browsers starts fresh. The **buddy** button in the top bar turns the whole thing on and off. |
| Tints | `js/tint.js`, `js/colors.js` | Every buddy you own unlocks its main color as a tint, picked from the **tint** menu next to the light/dark toggle. A tint mixes the color into the background, text and lines (and the particles and pendulum box), so the whole site clearly takes on that hue while keeping its layout, contrast and orange highlights. Works in both themes and is saved in the visitor's browser. |
| Names, bits and levels | `js/progress.js`, `js/perks.js` | Click **rename** under your buddy to give it a name of your own. **Sell** any pet for bits: 5 for a common, up to 200 for a legendary. Rolling one you already have gives you a spare (a small square marks it in the collection); selling your last copy asks you to click again, then removes the pet from your collection along with its level, name and tint. Spend bits on **level up**, from level 1 to 5: 5, 15, 40 and 100 bits, so the first levels come quickly. Each level adds a perk to the pet's tint, shown as five small bars in the panel and as +n in the tint menu: **accents** at 2 (the orange highlights and focus rings take the color), **grids** at 3 (the dot grids, box borders and section numbers), **footprints** at 4 (the buddy leaves fading pixel prints), then at 5 both **dust** (specks of pixel dust drift up the page) and **crown** (the particle shape turns the color, and the buddy wears a little crown). Once a pet has levelled up, the level in the panel is a menu: show it at any level it has reached, to drop perks you'd rather not have (a lower level turns off the higher perks and the crown, and the higher levels stay unlocked). Bits also **buy** rolls whenever you like (15 for a roll, 30 for a special), without touching the free-roll timers. The panel's header counts your pets (spares included) next to how many of the 20 kinds you've found. |
| Level-up celebration and tiers | `js/levelup.js` | Every level is a tier with its own name and look: **plain** (1), **spark** (2: a color bar on the panel, a pixel outline on the buddy), **flare** (3: the panel framed in color with corner brackets, sparkles blink around the buddy), **blaze** (4: hazard stripes march along the panel's header, pixels orbit the buddy) and **crowned** (5: a second frame, rays turning behind the buddy, and the crown). Each square in the collection shows its pet's level as a bar. Levelling up is a deliberately over-the-top show that grows every tier: a ripple of pixel blocks spreads from the buddy, confetti bursts, the buddy leaps and flips, and a banner sweeps across the screen with the new number rolling in, the five tiers lit up to the new one, and the perk it unlocked. From level 3 the particle shape is knocked apart and sparkles fly; from 4 a second ripple follows, the page shakes and the cats get thrown into the air; at 5 the ripples cover the whole screen, confetti rains from the top and a "max" stamp lands. Escape skips it; with reduce motion only the banner shows. |
| Slider bubbles | `js/slider.js` | Pressing a slider pops up its value in a bubble on a loose spring: the faster you drag, the faster it flies, leaning and stretching before it settles. |
| Liquid theme wipe | `js/theme.js` | Switching light/dark spreads the new theme across the page like spilled liquid, starting from where you clicked. The page keeps running and responding while it spreads, and nothing changes color until the liquid reaches it: the cats, pendulums, buddy and agent cursors are kept out of the effect, and the buddy panel holds its old colors until the wave arrives. If you add something colorful of your own (images, emoji), add its selector to the `.theme-wiping` rules in `style.css` so it isn't tinted early. |

The fun parts come with no instructions on purpose: visitors find them. Each part runs on its own, so if one fails the rest still work. Animations only run while their section is on screen. With "reduce motion" turned on, the swarm and wipe are skipped and everything shows at once. Without JavaScript, it's a plain readable page.

## Make it yours

Search `index.html` for `EDIT:` comments: your name, intro, projects, about, email and links. Add `resume.pdf` next to `index.html`, or delete that link.

Things you can tune:

- **Accent color:** `--accent` at the top of `style.css`, and the hot particle color `uHot` in `js/particles.js`.
- **How hard the shape is to break:** `BREAK_AT` in `js/particles.js`.
- **Particle count:** `COUNT` (to start) and `MAX_COUNT` (the slider's top end) in `js/particles.js`.
- **Theme colors:** the light theme is the exact opposite of the dark one; the theme wipe depends on that. If you change one, set the other to its inverse (each channel `255 - value`).
- **The agents' names and colors:** `AGENTS` in `js/swarm.js`.
- **Which elements get typed:** any element with `data-build`. Mark values that scripts keep updating with `data-live` so they're left alone.
- **Typing speed:** `TYPE_TIME` in `js/swarm.js`.
- **Number of cats:** `AREA_PER_CAT` in `js/cats.js` sets how many there are at first (smaller means more cats), and `MAX_CATS` sets the slider's top end.
- **How the cat liquid flows:** in `js/cats.js`, `FLIP` sets the character (lower is thicker and calmer, higher is livelier and splashier), `DRAG` sets how quickly it settles, and `GRAVITY` and `MAX_SPEED` set how heavy and how fast it is. `MAX_FILL` is how much of the box the cats cover together.
- **The pendulums:** in `js/pendulum.js`, `COUNT`, `SPREAD` and `START_GRAVITY` are where the three sliders start (how many; degrees between neighbouring launches, where smaller means they stay together longer; and how fast they swing), and `MAX_COUNT` is the count slider's top end. Also there: `REACH` (how much of the box the arms span), `TRAIL` (trail length) and `START` (the pose they launch from when nobody picks one).
- **Buddies:** `FREE_EVERY` and `SPECIAL_EVERY` (roll timers), `SPEED` and `REST` (how it wanders) and `PX` (screen pixels per pet pixel) in `js/buddy.js`. In `js/pets.js`: the odds and resolution for each rarity (`RARITIES`) and the pets themselves. Each pet is a short list of shapes (ellipses, polygons, thick lines, eyes) on a 0–1 square; they're turned into pixels at the pet's resolution and get shading and an outline automatically, so you can redraw a pet or add one without touching any pixels. `tint` is the color it unlocks.
- **Tints:** how strongly a tint shows is the percentages in the `:root[data-tint]` rules near the top of `style.css` (higher = less tint).
- **Level-ups:** tier names (`TIERS` in `js/progress.js`), and how far the ripple reaches, how much confetti, how hard the page shakes and how long the banner stays at each level (`REACH`, `CONFETTI`, `SHAKE`, `HOLD` at the top of `js/levelup.js`).
- **Bits and levels:** sell prices (`SELL`), roll prices (`BUY`), level costs (`COSTS`), the top level (`MAX_LEVEL`) and the perks with the level each unlocks at (`PERKS`) are in `js/progress.js`. What each perk looks like: accents and grids are the `data-tint-perks` rules near the top of `style.css`, footprints and the crown are in `js/buddy.js`, dust is `js/perks.js`, and the gold particles are in `js/particles.js`.

## Preview locally

ES modules need a server (opening the file directly won't work):

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Browser support

- The liquid wipe uses `backdrop-filter` with a CSS mask (all current major browsers). Browsers without it switch themes instantly.
- The particle shape needs WebGL2, which nearly every current browser has. Without it, the hero shows just the text.

## Publish on GitHub Pages

1. Create a public repo named `<your-username>.github.io`.
2. Push these files to its `main` branch.
3. In the repo, go to **Settings → Pages**, set Source to **Deploy from a branch**, and choose `main` and `/ (root)`.
4. Your site goes live at `https://<your-username>.github.io` within a minute or two.
