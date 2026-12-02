# Living fishtank

A planted tropical community aquarium that you look after in the browser. Made for day 1 of
[Advent of AI Slop](https://advent-of-slop.quesma.com) (December 2026).

**Live:** https://ideasasylum.github.io/advent-of-slop-01-living-fishtank/

[![The tank at feeding time](docs/demo.gif)](docs/demo.mp4)

[Watch the full 2½-minute video](docs/demo.mp4): stocking, planting, feeding, scraping and the water readings changing over
a few tank days.

## The fish

Fifteen of the most popular community fish, each drawn with its own shape, colours and markings, and each with its own
habits.

| Fish | Where it swims | Social | Notes |
| --- | --- | --- | --- |
| Neon tetra | Middle | Schools, 6+ | Colours dull at night and when stressed |
| Rummy-nose tetra | Middle | Schools, 8+ | Swims laps end to end; red nose fades when the water goes off |
| Harlequin rasbora | Upper middle | Schools, 8+ | |
| Zebra danio | Top | Schools, 6+ | Fast, always moving, dashes |
| Tiger barb | Middle | Schools, 6+ | Quick and dashy; nips long fins, less so in a big group |
| Cherry barb | Lower middle | Loose group, 5+ | Red males, tan females |
| Guppy | Top | Loose group | Livebearer; showy males, plain females |
| Platy | Middle | Loose group | Livebearer; grazes algae |
| Molly | Upper middle | Loose group | Livebearer; grazes algae; heavy bioload |
| Swordtail | Upper middle | Loose group | Livebearer; males grow the sword |
| Dwarf gourami | Upper middle | Alone | Slow, feels its way with thread-like fins |
| Angelfish | Middle | Alone | Big bioload; eats fry |
| Panda corydoras | Bottom | Small groups, 6+ | Sifts the sand, darts up for air |
| Bristlenose pleco | Bottom | Alone | Grazes algae off the glass, most active in the dark |
| Kuhli loach | Bottom | Loose group, 5+ | Hangs around rocks and wood |

Fish keep to their level of the tank, swim at their own pace (each fish varies a little from its species), school
loosely or keep to themselves, and look for food they can reach: flakes at the surface for the top and middle, pellets
on the sand for the bottom dwellers. Click a fish to see its health, hunger and group size.

## Looking after the tank

- **Fish**: pick a species, colour and number, then click the water to release them. The card shows what the stocking
  will be afterwards.
- **Plants**: vallisneria, Amazon sword, rotala, crypts and dwarf hairgrass go in the sand; java fern and anubias tie
  onto rock or wood; frogbit floats.
- **Rocks**: seiryu stone, dragon stone and spider wood, in three sizes. Fish swim around the stones.
- **Feed**: flakes float and then drift down; sinking pellets go straight to the bottom.
- **Scrape**: drag across the front glass to clear algae.
- **Gravel vac**: drag over the sand to siphon out waste and leftover food. It changes a little water as it goes.
- **Water change**: replaces 25% of the water.
- **Remove**: net out a fish, or take out a plant or rock.

The lights run on a timer (or stay on or off), and time can run at 1×, 5× or 20×. At 1× a tank day takes six minutes.

## The simulation

A simplified version of what happens in a real tank:

- **Nitrogen cycle.** Fish give off ammonia, and uneaten food and waste on the sand rot into more of it. Filter
  bacteria turn ammonia into nitrite and nitrite into nitrate. The bacteria grow to match the load, but slowly, so
  adding a lot of fish at once gives an ammonia spike followed by a nitrite spike, as in a real "mini cycle".
- **Nitrate.** It builds up steadily. Plants take it up as they grow, and water changes and gravel vacuuming dilute it
  (tap water brings 5 ppm back in).
- **Algae.** It grows on the glass in patches, faster with light and nitrate, slower with lots of plants. Floating
  plants shade it out, and grazers (pleco, platies, mollies) eat it.
- **Fish health.** Ammonia, nitrite, high nitrate, overcrowding, hunger and being in too small a school all stress the
  fish, each species by a different amount. Stressed fish lose their colour and can die. They recover in good water.
- **Stocking.** Each species has a bioload, and the tank is full at 100%. Above that, ammonia and nitrate climb faster
  than the filter and plants can manage.
- **Breeding.** Healthy, well-fed livebearers have fry from time to time, as long as the tank isn't overstocked. Fry
  grow up over a few tank days, unless an angelfish finds them first.

The readings are shown as test-kit colours. The tank is saved in the browser, and when you come back it catches up on
the time you were away (up to one tank day).

## How it's made

Vite and TypeScript, drawing on a single 2D canvas. There are no images: the fish, plants, rocks, sand and light are
all drawn in code. The tank is drawn in simple perspective, with depth haze, light shafts, caustics on the sand and a
day/night cycle.

| File | What it does |
| --- | --- |
| `src/species.ts`, `src/draw.ts` | The fish species and how each is drawn |
| `src/fish.ts` | Swimming, schooling, feeding and the other behaviours |
| `src/sim.ts` | Water chemistry, health, breeding and algae |
| `src/plants.ts`, `src/decor.ts` | Plants, rocks and wood |
| `src/render.ts` | The tank scene |
| `src/main.ts`, `src/ui.ts` | Tools, panels and input |
| `src/state.ts`, `src/save.ts` | Tank state and saving |

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build
```

Every push to `main` publishes to GitHub Pages. See [AGENTS.md](AGENTS.md) for the template's details.
