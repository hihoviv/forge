import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { analyse } from '../engine/analyse';
import { planCsv } from '../model/csv';
import { EXAMPLES } from '../model/examples';
import { isForgeSave, planFromForgeSave } from '../model/fromForge';
import { newId, parsePlan, type Plan } from '../model/plan';
import { packPlan, unpackPlan } from '../model/share';
import { deleteBroken, deletePlan, loadAll, savePlan } from '../store/plans';
import { CompareView } from './CompareView';
import { useConfirm, useName } from './fields';
import { whole } from './format';
import { Demo } from './Demo';
import { LineView, limitName } from './LineView';
import { MaterialsView } from './MaterialsView';
import { NewPlan } from './NewPlan';
import { SimulateView } from './SimulateView';
import { usePlan } from './usePlan';

const TABS = [['line', 'Line'], ['materials', 'Materials'], ['simulate', 'Simulate'], ['compare', 'Compare']] as const;
type Tab = (typeof TABS)[number][0];
interface Route { id: string | null; tab: Tab }

function readRoute(): Route {
  const [, id, tab] = location.hash.split('/');
  return { id: id || null, tab: TABS.find(([t]) => t === tab)?.[0] ?? 'line' };
}
const go = (id: string | null, tab: Tab = 'line') => { location.hash = id ? `/${id}/${tab}` : ''; };

