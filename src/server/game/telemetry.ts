import type { TelemetryPoint } from './types';

const zigzag = (value: number): number => value < 0 ? -value * 2 - 1 : value * 2;

function appendVarint(bytes: number[], value: number): void {
  let remaining = zigzag(value);
  while (remaining >= 128) {
    bytes.push((remaining & 127) | 128);
    remaining = Math.floor(remaining / 128);
  }
  bytes.push(remaining);
}

/** Delta-encoded, integer-quantized 10Hz ghost payload. */
export function compressTelemetry(points: TelemetryPoint[]): string {
  let previousT = 0;
  let previousX = 0;
  let previousD = 0;
  const bytes: number[] = [];
  for (const [time, x, distance] of points) {
    const t = Math.round(time * 10);
    const quantizedX = Math.round(x);
    const quantizedD = Math.round(distance);
    appendVarint(bytes, t - previousT);
    appendVarint(bytes, quantizedX - previousX);
    appendVarint(bytes, quantizedD - previousD);
    previousT = t;
    previousX = quantizedX;
    previousD = quantizedD;
  }
  return Buffer.from(bytes).toString('base64url');
}
