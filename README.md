# Personal website

A futurist, minimal one-page site in plain HTML, CSS and JavaScript (ES modules). There's no build step and no libraries, and it's ready for GitHub Pages.

## What's in it

| Feature | File | What it does |
|---|---|---|
| Agent swarm | `js/swarm.js` | Six cursor "agents" type the page out as you scroll, character by character, highlighting what they type in their own color with a blinking caret, drop the cats into their box, and launch the pendulums. Click **build %** in the top bar to skip. |
| Particle shape | `js/particles.js` | 150,000 particles simulated on the GPU (WebGL2); a slider beside it sets anywhere from 5,000 to 300,000. Your cursor blasts them apart. Click the shape's name to choose which shapes come up (`js/picker.js`); the choice is saved in the browser. **Integrity** is the share of particles in their original place, measured from a sample of 4,096 of them; when it dips below 35% the shape shatters and re-forms as the next one: icosahedron, Porsche 911 GT3 RS (992.2), Lamborghini Aventador SVR, Corvette C8 ZR1, widebody Nissan 370Z, BMW M4 Competition, torus knot, tesseract, gyroscope, double helix. The cars are modeled by hand in `js/cars.js` from real measurements, and built in a worker (`js/cars.worker.js`) so the page stays smooth. |
| Box of cats | `js/cats.js` | A box of cat emojis that behaves like a liquid, sitting unannounced between Work and About. Swipe to slosh them around (each cat you hit changes color); click to shove. Everything is slippery: your cursor pushes cats but never drags them, and they slide off each other and the walls. One slider under the box sets how many cats there are, from 1 to 25,000 on a logarithmic scale; their size follows, so together they always fill about the same share of the box. A single cat grows to fill it top to bottom. The liquid is a FLIP fluid simulation on a coarse grid, the method used for film and game water, so it flows smoothly and settles calmly. Cats are drawn on one canvas, so even 25,000 stay smooth. |
| Double pendulums | `js/pendulum.js`, `js/pendgl.js` | A second box, at the bottom of the page: rainbow double pendulums (10 to start, at 0.4× gravity) on one pivot, each launched 0.001° further round than the last. For a few seconds they swing as one, a single pendulum slowly shifting through the rainbow, then chaos splits them into a rainbow: a difference far too small to see decides where each one ends up. Click anywhere inside the dotted circle to launch them from there (press and drag to aim; a ghost shows the pose first). High launches turn chaotic; low ones swing together for much longer. Three sliders under the box set gravity (0.1× to 5×), how many pendulums there are (1 to 3,000, on a logarithmic scale) and the angle between neighbouring launches (0.000001° to 1°, also logarithmic); changing the count or the angle launches them again from the same spot. The readout shows how far apart the weights have drifted. Exact equations of motion, stepped with RK4, so they keep their energy. Drawn with WebGL2, which bends each trail along the true curve between steps. |
| Buddies | `js/buddy.js`, `js/pets.js` | The panel at the bottom of every page, closed until you open it. Collect 25 pixel-art pets in five rarities. Common ones are house pets drawn at 16×16; each rarer tier is drawn at higher resolution (20, 24, 28, then 32×32) and gets stranger, up to a dragon and a phoenix. A free roll comes every minute and a special roll every 3 minutes; the special roll is much likelier to land something rare (50% rare or better, against 18%). Rolls can also be bought with bits (20 for a roll, 50 for a special). A repeat adds pity points by rarity (common 1, uncommon 2, rare 5, epic 10, legendary 20); at 100 the next roll is sure to be epic or better, and the counter starts again (`PITY`, `PITY_MAX` in `js/progress.js`). A "?" by the odds opens a table of every rarity's chance. The pet you roll (or pick from your collection) is your buddy: it rests at the bottom of the screen and now and then wanders somewhere, then rests again. Click it and it hops and says its name; drag it to pick it up and put it down somewhere else. It swings as you carry it, tilting more the faster you move, and glides a little if you let go mid-throw. Everything (collection, names, levels, bits, timers, tint) is saved in the visitor's browser (localStorage), so it stays across visits on that browser; clearing site data or switching browsers starts fresh. The **buddy** button in the top bar turns the whole thing on and off. There is also a secret 21st, the Rainbow Dragon (36×36): hidden from the collection, the tint menu and the roll reel until you have it. A special roll has a 1 in 200 chance of it and a trip to deep sky a 1 in 40 chance (odds in `SECRET`, `js/pets.js`). Its tint goes slowly round the color wheel. |
| Tints | `js/tint.js`, `js/colors.js` | Every buddy you own unlocks its main color as a tint, picked from the **tint** menu next to the light/dark toggle. A tint mixes the color into the background, text and lines (and the particles and pendulum box), so the whole site clearly takes on that hue while keeping its layout, contrast and orange highlights. Works in both themes and is saved in the visitor's browser. |
| Names, bits and levels | `js/progress.js`, `js/perks.js` | Click **rename** under your buddy to give it a name of your own. **Sell** any pet for bits: 5 for a common, up to 200 for a legendary. Rolling one you already have gives you a spare (a small square marks it in the collection); selling your last copy asks you to click again, then removes the pet from your collection along with its level, name and tint. Spend bits on **level up**, from level 1 to 5: 5, 15, 40 and 100 bits, so the first levels come quickly. Each level adds a perk to the pet's tint, shown as five small bars in the panel and as +n in the tint menu: **accents** at 2 (the orange highlights and focus rings take the color), **grids** at 3 (the dot grids, box borders and section numbers), **footprints** at 4 (the buddy leaves fading pixel prints), then at 5 both **dust** (specks of pixel dust drift up the page) and **crown** (the particle shape turns the color, and the buddy wears a little crown). Once a pet has levelled up, the level in the panel is a menu: show it at any level it has reached, to drop perks you'd rather not have (a lower level turns off the higher perks and the crown, and the higher levels stay unlocked). Bits also **buy** rolls whenever you like (15 for a roll, 30 for a special), without touching the free-roll timers. The panel's header counts your pets (spares included) next to how many of the 20 kinds you've found. |
| Tiers and the page frame | `js/frame.js`, `js/levelup.js` | Every level is a tier with its own name and look: **plain** (1), **spark** (2), **flare** (3), **blaze** (4) and **crowned** (5). Your buddy's tier draws a frame around the whole page in its color, more intricate each tier: a hairline with corner pixels (spark), then corner brackets and marks mid-side (flare), then ruler ticks, inner brackets and pixel diamonds (blaze), then a double line, dotted tails on the brackets, a crown on the top edge and two bright runners chasing round (crowned). The panel and the buddy change too: a color bar, then a colored frame with corner brackets, then marching stripes in the header and a second frame; an outline, sparkles, orbiting pixels and rays round the buddy. Each square in the collection shows its pet's level as a bar. Levelling up throws a burst of pixel sparks from the buddy (more each level) and blinks the new tier's pieces of the frame in. Pick a lower level in the menu and the frame follows. |
| Slider bubbles | `js/slider.js` | Pressing a slider pops up its value in a bubble on a loose spring: the faster you drag, the faster it flies, leaning and stretching before it settles. |
| Sky | `js/sky.js` | Behind the whole page. Dark: a night sky of stars (a few tinted blue or warm, a denser faint band like the Milky Way), bright ones twinkling, and a shooting star every 5 to 14 seconds. Light: a pale blue day sky with flat white clouds drifting, and every 9 to 22 seconds a plane drawing a contrail that widens and fades. Both drift slightly as you scroll. During the theme wipe the old sky stays wherever the wave hasn't reached. Still with reduce motion. |
| Expeditions | `expeditions.html`, `js/expeditions.js`, `js/trips.js` | A second page, linked from the top bar and the buddy panel. Send up to three buddies into the sky (low clouds 2m, high winds 8m, the moon 20m, deep sky 45m); a map shows how high each one is, and trips keep going with the page closed. A buddy that's away leaves the home page until it's back. Each returns with one of ten finds that change the home page: a pixel moon, rainbow comet tails, meteor showers and your buddy as a constellation at night; a hot-air balloon and a pixel rainbow by day; star-shaped slider knobs; agents named after your buddies; the cat box full of buddies; and a statue of your buddy as a particle shape. Farther trips find rarer things, rarer and higher-level buddies are luckier, and a repeat is traded for bits. Finds can be switched on and off. Rules and odds are at the top of `js/trips.js`. |
| PC | `pc.html`, `js/pc.js` | The parts in the PC, linked from the top bar and the contact links. Plain HTML, one `<li>` per part. |
| Phone menu | `js/menu.js` | On small screens the top bar's links move into a full-screen menu, made from the same `<nav>` in the HTML. The buddy switch sits there too. |
| Photo ring | `js/ring.js`, `photos/` | The turning cylinder of photos on the PC page. Drag to spin it, arrow keys step through it, space pauses it. To add a photo, put it in `photos/` and add an `<li>` in `pc.html`. Photos are spaced evenly, and the cylinder gets less tall as you add more. A tenth of each one's height is trimmed; `data-focus` picks which part to keep (0 top, 100 bottom). |
| Liquid theme wipe | `js/theme.js` | Switching light/dark spreads the new theme across the page like spilled liquid, starting from where you clicked. The page keeps running and responding while it spreads, and nothing changes color until the liquid reaches it: the cats, pendulums, buddy and agent cursors are kept out of the effect, and the buddy panel holds its old colors until the wave arrives. If you add something colorful of your own (images, emoji), add its selector to the `.theme-wiping` rules in `style.css` so it isn't tinted early. |

