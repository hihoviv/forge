# Development notes

## Where it started

![The original game](docs/before.jpg)

At commit `fd22836` (10 December 2026) FORGE was a working factory game with about 12,500 lines of code and 104 passing tests. It had no documentation. Its simulation could answer "which machine is the bottleneck?", but only about an imaginary factory.

**Why development stopped:** _TO BE WRITTEN BY THE AUTHOR._

## The goal

Take the game's central idea, finding the bottleneck in a chain of machines, and make it useful for a real workshop.

This is a change of direction, not only new features. The game stays in the repository and playable so the two can be compared.

## Decisions

- **A new model instead of reusing the game's.** The game counts ticks and tiles. A workshop thinks in minutes, scrap, wages and working days. What carries over is the recipe data, the save format and the idea.
- **Two answers, not one.** The averages show what the line could do once running. The simulation shows what a day does to that. For the bakery example the averages say 391 loaves and the typical simulated day finishes 303. The gap is the point.
- **Advice has to survive a simulated day.** On paper an $8,500 second oven gets the bakery to its 480 loaves. In simulated days it gets there about 1 day in 10. Adding a $650 proofing rack as well makes it reliable. The averages are now labelled "on paper", and the Simulate page tests changes before recommending them.
- **People can be the bottleneck.** In a small shop two people run every machine. A plan can have one shared team, and each step says how long it ties a person up.
- **Yellow means one thing.** It marks the limiting step and nothing else.
- **The simulator runs in a worker**, so the page stays responsive.
- **Imports are honest about gaps.** An empty furnace in a game save has no recorded recipe, so the import says so instead of guessing.

## Problems met

- The last slice of a simulated day could be lost to rounding. The final slice now always ends exactly at the end of the run.
- A five-step line did not fit beside the side panel, which hid the limiting step. The diagram now has the full width and sizes itself to fit.
- A new plan announced that it "covers your target" using placeholder numbers. It now opens on the first step and says the numbers are placeholders.

- **The simulator was wrong, and it looked convincing.** A machine would not start until there was shelf space for its finished batch, so only two of the bakery's four proofing racks ever ran. That made a second oven look useless. Watching the playback gave it away. Machines now hold a finished batch until there is room, a test covers it, and the bakery's typical day went from 234 to 303.
- **The simulated team made poor choices.** A sample bag line finished 14 a day against 31 on paper, because people cut spare fabric instead of going back to sewing. Fixing that exposed a second fault: they left machines empty that could have run alone. A test now compares 200 simulated hours with the calculated limit.
- Pressing *Apply* on the Simulate page crashed it, because old results were drawn with the new plan. Results now stay with the plan they came from, and an unexpected fault shows a message instead of a blank page.

## Checks

Run on 21 December 2026:

- Type check, 139 tests (104 original, 35 new) and the production build pass.
- Used in a desktop browser at 1440 × 900 and at phone size (375 × 812), light and dark.
- The built site was served from a `/forge/` subfolder, as on GitHub Pages. Planner and game both load without console errors.
- Text contrast of the main text colours is at least 4.5 to 1 in both themes.
- Largest example: about 43,000 batches a day, 40 runs, on screen in about 0.45 seconds, with tested advice after about 1.8 seconds, on the development computer.

Not checked: copying a share link to the clipboard (the test browser blocks it, and the app then shows the link instead), Safari and Firefox, a real phone, a screen reader, printed output, and use by a real workshop.

## Next

- Try it with someone who runs a workshop and correct the wording and assumptions.
- Different skills within a team, and time spent on repairs.
- More than one product on a line.
