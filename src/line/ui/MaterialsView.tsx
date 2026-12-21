import { addMaterial, patchMaterial } from '../model/edit';
import { LIMITS, maker, removeMaterial, type Material, type Plan } from '../model/plan';
import { NumBox, useName } from './fields';
import type { Edit } from './usePlan';

function Row({ plan, m, edit }: { plan: Plan; m: Material; edit: Edit }) {
  const made = maker(plan, m.id);
  const product = plan.target.material === m.id;
  const users = plan.steps.filter((s) => s.inputs.some((i) => i.material === m.id));
  const set = (k: keyof Material) => (v: string | number) => edit(patchMaterial(plan, m.id, { [k]: v }), `${m.id}.${k}`);
  const name = useName(m.name, set('name')), unit = useName(m.unit, set('unit'));
  return (
    <tr>
      <td><input aria-label={`Name of ${m.name}`} {...name} /></td>
      <td><input className="unit" aria-label={`Unit for ${m.name}`} {...unit} /></td>
      <td>{made ? <span className="quiet">Made by {made.name}</span> : <span className="affix"><span aria-hidden="true">{plan.currency}</span><NumBox label={`Cost of ${m.name}`} value={m.cost} limits={LIMITS.money} onChange={set('cost')} /></span>}</td>
      <td>{product ? <span className="affix"><span aria-hidden="true">{plan.currency}</span><NumBox label={`Selling price of ${m.name}`} value={m.price} limits={LIMITS.money} onChange={set('price')} /></span> : <span className="quiet">Not sold</span>}</td>
      <td className="quiet">{users.map((s) => s.name).join(', ') || (product ? 'Finished product' : 'Nothing')}</td>
      <td>{!made && !product && <button type="button" className="link" aria-label={`Delete ${m.name}`} onClick={() => edit(removeMaterial(plan, m.id))}>Delete</button>}</td>
    </tr>
  );
}

export function MaterialsView({ plan, edit }: { plan: Plan; edit: Edit }) {
  return (
    <div className="page">
      <h1>Materials and prices</h1>
      <p className="lede">Everything the line buys, makes on the way, and sells.</p>
      <div className="scroll">
        <table className="grid">
          <thead><tr><th scope="col">Name</th><th scope="col">Counted in</th><th scope="col">Costs, each</th><th scope="col">Sells for, each</th><th scope="col">Used by</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
          <tbody>{plan.materials.map((m) => <Row key={m.id} plan={plan} m={m} edit={edit} />)}</tbody>
        </table>
      </div>
      <div className="actions">
        <button type="button" className="btn" onClick={() => edit(addMaterial(plan, 'New material').plan)}>Add a material</button>
        <label className="inline">Currency sign <input className="unit" maxLength={4} value={plan.currency} onChange={(e) => edit({ ...plan, currency: e.target.value }, 'currency')} /></label>
      </div>
    </div>
  );
}
