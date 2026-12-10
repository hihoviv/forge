import { useEffect, useState } from 'react';
import { deleteSave, listSaves, type SaveMeta } from '../../persistence/saves';
import type { GameMode } from '../../sim/world';
import { buildingIconUrl } from '../icons';
import { fmtCredits, fmtTime } from '../format';
import { SCENARIOS } from '../../data/scenarios';

export function Menu({ onStart, onLoad }: { onStart: (seed: number, mode: GameMode, scenario?: string) => void; onLoad: (name: string) => void }) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 999999));
  const [mode, setMode] = useState<GameMode>('career');
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);

  const refresh = () => listSaves().then(setSaves).catch(() => setSaves([]));
  useEffect(() => {
    refresh();
  }, []);

  return (
    <div className="menu">
      <div className="menu-art">
        {['drill', 'furnace', 'press', 'storage', 'terminal'].map((k, i) => (
          <img key={k} src={buildingIconUrl(k)} style={{ animationDelay: `${i * 0.12}s` }} alt="" />
        ))}
      </div>
      <div className="menu-card">
        <div className="logo big">FORGE</div>
        <div className="tagline">Industrial automation</div>
        <div className="menu-section">
          <div className="label">Mode</div>
          <div className="seg">
            <button className={mode === 'career' ? 'on' : ''} onClick={() => setMode('career')}>
              Career
              <small>Start with ¢15,000. Earn by shipping goods.</small>
            </button>
            <button className={mode === 'sandbox' ? 'on' : ''} onClick={() => setMode('sandbox')}>
              Sandbox
              <small>Unlimited credits. Build freely.</small>
            </button>
          </div>
        </div>
        <div className="menu-section">
          <div className="label">World seed</div>
          <div className="row">
            <input className="input mono" value={seed} onChange={(e) => setSeed(Number(e.target.value.replace(/\D/g, '')) || 0)} />
            <button className="btn ghost" onClick={() => setSeed(Math.floor(Math.random() * 999999))} title="Random seed">⟳</button>
          </div>
        </div>
        <button className="btn primary wide" onClick={() => onStart(seed, mode)}>
          New {mode === 'career' ? 'Career' : 'Sandbox'} ▸
        </button>
        <div className="menu-section">
          <div className="label">Challenge scenarios</div>
          <div className="scenario-list">
            {SCENARIOS.map((sc) => (
              <button key={sc.id} className="scenario" onClick={() => onStart(sc.seed, 'career', sc.id)} title={sc.description}>
                <span className="row between">
                  <b>{sc.name}</b>
                  <span className="diff">{'◆'.repeat(sc.difficulty)}{'◇'.repeat(3 - sc.difficulty)}</span>
                </span>
                <span className="muted small">{sc.description}</span>
                <span className="mono small accent">
                  {fmtCredits(sc.credits)} start · {Math.round(sc.timeLimit / 60)} min
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="menu-section">
          <div className="label">Saved factories</div>
          {saves === null && <div className="muted">Reading saves…</div>}
          {saves?.length === 0 && <div className="muted">No saves yet. Press Ctrl/⌘+S in game.</div>}
          <div className="save-list">
            {saves?.map((s) => (
              <div key={s.name} className="save-row">
                <button className="save-main" onClick={() => onLoad(s.name)}>
                  <b>{s.name}</b>
                  <span className="muted">
                    {s.mode} · {s.buildings} buildings · {fmtTime(s.tick / 60)} played{s.credits !== null ? ` · ${fmtCredits(s.credits)}` : ''}
                  </span>
                  <span className="muted small">{new Date(s.savedAt).toLocaleString()}</span>
                </button>
                <button
                  className="btn ghost danger"
                  title="Delete save"
                  onClick={async () => {
                    if (confirm(`Delete save “${s.name}”? This cannot be undone.`)) {
                      await deleteSave(s.name);
                      refresh();
                    }
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
