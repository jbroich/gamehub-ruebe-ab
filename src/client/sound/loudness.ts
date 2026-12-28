/** Shorter sounds than this seem quieter than they are. */
const windowSeconds = 0.2;
const hopSeconds = 0.05;
/** Makes the numbers the same as those of any other meter. */
const offset = -0.691;

type Coefficients = readonly [
  b0: number,
  b1: number,
  b2: number,
  a1: number,
  a2: number,
];

/**
 * How loud the loudest moment is, in LUFS. The ear hears low sounds less and
 * high ones more, so they are weighted as in ITU-R BS.1770. The window is
 * shorter than in there, because most sounds of a game are.
 */
export function measureLoudness(
  samples: Float32Array,
  sampleRate: number,
): number {
  const hop = Math.round(hopSeconds * sampleRate);
  const hopsPerWindow = Math.round(windowSeconds / hopSeconds);
  const energies = measureEnergies(samples, sampleRate, hop);
  let highest = 0;
  for (let first = 1 - hopsPerWindow; first < energies.length; first++) {
    let energy = 0;
    for (let index = first; index < first + hopsPerWindow; index++) {
      energy += energies[index] ?? 0;
    }
    highest = Math.max(highest, energy);
  }
  return toLoudness(highest / (hop * hopsPerWindow));
}

/** How loud all of it is on average, for music and whatever goes on and on. */
export function measureAverageLoudness(
  samples: Float32Array,
  sampleRate: number,
): number {
  const [energy = 0] = measureEnergies(samples, sampleRate, samples.length);
  return toLoudness(energy / samples.length);
}

function toLoudness(meanSquare: number): number {
  return meanSquare > 0 ? offset + 10 * Math.log10(meanSquare) : -Infinity;
}

/** Adds up the weighted samples, one number for every hop. */
function measureEnergies(
  samples: Float32Array,
  sampleRate: number,
  hop: number,
): Float64Array {
  const energies = new Float64Array(Math.ceil(samples.length / hop));
  const [b0, b1, b2, a1, a2] = createShelf(sampleRate);
  const [c0, c1, c2, d1, d2] = createHighpass(sampleRate);
  // Both filters in one loop, because this runs over millions of samples.
  let [x1, x2, y1, y2, z1, z2] = [0, 0, 0, 0, 0, 0];
  for (let index = 0; index < samples.length; index++) {
    const x = samples[index] ?? 0;
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    const z = c0 * y + c1 * y1 + c2 * y2 - d1 * z1 - d2 * z2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    z2 = z1;
    z1 = z;
    const slot = Math.floor(index / hop);
    energies[slot] = (energies[slot] ?? 0) + z * z;
  }
  return energies;
}

/** The head makes everything above 1500 hertz louder. */
function createShelf(sampleRate: number): Coefficients {
  const k = Math.tan((Math.PI * 1681.974450955533) / sampleRate);
  const quality = 0.7071752369554196;
  const high = 10 ** (3.999843853973347 / 20);
  const middle = high ** 0.4996667741545416;
  const scale = 1 + k / quality + k * k;
  return [
    (high + (middle * k) / quality + k * k) / scale,
    (2 * (k * k - high)) / scale,
    (high - (middle * k) / quality + k * k) / scale,
    (2 * (k * k - 1)) / scale,
    (1 - k / quality + k * k) / scale,
  ];
}

/** Hardly anybody hears the lowest sounds. */
function createHighpass(sampleRate: number): Coefficients {
  const k = Math.tan((Math.PI * 38.13547087602444) / sampleRate);
  const quality = 0.5003270373238773;
  const scale = 1 + k / quality + k * k;
  return [
    1,
    -2,
    1,
    (2 * (k * k - 1)) / scale,
    (1 - k / quality + k * k) / scale,
  ];
}