The fun parts come with no instructions on purpose: visitors find them. Each part runs on its own, so if one fails the rest still work. Animations only run while their section is on screen. With "reduce motion" turned on, the swarm and wipe are skipped and everything shows at once. Without JavaScript, it's a plain readable page.

## Make it yours

Search `index.html` for `EDIT:` comments: your name, intro, projects, about, email and links. Add `resume.pdf` next to `index.html`, or delete that link.

Things you can tune:

- **Accent color:** `--accent` at the top of `style.css`, and the hot particle color `uHot` in `js/particles.js`.
- **When the shape breaks:** `BREAK_BELOW` in `js/particles.js` (0.35 = when fewer than 35% of particles are in place).
- **Particle count:** `COUNT` (to start) and `MAX_COUNT` (the slider's top end) in `js/particles.js`.
- **Theme colors:** the light theme is the exact opposite of the dark one; the theme wipe depends on that. If you change one, set the other to its inverse (each channel `255 - value`).
- **The agents' names and colors:** `AGENTS` in `js/swarm.js`.
- **Which elements get typed:** any element with `data-build`. Mark values that scripts keep updating with `data-live` so they're left alone.
- **Typing speed:** `TYPE_TIME` in `js/swarm.js`.
- **The space around your cursor:** `CLEAR` in `js/particles.js` is how fast it empties of particles, and `CURSOR_R` in `js/cats.js` is how wide it is among the cats. Both act along the cursor's whole path, so fast swipes leave no gaps.
- **Number of cats:** `AREA_PER_CAT` in `js/cats.js` sets how many there are at first (smaller means more cats), and `MAX_CATS` sets the slider's top end.
- **How the cat liquid flows:** in `js/cats.js`, `FLIP` sets the character (lower is thicker and calmer, higher is livelier and splashier), `DRAG` sets how quickly it settles, and `GRAVITY` and `MAX_SPEED` set how heavy and how fast it is. `MAX_FILL` is how much of the box the cats cover together.
- **The pendulums:** in `js/pendulum.js`, `COUNT`, `SPREAD` and `START_GRAVITY` are where the three sliders start (how many; degrees between neighbouring launches, where smaller means they stay together longer; and how fast they swing), and `MAX_COUNT` is the count slider's top end. Also there: `REACH` (how much of the box the arms span), `TRAIL` (trail length) and `START` (the pose they launch from when nobody picks one).
- **Buddies:** `FREE_EVERY` and `SPECIAL_EVERY` (roll timers), `SPEED` and `REST` (how it wanders) and `PX` (screen pixels per pet pixel) in `js/buddy.js`. In `js/pets.js`: the odds and resolution for each rarity (`RARITIES`) and the pets themselves. Each pet is a short list of shapes (ellipses, polygons, thick lines, eyes) on a 0–1 square; they're turned into pixels at the pet's resolution and get shading and an outline automatically, so you can redraw a pet or add one without touching any pixels. `tint` is the color it unlocks.
- **Tints:** how strongly a tint shows is the percentages in the `:root[data-tint]` rules near the top of `style.css` (higher = less tint).
- **Tiers:** tier names (`TIERS` in `js/progress.js`), sparks per level (`SPARKS` in `js/levelup.js`), and the frame's pieces, inset and runner speed (`js/frame.js`).
- **Bits and levels:** sell prices (`SELL`), roll prices (`BUY`), pity points (`PITY`, `PITY_MAX`), level costs (`COSTS`), the top level (`MAX_LEVEL`) and the perks with the level each unlocks at (`PERKS`) are in `js/progress.js`. What each perk looks like: accents and grids are the `data-tint-perks` rules near the top of `style.css`, footprints and the crown are in `js/buddy.js`, dust is `js/perks.js`, and the gold particles are in `js/particles.js`.

## Preview locally

ES modules need a server (opening the file directly won't work):

```bash
python3 tools/serve.py
```

Then open http://localhost:8765.

## Before you commit

```bash
python3 tools/stamp.py
```

This gives the scripts and styles a new version in every page, so visitors never get the new page with an old saved script. Run it after any change to `style.css` or `js/`.

## Browser support

- The liquid wipe uses `backdrop-filter` with a CSS mask (all current major browsers). Browsers without it switch themes instantly.
- The particle shape needs WebGL2, which nearly every current browser has. Without it, the hero shows just the text.

## Publish on GitHub Pages

1. Create a public repo named `<your-username>.github.io`.
2. Push these files to its `main` branch.
3. In the repo, go to **Settings → Pages**, set Source to **Deploy from a branch**, and choose `main` and `/ (root)`.
4. Your site goes live at `https://<your-username>.github.io` within a minute or two.
