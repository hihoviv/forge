import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { Plan } from '../model/plan';
import { loadPlan, savePlan } from '../store/plans';

interface State { past: Plan[]; plan: Plan | null; future: Plan[]; key: string | null; at: number }
type Action = { type: 'edit'; plan: Plan; key: string | null; at: number } | { type: 'undo' } | { type: 'redo' };

const HISTORY = 100;

export function reduce(s: State, a: Action): State {
  if (!s.plan) return s;
  switch (a.type) {
    case 'edit': {
      if (a.plan === s.plan) return s;
      // typing in one field is one undo step
      const merge = a.key !== null && a.key === s.key && a.at - s.at < 1500;
      return { past: merge ? s.past : [...s.past, s.plan].slice(-HISTORY), plan: a.plan, future: [], key: a.key, at: a.at };
    }
    case 'undo':
      return s.past.length ? { past: s.past.slice(0, -1), plan: s.past.at(-1)!, future: [s.plan, ...s.future], key: null, at: 0 } : s;
    case 'redo':
      return s.future.length ? { past: [...s.past, s.plan], plan: s.future[0], future: s.future.slice(1), key: null, at: 0 } : s;
  }
}

/** One open plan with undo, saved to the browser shortly after every change. */
export function usePlan(id: string) {
  const [s, dispatch] = useReducer(reduce, id, (i): State => ({ past: [], plan: loadPlan(i), future: [], key: null, at: 0 }));
  const [saveFailed, setSaveFailed] = useState(false);
  const saved = useRef(s.plan);
  const latest = useRef(s.plan);
  latest.current = s.plan;

  const flush = useCallback(() => {
    const p = latest.current;
    if (!p || p === saved.current) return;
    try {
      savePlan({ ...p, updatedAt: Date.now() });
      saved.current = p;
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(flush, 300);
    return () => clearTimeout(t);
  }, [s.plan, flush]);
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  return {
    plan: s.plan,
    edit: useCallback((plan: Plan, key: string | null = null) => dispatch({ type: 'edit', plan, key, at: Date.now() }), []),
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    canUndo: s.past.length > 0,
    canRedo: s.future.length > 0,
    saveFailed,
    flush,
  };
}
export type Edit = ReturnType<typeof usePlan>['edit'];
