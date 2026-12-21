import { analyse } from '../engine/analyse';
import { addMaterial, insertAfter, makeInHouse, patchStep, removeStep } from '../model/edit';
import { hands, LIMITS, maker, material, materialName, type Plan, type Step } from '../model/plan';
import { DurationField, Field, NumBox, NumField, Stepper, TextField } from './fields';
import type { Edit } from './usePlan';

export function StepEditor({ plan, step: s, edit, onSelect }: { plan: Plan; step: Step; edit: Edit; onSelect: (id: string | null) => void }) {
  const set = <K extends keyof Step>(k: K) => (v: Step[K]) => edit(patchStep(plan, s.id, { [k]: v }), `${s.id}.${k}`);
  const unit = material(plan, s.output.material)?.unit ?? '';
  const free = plan.materials.filter((m) => m.id !== s.output.material && !s.inputs.some((i) => i.material === m.id));
  const outputs = plan.materials.filter((m) => m.id === s.output.material || (!maker(plan, m.id) && !s.inputs.some((i) => i.material === m.id)));
  const follow = (r: { plan: Plan; step: string }) => { edit(r.plan); onSelect(r.step); };

  const pickInput = (v: string) => {
    if (!v) return;
    const r = v === 'new' ? addMaterial(plan, 'New material') : { plan, id: v };
    const next = patchStep(r.plan, s.id, { inputs: [...s.inputs, { material: r.id, qty: 1 }] });
    edit(next);
  };
  const pickOutput = (v: string) => {
    const r = v === 'new' ? addMaterial(plan, `${s.name} output`) : { plan, id: v };
    edit(patchStep(r.plan, s.id, { output: { ...s.output, material: r.id } }));
  };
  const loops = (m: string) => analyse(patchStep(plan, s.id, { inputs: [...s.inputs, { material: m, qty: 1 }] })).problems[0]?.text.includes('loop');

  return (
    <section className="panel" aria-label={`Edit ${s.name}`}>
      <header>
        <h2>{s.name}</h2>
        <button type="button" className="link" onClick={() => onSelect(null)}>Done</button>
      </header>

      <TextField label="Step name" value={s.name} onChange={set('name')} />
      <TextField label="Machine or workstation" value={s.machine} onChange={set('machine')} />
      <div className="pair">
        <Field label="How many">{(a) => <span id={a.id}><Stepper label={`${s.machine} count`} value={s.machines} onChange={set('machines')} /></span>}</Field>
        <DurationField key={s.id} label="Time per batch" value={s.cycleSec} onChange={set('cycleSec')} />
      </div>

      <fieldset>
        <legend>One batch uses</legend>
        {s.inputs.map((i) => (
          <div className="row" key={i.material}>
            <NumBox label={`Quantity of ${materialName(plan, i.material)}`} value={i.qty} limits={LIMITS.qty} onChange={(qty) => edit(patchStep(plan, s.id, { inputs: s.inputs.map((o) => (o === i ? { ...o, qty } : o)) }), `${s.id}.${i.material}`)} />
            <span className="grow">{material(plan, i.material)?.unit} {materialName(plan, i.material)}</span>
            {!maker(plan, i.material) && <button type="button" className="link" onClick={() => follow(makeInHouse(plan, i.material))}>Make it</button>}
            <button type="button" className="link" aria-label={`Remove ${materialName(plan, i.material)}`} onClick={() => edit(patchStep(plan, s.id, { inputs: s.inputs.filter((o) => o !== i) }))}>Remove</button>
          </div>
        ))}
        <select aria-label="Add an input" value="" onChange={(e) => pickInput(e.target.value)}>
          <option value="">Add an input…</option>
          {free.filter((m) => !loops(m.id)).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          <option value="new">New material</option>
        </select>
      </fieldset>

      <fieldset>
        <legend>One batch makes</legend>
        <div className="row">
          <NumBox label="Quantity made" value={s.output.qty} limits={LIMITS.qty} onChange={(qty) => edit(patchStep(plan, s.id, { output: { ...s.output, qty } }), `${s.id}.out`)} />
          <span>{unit}</span>
          <select className="grow" aria-label="Material made" value={s.output.material} onChange={(e) => pickOutput(e.target.value)}>
            {outputs.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            <option value="new">New material</option>
          </select>
        </div>
        <Field label="Room to store it" hint="The step stops when this is full. Leave empty for no limit.">
          {(a) => (
            <span className="affix">
              <input {...a} inputMode="numeric" value={s.buffer ?? ''} onChange={(e) => {
                const t = e.target.value.trim(), n = Number(t);
                if (!t) set('buffer')(null);
                else if (n >= LIMITS.buffer[0] && n <= LIMITS.buffer[1]) set('buffer')(n);
              }} />
              <span aria-hidden="true">{unit}</span>
            </span>
          )}
        </Field>
      </fieldset>

      <fieldset>
        <legend>What goes wrong</legend>
        <div className="pair">
          <NumField label="Thrown away" value={s.scrapPct} onChange={set('scrapPct')} limits={LIMITS.scrapPct} after="%" />
          <NumField label="Time varies by" value={s.variationPct} onChange={set('variationPct')} limits={LIMITS.variationPct} after="± %" />
          <NumField label="Working order" value={s.uptimePct} onChange={set('uptimePct')} limits={LIMITS.uptimePct} after="% of time" />
          <NumField label="Typical repair" value={s.repairMin} onChange={set('repairMin')} limits={LIMITS.repairMin} after="min" />
        </div>
      </fieldset>

      <fieldset>
        <legend>What it costs</legend>
        <div className="pair">
          {plan.team ? <DurationField label="Hands-on time per batch" hint="How long one person is tied up at the start." value={hands(s)} limits={[0, s.cycleSec]} onChange={set('handsSec')} /> : <NumField label="People, all day" value={s.people} onChange={set('people')} limits={LIMITS.people} />}
          <NumField label="Running cost" value={s.runCostPerHour} onChange={set('runCostPerHour')} limits={LIMITS.money} before={plan.currency} after="per hour" />
        </div>
        <NumField label="Price of one more machine" value={s.machinePrice} onChange={set('machinePrice')} limits={LIMITS.money} before={plan.currency} />
      </fieldset>

      <div className="actions">
        <button type="button" className="btn" onClick={() => follow(insertAfter(plan, s.id))}>Add a step after this</button>
        <button type="button" className="btn danger" onClick={() => { edit(removeStep(plan, s.id)); onSelect(null); }}>Delete step</button>
      </div>
    </section>
  );
}
