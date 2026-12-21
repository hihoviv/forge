import { parsePlan, type Plan } from './plan';

/** Longest link accepted: far more than a real plan needs, and it bounds what unpacking can produce. */
const MAX_LINK = 60_000;

const pump = async (bytes: Uint8Array<ArrayBuffer>, through: ReadableWritablePair<Uint8Array, BufferSource>) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());

/** The whole plan packed into text for the part of a link after "#", which browsers never send to the server. */
export async function packPlan(p: Plan): Promise<string> {
  const bytes = await pump(new TextEncoder().encode(JSON.stringify(p)), new CompressionStream('deflate-raw'));
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function unpackPlan(text: string): Promise<{ plan: Plan; repairs: string[] }> {
  let x: unknown;
  try {
    if (text.length > MAX_LINK) throw new Error();
    const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    x = JSON.parse(new TextDecoder().decode(await pump(bytes, new DecompressionStream('deflate-raw'))));
  } catch {
    throw new Error('This link is incomplete or damaged. Ask for it to be sent again.');
  }
  return parsePlan(x);
}
