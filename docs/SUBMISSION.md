# Submission drafts

Drafts to check and put in your own words. Items marked **AUTHOR** need you.

## Description

**What it is.** FORGE helps small workshops find the step that limits their output. Describe your steps, machines and times, and it shows the limit, what fixing it costs and earns, and what a whole working day looks like.

**Who it is for.** People who make things in steps and plan on paper or in a spreadsheet: bakers, furniture makers, small manufacturers, students learning operations.

**Where it started.** A factory game with 104 tests and no use outside the game. Starting point: https://github.com/hihoviv/forge/commit/fd22836b90019ca14e725f5e68199dc41f3a63b5

**Why it stopped.** **AUTHOR**

**What changed.** The game's bottleneck idea became a planning tool with four parts: line analysis with costed suggestions, a simulated working day, plan comparison, and import of factories from the original game.

**The hard part.** Averages are too optimistic. The bakery example should make 391 loaves a day on paper; the typical simulated day finishes 234, because the line starts empty and steps wait for each other. The first version trusted the averages and recommended an $8,500 oven that made no difference in simulated days. Now every fix on the Simulate page is tested first. For the bakery, more room after proofing helps before any new oven does.

**With another week.** Test it with real workshops, model people shared between steps, and support several products.

## Patch notes

- New: line planner that names the step holding you back
- New: suggestions with cost, extra profit and payback time
- New: simulated working days with breakdowns, delays and full storage
- New: advice tested in simulated days before it is recommended
- New: share a plan with a link
- New: compare plans side by side
- New: open a factory from the original game
- Changed: the game now lives at `game.html`

## Video, about 2 minutes 30

1. **0:00, before.** Open the original game. "This was FORGE: a factory game. It could find a bottleneck, but only in a factory that does not exist."
2. **0:20, the idea.** Open the planner. "Now it does that for real workshops."
3. **0:30, the limit.** Open *Sourdough bakery*. Point at the yellow step. "It makes 391 of the 480 loaves we want. The oven holds it back. These are example numbers."
4. **0:50, the fix.** Read the first suggestion, press *Apply*, then *Undo*.
5. **1:10, a whole day.** Open *Simulate*, press *Play the run*. "On paper, 391. In a simulated day, about 234." Show *What would help*: "The oven alone would not have helped. More room after proofing does."
6. **1:40, compare.** Copy the plan, add an oven in the copy, open *Compare*.
7. **2:00, your own line.** *Plan a new line*, change one step, press *Add a step after this*.
8. **2:15, close.** What you learned and what comes next. **AUTHOR**

## Before submitting

- [ ] Ask the organisers whether turning a game into a tool counts as continuing a project
- [ ] Write why development stopped, here and in DEVELOPMENT.md
- [ ] Read AI_USAGE.md and correct anything that is not how you see it
- [ ] Push, and update the live site
- [ ] Record the video
- [ ] Read Lineage's privacy terms, run it, and read its report before uploading: `npx uselineage --since 2026-12-21T19:00+07:00`
- [ ] Check that the email in `git config user.email` is the one on your GitHub account
- [ ] Submit well before 27 December 2026, 7:00 AM EST
