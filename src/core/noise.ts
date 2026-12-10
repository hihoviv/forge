import { hash2 } from './rng';

/** Seeded 2D gradient (Perlin-style) noise in roughly [-1, 1]. */
export class Noise2D {
  constructor(private seed: number) {}

  private grad(ix: number, iy: number, x: number, y: number): number {
    const a = hash2(ix, iy, this.seed) * Math.PI * 2;
    return (x - ix) * Math.cos(a) + (y - iy) * Math.sin(a);
  }

  sample(x: number, y: number): number {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const x1 = x0 + 1, y1 = y0 + 1;
    const sx = fade(x - x0), sy = fade(y - y0);
    const n0 = this.grad(x0, y0, x, y), n1 = this.grad(x1, y0, x, y);
    const ix0 = lerp(n0, n1, sx);
    const n2 = this.grad(x0, y1, x, y), n3 = this.grad(x1, y1, x, y);
    const ix1 = lerp(n2, n3, sx);
    return lerp(ix0, ix1, sy) * 1.414;
  }

  /** Fractal Brownian motion. Output roughly [-1, 1]. */
  fbm(x: number, y: number, octaves = 4, lacunarity = 2, gain = 0.5): number {
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.sample(x * freq, y * freq);
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  /** Ridged noise in [0,1], good for rivers (values near 1 = ridge line). */
  ridge(x: number, y: number, octaves = 3): number {
    let amp = 0.5, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * (1 - Math.abs(this.sample(x * freq, y * freq)));
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
