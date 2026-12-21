# Changelog

## Hackathon work, from 21 December 2026

### Added
- **Line planner**, now the main page. Describe a production line; see its limit, costs and profit.
- **Type your steps** and see the line take shape.
- **Shared teams**: people can be the limit, in the averages and in the simulation.
- **Front-page demo** that compares three choices for a bakery, computed live.
- **Suggestions** with cost, extra profit and payback time, applied in one click.
- **Day simulator** with random delays, breakdowns and full storage. Plays back over the diagram and reports the range over up to 40 runs.
- **Advice tested in simulated days**: tries extra machines, people and storage room, and finds a set that reaches the target 9 days in 10 where it can.
- **Days that carry on** from the work left the evening before.
- **Share links** that hold the whole plan, with nothing sent to a server.
- **Comparison** of up to four plans.
- **Import from the original game**: open a factory exported from FORGE and see its limit.
- Undo and redo, automatic saving, plan files, spreadsheet export, printing, light and dark themes, phone layout.
- Recovery of damaged plans: bad values are repaired and listed; unreadable plans can be downloaded before removal.
- 35 tests for the planner.

### Fixed
- The simulator stopped machines from starting until there was room for their finished batch. They now hold it until there is room. Simulated results from the first published version were too low for lines with slow batches.
- A shared team now loads machines that run on their own first, and people return to the machine they just finished with. Before, they made parts nobody needed while machines stood empty.

### Changed
- The original game moved from `index.html` to `game.html`. Its rules and saves are unchanged.
- Asset paths are relative, so the site runs from a subfolder.

## Before the hackathon, 9 and 10 December 2026

The starting point is commit `fd22836b90019ca14e725f5e68199dc41f3a63b5`.

- A single-player factory game: mining, belts, fluids, power, research, contracts, scenarios, blueprints, saves and a tutorial.
- 104 tests.
- No README, no use outside the game.
