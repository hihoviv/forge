import { loadRecords } from '../../game/records';
import { useEffect, useState } from 'react';
import { deleteSave, exportSave, importSave, listSaves, readSave, validateSave, type SaveMeta } from '../../persistence/saves';
import { SAVE_VERSION } from '../../sim/serialize';
import { TUTORIAL_DONE_KEY } from '../../game/tutorial';
import type { GameMode } from '../../sim/world';
import { buildingIconUrl } from '../icons';
import { fmtCredits, fmtTime } from '../format';
import { SCENARIOS } from '../../data/scenarios';

export function Menu({ onStart, onLoad }: { onStart: (seed: number, mode: GameMode, scenario?: string, tutorial?: boolean) => void; onLoad: (name: string) => void }) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 999999));
  const [mode, setMode] = useState<GameMode>('career');
  const [records] = useState(() => loadRecords());
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);

  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const refresh = () => listSaves().then(setSaves).catch(() => setSaves([]));
  const onImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const err = validateSave(data, SAVE_VERSION);
      if (err) {
        setImportMsg({ ok: false, text: err });
        return;
      }
      const name = await importSave(data);
      setImportMsg({ ok: true, text: `Imported “${name}”` });
      refresh();
    } catch {
      setImportMsg({ ok: false, text: 'That file could not be read as a FORGE save' });
    }
  };
  const latest = saves?.[0];
  const tutorialDone = localStorage.getItem(TUTORIAL_DONE_KEY) === '1';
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
        {latest && (
          <button className="btn primary wide continue" onClick={() => onLoad(latest.name)}>
            Continue ▸ <span className="muted small">{latest.name} · {new Date(latest.savedAt).toLocaleString()}</span>
          </button>
        )}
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
        <button className={'btn wide tut-start ' + (tutorialDone ? 'ghost' : 'primary')} onClick={() => onStart(seed, 'career', undefined, true)}>
          {tutorialDone ? 'Replay the tutorial' : 'New to FORGE? Play the tutorial ▸'}
        </button>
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
                <span className="row between">
                  <span className="mono small accent">
                    {fmtCredits(sc.credits)} start · {Math.round(sc.timeLimit / 60)} min
                  </span>
                  {records[sc.id] !== undefined && (
                    <span className="mono small pos" title="Your fastest win">
                      ✓ best {Math.floor(records[sc.id] / 60)}:{String(records[sc.id] % 60).padStart(2, '0')}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="menu-section">
          <div className="row between">
            <div className="label">Saved factories</div>
            <label className="btn ghost small" title="Load a .forge.json file exported from FORGE">
              ⇧ Import file
              <input type="file" accept=".json,application/json" hidden onChange={(e) => { void onImport(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
          {importMsg && <div className={importMsg.ok ? 'pos small' : 'neg small'}>{importMsg.text}</div>}
          {saves === null && <div className="muted">Reading saves…</div>}
          {saves?.length === 0 && <div className="muted">No saves yet. Press Ctrl/⌘+S in game, or import a file.</div>}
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
                  className="btn ghost"
                  title="Export as a file"
                  onClick={async () => {
                    const f = await readSave(s.name);
                    if (f) exportSave(f);
                  }}
                >
                  ⇩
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
