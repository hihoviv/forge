import { maker, newId, newStep, removeMaterial, type Material, type Plan, type Step } from './plan';

/** Structural edits that keep the line connected. Each returns a new plan. */

export const patchStep = (p: Plan, id: string, patch: Partial<Step>): Plan => ({ ...p, steps: p.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
export const patchMaterial = (p: Plan, id: string, patch: Partial<Material>): Plan => ({ ...p, materials: p.materials.map((m) => (m.id === id ? { ...m, ...patch } : m)) });

export function addMaterial(p: Plan, name: string): { plan: Plan; id: string } {
  const id = newId();
  return { id, plan: { ...p, materials: [...p.materials, { id, name, unit: 'pcs', cost: 0, price: 0 }] } };
}

/** Put a new step between `id` and whatever uses its output. After the last step, the new output becomes the product. */
export function insertAfter(p: Plan, id: string): { plan: Plan; step: string } {
  const at = p.steps.findIndex((s) => s.id === id);
  const from = p.steps[at].output.material;
  const src = p.materials.find((m) => m.id === from)!;
  const out: Material = { ...src, id: newId(), name: `${src.name}, next stage` };
  const step: Step = { ...newStep(out.id), inputs: [{ material: from, qty: 1 }] };
  const steps = p.steps.map((s) => ({ ...s, inputs: s.inputs.map((i) => (i.material === from ? { ...i, material: out.id } : i)) }));
  steps.splice(at + 1, 0, step);
  const last = p.target.material === from;
  return {
    step: step.id,
    plan: { ...p, steps, materials: [...p.materials.map((m) => (last && m.id === from ? { ...m, price: 0 } : m)), out], target: last ? { ...p.target, material: out.id } : p.target },
  };
}

/** Add a step that makes a material that was bought in. */
export function makeInHouse(p: Plan, material: string): { plan: Plan; step: string } {
  const name = p.materials.find((m) => m.id === material)!.name;
  const step: Step = { ...newStep(material), name: `Make ${name.toLowerCase()}` };
  const at = p.steps.findIndex((s) => s.inputs.some((i) => i.material === material));
  const steps = [...p.steps];
  steps.splice(Math.max(0, at), 0, step);
  return { step: step.id, plan: { ...p, steps } };
}

/** Remove a step. If it sat between two steps they are joined up; otherwise its output becomes a bought-in material. */
export function removeStep(p: Plan, id: string): Plan {
  const s = p.steps.find((x) => x.id === id)!;
  const steps = p.steps.filter((x) => x.id !== id);
  const made = s.inputs.filter((i) => maker(p, i.material));
  if (made.length !== 1) return { ...p, steps };
  const from = s.output.material, to = made[0].material;
  const out = p.materials.find((m) => m.id === from)!;
  const last = p.target.material === from;
  const joined: Plan = {
    ...p,
    target: last ? { ...p.target, material: to } : p.target,
    materials: p.materials.map((m) => (last && m.id === to ? { ...m, price: out.price } : m)),
    steps: steps.map((x) => {
      const swap = x.inputs.map((i) => (i.material === from ? { ...i, material: to } : i));
      return { ...x, inputs: swap.filter((i, k) => swap.findIndex((o) => o.material === i.material) === k) };
    }),
  };
  return removeMaterial(joined, from);
}
