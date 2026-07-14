// src/client/game/ghostReplay.ts — Ghost replay (SPEC §6.2 "one renderer, three
// sources"). Pure logic: decode a stored ghost's compressed telemetry and turn
// it into an interpolated position(t) function so a translucent ship can be
// drawn along the track. No Phaser, no rendering — testable in node.
//
// Telemetry point = [t seconds, x, d] where (matching runTelemetry.ts):
//   x = ship.x - trackBuilder.layout.telemetryOriginX   (lateral, world px)
//   d = distance along the track                          (0 … trackLength)
// Ghosts are stored compressed by the server (telemetry.ts compressTelemetry):
// delta-encoded, zigzag-varint, base64url, quantized to t*10 / round(x) /
// round(d). decodeTelemetry is the exact inverse.
//
// ── GAME.TS HOOK (Codex wires this; do NOT edit Game.ts here) ────────────────
// Per ghost to draw (PB ghost, podium ghost via podiumGhostRefs[].ghostRef, or
// squadron ghost via squadron[].ghostRef):
//   1. Load:   const res = await getGhost(ref);          // src/client/net/api
//              if (!res.ok) return;                       // render RETRY/skip
//              const replay = ghostReplay(res.data);
//   2. Sprite: a translucent ship (alpha ~0.4; amber tint + ◇ for squadron per
//              SAUCE §2.3), created once and pooled like the player ship.
//   3. Frame (in update(), using the SAME clock as the player, this.elapsed):
//              const s = replay.positionAt(this.elapsed);
//              ghost.x = s.x + this.trackBuilder.layout.telemetryOriginX;
//              ghost.y = this.trackBuilder.startY - s.d;
//              ghost.setVisible(!s.finished);            // hide once it finishes
//   4. Reset:  on resetRun(), draw at replay.positionAt(0).
// Both projection inputs are already public: trackBuilder.layout.telemetryOriginX
// and trackBuilder.startY. The module never needs Phaser or the track.
import type { Ghost, TelemetryPoint } from '../../shared/api';

// ─── Decoder (exact inverse of server compressTelemetry) ─────────────────────

function base64urlToBytes(encoded: string): Uint8Array {
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Little-endian base-128 varints (matches appendVarint). */
function decodeVarints(bytes: Uint8Array): number[] {
  const out: number[] = [];
  let value = 0;
  let shift = 0;
  for (const byte of bytes) {
    value += (byte & 0x7f) * 2 ** shift;
    if (byte & 0x80) {
      shift += 7;
    } else {
      out.push(value);
      value = 0;
      shift = 0;
    }
  }
  return out;
}

/** Inverse of the zigzag map `v<0 ? -v*2-1 : v*2`. */
function unzigzag(u: number): number {
  return u % 2 === 0 ? u / 2 : -(u + 1) / 2;
}

/** Decode a base64url ghost payload back to `[t, x, d]` points (t in seconds).
 *  Values are quantized (deciseconds, integer x/d) — the ghost's stored fidelity. */
export function decodeTelemetry(encoded: string): TelemetryPoint[] {
  if (!encoded) return [];
  const values = decodeVarints(base64urlToBytes(encoded));
  const points: TelemetryPoint[] = [];
  let t10 = 0;
  let x = 0;
  let d = 0;
  for (let i = 0; i + 2 < values.length; i += 3) {
    t10 += unzigzag(values[i]!);
    x += unzigzag(values[i + 1]!);
    d += unzigzag(values[i + 2]!);
    points.push([Number((t10 / 10).toFixed(1)), x, d]);
  }
  return points;
}

// ─── Replay (interpolated position over time) ────────────────────────────────

export type GhostSample = { x: number; d: number; finished: boolean };

export type GhostReplay = {
  /** Total ghost duration in seconds (time of the last sample). */
  duration: number;
  /** Decoded telemetry, ascending by time. */
  points: TelemetryPoint[];
  /** Interpolated telemetry-space position at `elapsedSeconds` (clamped to the
   *  ghost's span). `finished` is true once the ghost has reached its end. */
  positionAt(elapsedSeconds: number): GhostSample;
};

export function ghostReplay(ghost: Ghost): GhostReplay {
  const points: TelemetryPoint[] = typeof ghost.telemetry === 'string'
    ? decodeTelemetry(ghost.telemetry)
    : ghost.telemetry;
  const duration = points.length > 0 ? points[points.length - 1]![0] : 0;

  const positionAt = (t: number): GhostSample => {
    const finished = t >= duration;
    if (points.length === 0) return { x: 0, d: 0, finished: true };

    const first = points[0]!;
    if (t <= first[0]) return { x: first[1], d: first[2], finished };
    const last = points[points.length - 1]!;
    if (t >= last[0]) return { x: last[1], d: last[2], finished: true };

    // Binary search for the last sample at or before t.
    let lo = 0;
    let hi = points.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (points[mid]![0] <= t) lo = mid;
      else hi = mid;
    }
    const a = points[lo]!;
    const b = points[lo + 1]!;
    const span = b[0] - a[0];
    const alpha = span > 0 ? (t - a[0]) / span : 0;
    return { x: a[1] + (b[1] - a[1]) * alpha, d: a[2] + (b[2] - a[2]) * alpha, finished: false };
  };

  return { duration, points, positionAt };
}
