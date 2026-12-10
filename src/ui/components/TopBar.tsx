import { ITEM } from '../../data/items';
import { SavePanel } from './SavePanel';
import { useState } from 'react';
import type { Game } from '../../game/game';
import { SPEEDS, DAY_TICKS } from '../../sim/constants';
import { fmtCredits } from '../format';
import { getUiScale, setUiScale, UI_SCALES } from '../settings';
import type { Panel } from './GameView';
import { RESEARCH_BY_ID } from '../../data/research';

function researchLabel(game: Game): string {
  const w = game.world;
  const id = w.research.active;
  if (!id) return 'Research';
  const r = RESEARCH_BY_ID[id];
  const total = Object.values(r.samples).reduce((a, b) => a + b, 0);
  const got = Object.entries(r.samples).reduce((a, [k, n]) => a + Math.min(n, w.research.delivered[k] ?? 0), 0);
  return `${r.name} ${Math.floor((got / total) * 100)}%`;
}

export function TopBar({ game, panel, toggle, onExit }: { game: Game; panel: Panel; toggle: (p: Exclude<Panel, null>) => void; onExit: () => void }) {
  const w = game.world;
  const st = w.stats;
  const rev = st.revenuePerMin();
  // operating profit: one-off construction spending would make a healthy factory look like it is losing money
  const net = rev - st.upkeepPerMin();
  const tod = w.timeOfDay;
  const day = Math.floor(w.tick / DAY_TICKS) + 1;
  const hours = Math.floor(tod * 24), mins = Math.floor((tod * 24 * 60) % 60);
  const isNight = tod < 0.22 || tod > 0.78;
  const unread = game.notes.filter((n) => !n.read).length;
  const [scale, setScale] = useState(getUiScale());
  const overlay = game.renderer.overlayMode;
  return (
    <div className="topbar">
      <div className="brand">
        <span className="logo">FORGE</span>
        <span className="mode-chip">{w.mode}</span>
      </div>
      <div className="stat-block" title={w.credits < 0 ? 'In debt: running costs exceed income. Construction is blocked until the balance is positive. Sell goods, or demolish idle machines for a full refund.' : 'Available credits'}>
        <span className="k">{w.credits < 0 ? 'In debt' : 'Credits'}</span>
        <span className={'v mono ' + (w.credits < 0 ? 'neg' : 'accent')}>{fmtCredits(w.credits)}</span>
      </div>
      <div className="stat-block" title="Operating profit: shipment revenue minus machine running costs over the last minute. Construction spending is shown in Stats → Finance.">
        <span className="k">Profit / min</span>
        <span className={'v mono ' + (net >= 0 ? 'pos' : 'neg')}>{net >= 0 ? '+' : ''}{fmtCredits(net)}</span>
      </div>
      <div className="stat-block opt" title="Shipment revenue over the last minute">
        <span className="k">Revenue / min</span>
        <span className="v mono">{fmtCredits(rev)}</span>
      </div>
      <div className="spacer" />
      <div className="clock" title={`Day ${day}`}>
        <span className={'sun ' + (isNight ? 'moon' : '')} />
        <span className="mono">Day {day} · {String(hours).padStart(2, '0')}:{String(mins).padStart(2, '0')}</span>
      </div>
      {w.events.active && <EventChip game={game} />}
      <div className="speed">
        {SPEEDS.map((s) => (
          <button key={s} className={game.sim.speed === s ? 'on' : ''} onClick={() => game.setSpeed(s)} title={s === 0 ? 'Pause (Space)' : `${s}× speed (, and . to step)`}>
            {s === 0 ? '❚❚' : `${s}×`}
          </button>
        ))}
        {game.sim.lagging && <span className="lag" title="The simulation cannot keep up with this speed; it is running slower than requested">LAG</span>}
      </div>
      <div className="spacer" />
      <div className="tool-group">
        <button className={overlay === 'logistics' ? 'on' : ''} onClick={() => game.setOverlay('logistics')} title="Logistics overlay (L): belt flow & congestion">⇄<span className="lbl"> Flow</span></button>
        <button className={overlay === 'status' ? 'on' : ''} onClick={() => game.setOverlay('status')} title="Machine status overlay (O)">◉<span className="lbl"> Status</span></button>
        <button className={overlay === 'power' ? 'on' : ''} onClick={() => game.setOverlay('power')} title="Power grid overlay (G): pole coverage & connections">⚡<span className="lbl"> Power</span></button>
        <button className={overlay === 'heat' ? 'on' : ''} onClick={() => game.setOverlay('heat')} title="Utilisation heatmap: machines and belts coloured by how busy they were over the last minute (blue idle → red saturated)">▦<span className="lbl"> Heat</span></button>
        <button data-panel="stats" className={panel === 'stats' ? 'on' : ''} onClick={() => toggle('stats')} title="Production statistics (P)">▤<span className="lbl"> Stats</span></button>
        {game.world.mode === 'career' && (
          <button className={panel === 'contracts' ? 'on' : ''} onClick={() => toggle('contracts')} title="Contracts (C)">
            ✎<span className="lbl"> Contracts</span>{game.world.contracts.active.length ? ` ${game.world.contracts.active.length}` : ''}
          </button>
        )}
        <button data-panel="research" className={panel === 'research' ? 'on' : ''} onClick={() => toggle('research')} title="Research (T)">
          ⚗ {researchLabel(game)}
        </button>
      </div>
      <div className="tool-group">
        <button className={panel === 'notes' ? 'on' : ''} onClick={() => toggle('notes')} title="Notification centre (N)">
          🔔{unread > 0 && <span className="badge">{unread}</span>}
        </button>
        <div className="popover-host">
          <button className={panel === 'save' ? 'on' : ''} onClick={() => toggle('save')} title="Save, save as, export (Ctrl/⌘+S saves quickly)">
            💾{game.unsaved && <span className="dot-unsaved" />}
          </button>
          {panel === 'save' && <SavePanel game={game} onClose={() => toggle('save')} />}
        </div>
        <button className={panel === 'help' ? 'on' : ''} onClick={() => toggle('help')} title="Keyboard shortcuts (H)">?</button>
        <div className="popover-host">
          <button className={panel === 'settings' ? 'on' : ''} onClick={() => toggle('settings')} title="Settings">⚙</button>
          {panel === 'settings' && (
            <div className="popover">
              <div className="label">Interface scale</div>
              <div className="seg small">
                {UI_SCALES.map((s) => (
                  <button
                    key={s}
                    className={scale === s ? 'on' : ''}
                    onClick={() => {
                      setUiScale(s);
                      setScale(s);
                    }}
                  >
                    {Math.round(s * 100)}%
                  </button>
                ))}
              </div>
              <div className="label">
                Sound volume <span className="mono">{Math.round(game.audio.volume * 100)}%</span>
              </div>
              <input
                type="range"
                className="range"
                min={0}
                max={100}
                value={Math.round(game.audio.volume * 100)}
                onChange={(e) => {
                  game.audio.unlock();
                  game.audio.setVolume(Number(e.target.value) / 100);
                  game.audio.play('click');
                  game.bump();
                }}
              />
              <div className="label">Performance overlay</div>
              <button className="btn wide" onClick={() => { game.showPerf = !game.showPerf; game.bump(); }}>{game.showPerf ? 'Hide' : 'Show'} (F3)</button>
              <div className="label">Session</div>
              <button
                className="btn wide"
                onClick={async () => {
                  await game.save();
                  onExit();
                }}
              >
                Save &amp; exit to title
              </button>
              <button
                className="btn wide danger"
                onClick={() => {
                  if (!game.unsaved || confirm('Exit without saving? Changes since your last save will be lost.')) onExit();
                }}
              >
                Exit without saving
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** active market event with countdown */
function EventChip({ game }: { game: Game }) {
  const ev = game.world.events.active!;
  const left = Math.max(0, Math.ceil((ev.end - game.world.tick) / 60));
  const pct = Math.round(Math.abs(ev.mult - 1) * 100);
  return (
    <div className={'event-chip ' + ev.kind} title={ev.kind === 'boom' ? 'Market boom: this item sells for more until the timer runs out' : 'Market glut: this item sells for less until the timer runs out. Storage Silos can hold stock meanwhile.'}>
      <span>{ev.kind === 'boom' ? '▲' : '▼'}</span>
      <span>{ITEM[ev.item].name}</span>
      <b className="mono">{ev.kind === 'boom' ? '+' : '−'}{pct}%</b>
      <span className="mono muted">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
    </div>
  );
}
