const KEYS: [string, string][] = [
  ['1 – 7', 'Select building (see toolbar)'],
  ['Left click', 'Place building / select'],
  ['Left drag', 'Lay conveyor run (belt tool) · pan (select tool)'],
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
  ['L', 'Logistics (belt flow) overlay'],
  ['O', 'Machine status overlay'],
  ['P', 'Production statistics'],
  ['N', 'Notification centre'],
  ['Home', 'Return camera to HQ'],
  ['F3', 'Performance overlay'],
  ['H or ?', 'This help'],
  ['Esc', 'Cancel / close'],
];

export function HelpOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-head">
          <div className="title">Controls & Shortcuts</div>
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
            <li>The inspector explains exactly why any machine is idle, starved, blocked or out of fuel.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