function download(name: string, type: string, text: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'plan';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function readFile(x: unknown): { plan: Plan; notes: string[] } {
  if (isForgeSave(x)) return planFromForgeSave(x);
  const { plan, repairs } = parsePlan(x);
  return { plan, notes: repairs };
}

function ThemeButton() {
  const [dark, setDark] = useState(() => (document.documentElement.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark');
  return (
    <button type="button" className="link" onClick={() => {
      const t = dark ? 'light' : 'dark';
      document.documentElement.dataset.theme = t;
      try { localStorage.setItem('forge.theme', t); } catch { /* the choice just will not be remembered */ }
      setDark(!dark);
    }}>{dark ? 'Light mode' : 'Dark mode'}</button>
  );
}

function PlanPage({ id, tab, onOpen, onNote }: { id: string; tab: Tab; onOpen: (p: Plan, notes?: string[]) => void; onNote: (text: string) => void }) {
  const { plan, edit, undo, redo, canUndo, canRedo, saveFailed, flush } = usePlan(id);
  // a new line opens on its only step, ready to fill in
  const [selected, setSelected] = useState<string | null>(() => (plan?.steps.length === 1 ? plan.steps[0].id : null));
  const analysis = useMemo(() => (plan ? analyse(plan) : null), [plan]);
  const name = useName(plan?.name ?? '', (v) => plan && edit({ ...plan, name: v }, 'name'));

  useEffect(() => { if (plan) document.title = `${plan.name} — FORGE`; }, [plan?.name]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range';
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
      } else if (e.key === 'Escape' && !typing) setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  if (!plan || !analysis) return <><header className="top"><a className="mark" href="#/">FORGE</a></header><main className="page home"><h1>This plan is not in this browser.</h1><p className="lede">It may have been deleted, or made on another computer.</p><div className="actions"><a className="btn" href="#/">Back to your plans</a></div></main></>;
  const copy = () => { flush(); onOpen({ ...plan, id: newId(), name: `${plan.name} copy`.slice(0, 80), updatedAt: Date.now() }); };
  const share = async () => {
    const link = `${location.origin}${location.pathname}#/share/${await packPlan(plan)}`;
    try {
      await navigator.clipboard.writeText(link);
      onNote('Link copied. Anyone who has it can open their own copy of this plan, prices included.');
    } catch { onNote(`This browser did not allow copying. Here is the link: ${link}`); }
  };
  return (
    <>
      <header className="top">
        <a className="mark" href="#/" aria-label="FORGE, all plans">FORGE</a>
        <input className="title" aria-label="Plan name" {...name} />
        <nav aria-label="Plan">{TABS.map(([t, label]) => <a key={t} href={`#/${id}/${t}`} aria-current={t === tab ? 'page' : undefined}>{label}</a>)}</nav>
        <div className="tools">
          <button type="button" className="link" disabled={!canUndo} onClick={undo}>Undo</button>
          <button type="button" className="link" disabled={!canRedo} onClick={redo}>Redo</button>
          <details className="menu" onClick={(e) => { if ((e.target as HTMLElement).tagName === 'BUTTON') e.currentTarget.open = false; }} onKeyDown={(e) => { if (e.key === 'Escape') { e.currentTarget.open = false; e.currentTarget.querySelector('summary')?.focus(); } }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
            <summary>More</summary>
            <div>
              <button type="button" onClick={copy}>Copy this plan</button>
              <button type="button" onClick={() => void share()}>Copy a link to share</button>
              <button type="button" onClick={() => download(`${plan.name}.forge-line.json`, 'application/json', JSON.stringify(plan, null, 2))}>Save as a file</button>
              <button type="button" onClick={() => download(`${plan.name}.csv`, 'text/csv', planCsv(plan, analysis))} disabled={analysis.blocked}>Export to a spreadsheet</button>
              <button type="button" onClick={() => window.print()}>Print</button>
              <ThemeButton />
            </div>
          </details>
        </div>
      </header>
      {saveFailed && <p className="banner err" role="alert">Changes are not being saved: this browser’s storage is full or switched off. Use More, then Save as a file.</p>}
      {plan.example && <p className="banner">This is an example with made-up numbers. Change anything; it is your own copy.</p>}
      {!plan.example && plan.steps.length === 1 && tab === 'line' && <p className="banner">A new line starts with one step and placeholder numbers. Put in your own, then use “Make it” or “Add a step after this” to build the rest.</p>}
      <main>
        {tab === 'line' && <LineView plan={plan} analysis={analysis} edit={edit} selected={selected} onSelect={setSelected} />}
        {tab === 'materials' && <MaterialsView plan={plan} edit={edit} />}
        {tab === 'simulate' && <SimulateView plan={plan} edit={edit} />}
        {tab === 'compare' && <CompareView plan={plan} onCopy={copy} />}
      </main>
    </>
  );
}

function Home({ onOpen, onError }: { onOpen: (p: Plan, notes?: string[]) => void; onError: (text: string) => void }) {
  const [lib, setLib] = useState(loadAll);
  const file = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();
  useEffect(() => {
    document.title = 'FORGE — production line planner';
    const refresh = () => setLib(loadAll());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  const open = async (f: File) => {
    let x: unknown;
    try { x = JSON.parse(await f.text()); } catch { return onError(`${f.name} is not a FORGE file.`); }
    try {
      const { plan, notes } = readFile(x);
      onOpen({ ...plan, id: newId(), updatedAt: Date.now() }, notes);
    } catch (e) { onError((e as Error).message); }
  };
  return (
    <>
      <header className="top"><span className="mark">FORGE</span><div className="tools"><ThemeButton /></div></header>
      <main className="page home">
        <h1>Find the step that holds your line back.</h1>
        <p className="lede">For bakeries, workshops and studios. Type your steps, and FORGE finds the limit, plays out a working day, and tests each fix before you pay for it.</p>
        <div className="actions">
          <a className="btn primary" href="#/new">Plan a new line</a>
          <button type="button" className="btn" onClick={() => file.current?.click()}>Open a file</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void open(f); }} />
        </div>

        {lib.plans.length > 0 && (
          <section>
            <h2>Your plans</h2>
            <ul className="plans">
              {lib.plans.map((p) => {
                const a = analyse(p);
                return (
                  <li key={p.id}>
                    <a href={`#/${p.id}/line`}><strong>{p.name}</strong><span>{a.blocked ? 'Needs fixing' : a.maxPerDay >= p.target.perDay - 1e-6 ? `Covers its target of ${whole(p.target.perDay)} a day` : `Makes ${whole(a.maxPerDay)} of ${whole(p.target.perDay)} a day, held back by ${limitName(p, a)?.toLowerCase()}`}</span></a>
                    <button type="button" className="link" aria-label={`Delete ${p.name}`} onClick={() => confirm.open({ title: `Delete “${p.name}”?`, body: 'It is only stored in this browser, so this cannot be undone.', action: 'Delete plan', run: () => { deletePlan(p.id); setLib(loadAll()); } })}>Delete</button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {lib.broken.map((b) => (
          <p key={b.key} className="banner err">One saved plan could not be read. <button type="button" className="link" onClick={() => download('unreadable-plan.txt', 'text/plain', b.raw)}>Download what is left</button> <button type="button" className="link" onClick={() => confirm.open({ title: 'Remove the unreadable plan?', body: 'Download it first if you might want to recover it.', action: 'Remove it', run: () => { deleteBroken(b.key); setLib(loadAll()); } })}>Remove it</button></p>
        ))}

        <Demo onOpen={onOpen} />

        <section>
          <h2>Start from an example</h2>
          <ul className="plans">
            {EXAMPLES.map((e) => { const p = e.make(); return <li key={e.id}><button type="button" onClick={() => onOpen(p)}><strong>{p.name}</strong><span>{e.blurb}</span></button></li>; })}
          </ul>
        </section>
        <p className="quiet foot">Plans stay in this browser and are never uploaded. They only leave it if you share a link or a file. FORGE began as a factory game, and <a href="game.html">the game is still here</a>. Export a factory from it and open the file above to see its bottleneck.</p>
      </main>
      {confirm.dialog}
    </>
  );
}

/** A fault in one screen must not leave a blank page. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="page home"><h1>Something went wrong on this page.</h1><p className="lede">Your plan is saved in this browser. Reload to carry on.</p><div className="actions"><button type="button" className="btn primary" onClick={() => location.reload()}>Reload</button><a className="btn" href="#/" onClick={() => this.setState({ failed: false })}>Back to your plans</a></div></main>;
  }
}

export const App = () => <Guard><Pages /></Guard>;

function Pages() {
  const [route, setRoute] = useState(readRoute);
  const [notice, setNotice] = useState<{ text: string[]; err: boolean; on: string | null } | null>(null); // `on`: the page it belongs to
  useEffect(() => {
    const onHash = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const onOpen = (p: Plan, notes: string[] = []) => {
    try { savePlan(p); } catch { return setNotice({ text: ['The plan could not be stored: this browser’s storage is full or switched off.'], err: true, on: route.id }); }
    setNotice(notes.length ? { text: notes, err: false, on: p.id } : null);
    go(p.id);
  };
  const packed = location.hash.startsWith('#/share/') ? location.hash.slice(8) : null;
  useEffect(() => {
    if (packed === null) return;
    let live = true;
    // replace the link in the history, so going back does not add another copy
    const leave = (id: string | null) => { history.replaceState(null, '', id ? `#/${id}/line` : '#/'); setRoute(readRoute()); };
    unpackPlan(packed).then(({ plan, repairs }) => {
      if (!live) return;
      const p = { ...plan, id: newId(), updatedAt: Date.now() };
      savePlan(p);
      setNotice({ text: ['This is your own copy of a shared plan. Changes you make are not sent back.', ...repairs], err: false, on: p.id });
      leave(p.id);
    }).catch((e: Error) => {
      if (!live) return;
      setNotice({ text: [e.name === 'QuotaExceededError' ? 'The shared plan could not be stored: this browser’s storage is full.' : e.message], err: true, on: null });
      leave(null);
    });
    return () => { live = false; };
  }, [packed]);
  if (packed !== null) return <main className="page"><p className="lede" role="status">Opening the shared plan…</p></main>;
  return (
    <>
      {notice?.on === route.id && <div className={`banner notice${notice.err ? ' err' : ''}`} role={notice.err ? 'alert' : 'status'}><ul>{notice.text.map((t, i) => <li key={i}>{t}</li>)}</ul><button type="button" className="link" onClick={() => setNotice(null)}>Dismiss</button></div>}
      {route.id === 'new' ? <NewPlan onOpen={onOpen} /> : route.id ? <PlanPage key={route.id} id={route.id} tab={route.tab} onOpen={onOpen} onNote={(t) => setNotice({ text: [t], err: false, on: route.id })} /> : <Home onOpen={onOpen} onError={(t) => setNotice({ text: [t], err: true, on: null })} />}
    </>
  );
}
