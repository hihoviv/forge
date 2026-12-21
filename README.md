# FORGE

**Find the step that holds your production line back.**

FORGE is a planner for small workshops: bakeries, furniture makers, anyone who makes things in steps. You describe the steps, machines and times. It tells you which step limits your output, what a fix would cost and earn, and what a whole working day looks like once start-up, queues and breakdowns are counted.

![The front page: a bakery compared under three choices, playing back a simulated day](docs/after.jpg)

## What it does

- **Start by typing.** Write steps as `Bake, 35 min for 24, 2 machines` and the line appears as you type.
- **Line.** Draws the line, works out what every step can make, and names what limits you: a machine, or the people who share the work. Suggests changes with their cost, extra profit and payback time. Apply one with a click, undo it with another.
- **Materials.** Costs, prices and units for everything you buy, make and sell.
- **Simulate.** Runs up to 40 working days with random delays and breakdowns. Play one back, see where work piles up, and see the range you can expect instead of one number. It then tries extra machines, people and storage room in simulated days and recommends what actually helped.
- **Compare.** Puts up to four versions of a plan side by side.

Plans are saved in your browser and never uploaded. You can save them as files, copy a link that contains the whole plan, export to a spreadsheet, or print.

The four examples use made-up numbers and say so on screen.

## Run it

Needs a current version of Node.js.

```bash
npm install
npm run dev      # start it locally
npm test         # run the tests
npm run build    # type check and build to dist/
```

`index.html` is the planner. `game.html` is the original factory game this project started as. A factory exported from the game opens in the planner.

## How it works

| Folder | What is in it |
|---|---|
| `src/line/model` | The plan, its validation and repair, examples, import and export |
| `src/line/engine` | Capacity and cost maths, suggestions, the day simulator |
| `src/line/store` | Saving in the browser |
| `src/line/ui` | The screens |
| everything else in `src` | The original game |

Built with TypeScript, React and Vite. The planner has no chart or state library; the diagram and charts are plain HTML and SVG. The game uses PixiJS.

## Known limits

- One finished product per plan, and one step per material.
- A shared team moves between steps instantly, everyone can do every job, and repairs take none of their time.
- Advice from simulated days covers machines and storage room, not faster batches or longer days. Extra room is not priced.
- Plans live in one browser. Move them between computers with a link or a file.

See [CHANGELOG.md](CHANGELOG.md), [DEVELOPMENT.md](DEVELOPMENT.md) and [AI_USAGE.md](AI_USAGE.md).
