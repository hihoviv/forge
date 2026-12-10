import type { Game } from '../../game/game';
import { ITEM } from '../../data/items';
import { acceptContract, MAX_ACTIVE, type Contract } from '../../sim/contracts';
import { TICK_RATE } from '../../sim/constants';
import { itemIconUrl } from '../icons';
import { fmtCredits, fmtTime } from '../format';

function Row({ game, c, offer }: { game: Game; c: Contract; offer: boolean }) {
  const w = game.world;
  const it = ITEM[c.item];
  const market = c.amount * w.itemPrice(c.item);
  const left = offer ? c.duration : c.duration - (w.tick - c.acceptedAt) / TICK_RATE;
  const block = offer ? (w.contracts.active.length >= MAX_ACTIVE ? `Max ${MAX_ACTIVE} active` : w.contracts.active.some((a) => a.item === c.item) ? 'Already contracted' : '') : '';
  return (
    <div className={'contract ' + (offer ? 'offer' : 'active')}>
      <img src={itemIconUrl(c.item)} alt="" />
      <div className="c-main">
        <div className="row between">
          <b>
            {c.amount}× {it.name}
          </b>
          <span className="mono accent">{fmtCredits(c.reward)}</span>
        </div>
        <div className="small muted">
          {offer ? `${fmtTime(c.duration)} to deliver once accepted` : `${fmtTime(Math.max(0, left))} left`} · market value now {fmtCredits(market)} (
          <span className="pos">+{Math.round((c.reward / Math.max(1, market) - 1) * 100)}%</span>)
        </div>
        {!offer && (
          <div className="bar thin" style={{ marginTop: '0.3rem' }}>
            <div style={{ width: `${(c.delivered / c.amount) * 100}%` }} />
          </div>
        )}
        {!offer && <div className="small mono">{c.delivered} / {c.amount} delivered</div>}
      </div>
      {offer && (
        <button className="btn primary" disabled={!!block} title={block || 'Accept: deliveries of this item to any Freight Terminal count toward the contract'} onClick={() => { acceptContract(w, c.id); game.bump(); }}>
          {block || 'Accept'}
        </button>
      )}
    </div>
  );
}

export function ContractsPanel({ game, onClose }: { game: Game; onClose: () => void }) {
  const w = game.world;
  const cs = w.contracts;
  return (
    <div className="contracts panel">
      <div className="panel-head">
        <div>
          <div className="title">Contracts</div>
          <div className="small muted">
            {cs.completed} fulfilled · {cs.failed} expired
          </div>
        </div>
        <button className="x" onClick={onClose} title="Close (C / Esc)">✕</button>
      </div>
      {w.mode !== 'career' ? (
        <div className="pad muted small">Contracts are a career-mode feature.</div>
      ) : (
        <div className="pad">
          <div className="label">Active ({cs.active.length}/{MAX_ACTIVE})</div>
          {cs.active.map((c) => <Row key={c.id} game={game} c={c} offer={false} />)}
          {!cs.active.length && <div className="muted small">None. Accepted contracts take matching items from every Freight Terminal before they reach the market.</div>}
          <div className="label">Offers</div>
          {cs.offers.map((c) => <Row key={c.id} game={game} c={c} offer />)}
          <div className="muted small" style={{ marginTop: '0.4rem' }}>
            Offers rotate every few minutes. An expired contract pays delivered units at 50% of base price.
          </div>
        </div>
      )}
    </div>
  );
}
