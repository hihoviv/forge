import type { Entity } from './types';

/**
 * Minimal entity-component-system storage.
 * Entities are integer ids; components live in independent typed stores keyed by entity.
 * Systems iterate the stores they care about. Stores keep insertion order so iteration
 * (and therefore simulation) is deterministic.
 */
export class ComponentStore<T> {
  private map = new Map<Entity, T>();
  constructor(readonly name: string) {}
  set(e: Entity, c: T): T {
    this.map.set(e, c);
    return c;
  }
  get(e: Entity): T | undefined {
    return this.map.get(e);
  }
  has(e: Entity): boolean {
    return this.map.has(e);
  }
  delete(e: Entity): void {
    this.map.delete(e);
  }
  get size(): number {
    return this.map.size;
  }
  entries(): IterableIterator<[Entity, T]> {
    return this.map.entries();
  }
  values(): IterableIterator<T> {
    return this.map.values();
  }
  keys(): IterableIterator<Entity> {
    return this.map.keys();
  }
  clear(): void {
    this.map.clear();
  }
}

export class Registry {
  private nextId = 1;
  private stores: ComponentStore<unknown>[] = [];
  readonly alive = new Set<Entity>();

  store<T>(name: string): ComponentStore<T> {
    const s = new ComponentStore<T>(name);
    this.stores.push(s as ComponentStore<unknown>);
    return s;
  }
  create(id?: Entity): Entity {
    const e = id ?? this.nextId++;
    if (id !== undefined && id >= this.nextId) this.nextId = id + 1;
    this.alive.add(e);
    return e;
  }
  destroy(e: Entity): void {
    for (const s of this.stores) s.delete(e);
    this.alive.delete(e);
  }
  get peekNextId(): number {
    return this.nextId;
  }
  set peekNextId(v: number) {
    this.nextId = v;
  }
  clear(): void {
    for (const s of this.stores) s.clear();
    this.alive.clear();
    this.nextId = 1;
  }
}
