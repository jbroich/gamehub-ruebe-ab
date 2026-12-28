/** Numbers and pictures of sounds, for everybody who cannot hear them. */

const windowSize = 2048;

/** The strength of all frequencies in one window, from low to high. */
function analyzeWindow(
  samples: Float32Array,
  from: number,
  spectrum: Float64Array,
): void {
  const real = new Float64Array(windowSize);
  const imaginary = new Float64Array(windowSize);
  for (let index = 0; index < windowSize; index++) {
    const fade = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / windowSize);
    real[index] = (samples[from + index] ?? 0) * fade;
  }
  transform(real, imaginary);
  for (let index = 0; index < spectrum.length; index++) {
    const [a = 0, b = 0] = [real[index], imaginary[index]];
    spectrum[index] = a * a + b * b;
  }
}

/** The fast Fourier transform, in place. */
function transform(real: Float64Array, imaginary: Float64Array): void {
  const size = real.length;
  for (let index = 1, reversed = 0; index < size; index++) {
    let bit = size >> 1;
    for (; reversed & bit; bit >>= 1) reversed ^= bit;
    reversed ^= bit;
    if (index >= reversed) continue;
    [real[index], real[reversed]] = [real[reversed] ?? 0, real[index] ?? 0];
    [imaginary[index], imaginary[reversed]] = [
      imaginary[reversed] ?? 0,
      imaginary[index] ?? 0,
    ];
  }
  for (let length = 2; length <= size; length *= 2) {
    const angle = (-2 * Math.PI) / length;
    for (let start = 0; start < size; start += length) {
      for (let index = 0; index < length / 2; index++) {
        const [cos, sin] = [Math.cos(angle * index), Math.sin(angle * index)];
        const [one, other] = [start + index, start + index + length / 2];
        const a = real[other] ?? 0;
        const b = imaginary[other] ?? 0;
        const [x, y] = [a * cos - b * sin, a * sin + b * cos];
        const [u, v] = [real[one] ?? 0, imaginary[one] ?? 0];
        real[one] = u + x;
        imaginary[one] = v + y;
        real[other] = u - x;
        imaginary[other] = v - y;
      }
    }
  }
}

export interface Spectrum {
  /** Most of the sound is around here, in hertz. */
  readonly center: number;
  /** Between these two lies 90 % of its energy. */
  readonly lowest: number;
  readonly highest: number;
}

export function measureSpectrum(
  samples: Float32Array,
  sampleRate: number,
): Spectrum {
  const sum = new Float64Array(windowSize / 2);
  const spectrum = new Float64Array(windowSize / 2);
  for (let from = 0; from < samples.length; from += windowSize / 2) {
    analyzeWindow(samples, from, spectrum);
    for (const [index, value] of spectrum.entries()) {
      sum[index] = (sum[index] ?? 0) + value;
    }
  }
  const total = sum.reduce((all, value) => all + value, 0);
  const frequencyAt = (index: number) => (index * sampleRate) / windowSize;
  const findShare = (share: number) => {
    let reached = 0;
    const index = sum.findIndex((value) => {
      reached += value;
      return reached >= share * total;
    });
    return Math.round(frequencyAt(index));
  };
  return {
    center: findShare(0.5),
    lowest: findShare(0.05),
    highest: findShare(0.95),
  };
}

/** The highest jump from one sample to the next, which is what a click is. */
export function findLargestJump(samples: Float32Array): number {
  let largest = 0;
  for (let index = 1; index < samples.length; index++) {
    const jump = Math.abs((samples[index] ?? 0) - (samples[index - 1] ?? 0));
    largest = Math.max(largest, jump);
  }
  return largest;
}

export function findPeak(samples: Float32Array): number {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  return peak;
}

/** The volume of every slice, as a share of full volume. */
export function measureEnvelope(
  samples: Float32Array,
  sliceLength: number,
): number[] {
  const count = Math.ceil(samples.length / sliceLength);
  return Array.from({ length: count }, (_, slice) => {
    const from = slice * sliceLength;
    const part = samples.subarray(from, from + sliceLength);
    let energy = 0;
    for (const sample of part) energy += sample * sample;
    return Math.sqrt(energy / part.length);
  });
}

/** What is left on the speakers of a laptop, which play hardly any bass. */
export function removeBass(
  samples: Float32Array,
  sampleRate: number,
): Float32Array {
  const k = Math.tan((Math.PI * 220) / sampleRate);
  let filtered = samples;
  // Two in a row, because a laptop leaves out even more than one would.
  for (const quality of [0.541, 1.307]) {
    const scale = 1 / (1 + k / quality + k * k);
    const [a1, a2] = [
      2 * (k * k - 1) * scale,
      (1 - k / quality + k * k) * scale,
    ];
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    filtered = filtered.map((x) => {
      const y = (x - 2 * x1 + x2) * scale - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      return y;
    });
  }
  return filtered;
}

