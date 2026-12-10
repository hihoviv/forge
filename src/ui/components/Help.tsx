const KEYS: [string, string][] = [
  ['1 – 0 and letters', 'Select building: each toolbar card shows its key'],
  ['Left click', 'Place building / select'],
  ['Left drag', 'Lay a belt or pipe run (drag onto a machine to feed it) · pan (select tool)'],
  ['Right / middle drag', 'Pan camera'],
  ['Right click', 'Cancel tool / deselect'],
  ['Mouse wheel', 'Zoom to cursor'],
  ['W A S D / arrows', 'Pan (hold Shift for fast)'],
  ['R / Shift+R', 'Rotate tool or selected building'],
  ['Q', 'Pipette: copy building under cursor'],
  ['X', 'Demolish tool (click or drag a rectangle)'],
  ['Del / Backspace', 'Demolish selected'],
  ['Ctrl/⌘ + Z', 'Undo'],
  ['Ctrl/⌘ + Shift + Z, Ctrl + Y', 'Redo'],
  ['Ctrl/⌘ + S', 'Save'],
  ['Space', 'Pause / resume'],
  [', and .', 'Slower / faster simulation'],
  ['Ctrl/⌘ C · V', 'Copy (drag over buildings) · paste the copy (R rotates it)'],
  ['L', 'Logistics (belt flow) overlay'],
  ['O', 'Machine status overlay'],
  ['G', 'Power grid overlay'],
  ['▦ Heat (top bar)', 'Utilisation heatmap: what is idle, what is saturated'],
  ['P', 'Production statistics'],
  ['T', 'Research'],
  ['C', 'Contracts'],
  ['N', 'Notification centre'],
  ['Home', 'Return camera to HQ'],
  ['F3', 'Performance overlay'],
  ['H or ?', 'This help'],
  ['Esc', 'Cancel / close'],
];

export function HelpOverlay({ onClose, onTutorial }: { onClose: () => void; onTutorial?: () => void }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <div className="title">Controls & Shortcuts</div>
          {onTutorial && (
            <button className="btn small" onClick={onTutorial} title="Walk through the basics step by step in this factory">
              ▶ Start tutorial
            </button>
          )}
          <button className="x" onClick={onClose}>✕</button>
        </div>
        <div className="help-grid">
          {KEYS.map(([k, v]) => (
            <div key={k} className="help-row">
              <kbd>{k}</kbd>
              <span>{v}</span>
            </div>
          ))}
        </div>
        <div className="help-tips">
          <b>Getting started</b>
          <ol>
            <li>Place an <b>Excavator Drill</b> (3) on an ore deposit. Its teal port is the output.</li>
            <li>Drag <b>Conveyor Belts</b> (1) from the output toward a <b>Blast Furnace</b> (4). Belts must point into an orange input port.</li>
            <li>Furnaces burn <b>Coal</b>: mine a coal deposit and merge it onto the ore belt, or feed the second input.</li>
            <li>Belt ingots into a <b>Hydraulic Press</b> (5) for plates and gears, then into the <b>Freight Terminal</b> to earn credits.</li>
            <li>Build an <b>R&D Lab</b> (K) and open <b>Research</b> (T). Projects cost credits plus sample items delivered to labs, and unlock new buildings, recipes and speed bonuses.</li>
            <li><b>Contracts</b> (C) pay a premium for delivering a fixed amount of one product to your Freight Terminals before a deadline.</li>
            <li>Power: a <b>Coal Generator</b> (8) fed with coal, wired with <b>Power Poles</b> (9), runs electric <b>Assembly Plants</b> (0) that build circuits, motors, frames and displays.</li>
            <li><b>Underground Belts</b> (U): place an entrance, then an exit facing the same way up to 5 tiles ahead.</li>
            <li><b>Fast</b> (B) and <b>Express</b> (M) belts carry 15 and 22.5 items/s. Drag them over an existing run to upgrade it in place — items stay on and you only pay the difference.</li>
            <li><b>Fluids</b>: drag <b>Pipes</b> (I) from an <b>Offshore Pump</b> (V, on a shore) or an <b>Oil Pumpjack</b> (E, on a dark oil seep) to a <b>Refinery</b> (Z). Everything joined by pipe shares one pool of a single fluid.</li>
            <li>A <b>Logic Sensor</b> (Y) reads a stock level behind it and pauses machines within 4 tiles while its condition is false.</li>
            <li>A <b>Belt Splitter</b> (J) divides a belt three ways; give it a filter to sort one item out of a mixed belt.</li>
            <li>Copy (⧉) a working layout, then open the <b>Library</b> (▤) to save it by name and paste it again in any game.</li>
            <li><b>Statistics → Planner</b> works out the machines, drills, coal, power, build cost and payback for any product at a target rate.</li>
            <li>Watch the top bar for <b>market events</b>: a boom (▲) raises one product's price for a few minutes, a glut (▼) lowers it.</li>
            <li>The end goal: research <b>Robotics</b>, build the <b>Grand Observatory</b> and deliver its four construction stages.</li>
            <li>The inspector explains exactly why any machine is idle, starved, blocked or out of fuel.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
