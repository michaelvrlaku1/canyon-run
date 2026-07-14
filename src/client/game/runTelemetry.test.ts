/* eslint-disable @typescript-eslint/no-floating-promises */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { RunTelemetryRecorder } from './runTelemetry';

describe('RunTelemetryRecorder', () => {
  test('records scrape evidence separately without replacing the real ship position', () => {
    const recorder = new RunTelemetryRecorder();
    recorder.reset(0);
    recorder.recordScrape(0.05, 42, 5);
    recorder.sampleFrame({
      previousTime: 0,
      currentTime: 0.1,
      previousX: 0,
      currentX: 10,
      previousDistance: 0,
      currentDistance: 20,
      steer: 1,
    });

    assert.deepEqual(recorder.telemetry.at(-1), [0.1, 10, 20]);
    assert.deepEqual(recorder.scrapeEvents, [[0.05, 42, 5]]);
  });

  test('interpolates terminal evidence onto the 10Hz stream', () => {
    const recorder = new RunTelemetryRecorder();
    recorder.reset(0);
    recorder.sampleFrame({
      previousTime: 0,
      currentTime: 0.3,
      previousX: 0,
      currentX: 30,
      previousDistance: 0,
      currentDistance: 60,
      steer: 0,
    });
    recorder.ensureLandingTerminal(0.47, 47, 94);

    assert.deepEqual(recorder.telemetry.slice(-2), [
      [0.4, 38.5, 77],
      [0.5, 47, 94],
    ]);
    recorder.telemetry.slice(1).forEach((point, index) => {
      assert.equal(Number((point[0] - recorder.telemetry[index]![0]).toFixed(3)), 0.1);
    });
  });
});