const highestShown = 16_000;
const lowestShown = 40;

/** The waveform, and below it which frequencies sound when. */
export function drawSound(
  canvas: HTMLCanvasElement,
  samples: Float32Array,
  sampleRate: number,
  title: string,
): void {
  const { width, height } = canvas;
  const paper = canvas.getContext("2d");
  if (!paper) throw new Error("There is nothing to draw on");
  const waveHeight = Math.round(height * 0.28);
  const spectrumHeight = height - waveHeight;
  paper.fillStyle = "#120d18";
  paper.fillRect(0, 0, width, height);

  paper.fillStyle = "#f4d01c";
  const perColumn = samples.length / width;
  for (let x = 0; x < width; x++) {
    let [low, high] = [0, 0];
    const end = Math.min(samples.length, Math.ceil((x + 1) * perColumn));
    for (let index = Math.floor(x * perColumn); index < end; index++) {
      const sample = samples[index] ?? 0;
      low = Math.min(low, sample);
      high = Math.max(high, sample);
    }
    const middle = waveHeight / 2;
    paper.fillRect(x, middle * (1 - high), 1, middle * (high - low) + 1);
  }

  const picture = paper.createImageData(width, spectrumHeight);
  const spectrum = new Float64Array(windowSize / 2);
  for (let x = 0; x < width; x++) {
    const from = Math.round(x * perColumn - windowSize / 2);
    analyzeWindow(samples, from, spectrum);
    for (let y = 0; y < spectrumHeight; y++) {
      const share = 1 - y / spectrumHeight;
      const frequency = lowestShown * (highestShown / lowestShown) ** share;
      const value = spectrum[Math.round((frequency * windowSize) / sampleRate)];
      const decibels = 10 * Math.log10((value ?? 0) + 1e-9);
      const strength = Math.min(1, Math.max(0, (decibels + 35) / 75));
      const pixel = 4 * (y * width + x);
      picture.data[pixel] = 255 * Math.min(1, strength * 1.8);
      picture.data[pixel + 1] = 255 * Math.max(0, strength * 1.7 - 0.6);
      picture.data[pixel + 2] = 90 * (1 - strength) + 40;
      picture.data[pixel + 3] = 255;
    }
  }
  paper.putImageData(picture, 0, waveHeight);

  paper.font = "14px sans-serif";
  paper.fillStyle = "#efe4c8";
  for (const frequency of [100, 1000, 10_000]) {
    const share =
      Math.log(frequency / lowestShown) / Math.log(highestShown / lowestShown);
    const y = waveHeight + spectrumHeight * (1 - share);
    paper.fillRect(0, y, 8, 1);
    paper.fillText(`${frequency / 1000}k`, 10, y + 5);
  }
  const seconds = samples.length / sampleRate;
  paper.fillText(`${title} · ${seconds.toFixed(2)} s`, 44, 18);
}

/** An ordinary WAV file with 16 bits. Every channel is a list of samples. */
export function encodeWave(
  channels: readonly Float32Array[],
  sampleRate: number,
): Uint8Array<ArrayBuffer> {
  const length = channels[0]?.length ?? 0;
  const frameSize = channels.length * 2;
  const file = new DataView(new ArrayBuffer(44 + length * frameSize));
  const write = (position: number, text: string) => {
    for (const [index, letter] of [...text].entries()) {
      file.setUint8(position + index, letter.charCodeAt(0));
    }
  };
  write(0, "RIFF");
  file.setUint32(4, 36 + length * frameSize, true);
  write(8, "WAVEfmt ");
  file.setUint32(16, 16, true);
  file.setUint16(20, 1, true);
  file.setUint16(22, channels.length, true);
  file.setUint32(24, sampleRate, true);
  file.setUint32(28, sampleRate * frameSize, true);
  file.setUint16(32, frameSize, true);
  file.setUint16(34, 16, true);
  write(36, "data");
  file.setUint32(40, length * frameSize, true);
  let position = 44;
  for (let index = 0; index < length; index++) {
    for (const samples of channels) {
      const sample = Math.min(1, Math.max(-1, samples[index] ?? 0));
      file.setInt16(position, Math.round(sample * 32_767), true);
      position += 2;
    }
  }
  return new Uint8Array(file.buffer);
}
