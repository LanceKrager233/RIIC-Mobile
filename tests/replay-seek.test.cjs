"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { shiftReplayTime, nextReplaySeek } = require("../endfield/replay-seek.mjs");

const hour = 3600;
const snapshot = (seconds, log = []) => Object.freeze({ tSec: seconds, maxTSec: 24 * hour, log });

test("three rapid back taps submit only the first and final worker positions", () => {
  const view = snapshot(24 * hour);
  let target = shiftReplayTime(view, null, -hour);
  const first = nextReplaySeek(null, view, target);
  assert.equal(first.seconds, 23 * hour);
  for (let i = 0; i < 2; i++) {
    target = shiftReplayTime(view, target, -hour);
    assert.equal(nextReplaySeek(first, view, target), first);
  }
  const last = nextReplaySeek(first, snapshot(first.seconds), target);
  assert.equal(last.seconds, 21 * hour);
  assert.equal(nextReplaySeek(last, snapshot(last.seconds), target), null);
});

test("reversing during a pending calculation can return to the displayed time", () => {
  const view = snapshot(0);
  const first = nextReplaySeek(null, view, hour);
  const back = shiftReplayTime(view, first.seconds, -hour);
  assert.equal(back, 0);
  assert.equal(nextReplaySeek(first, view, back), first);
  assert.equal(nextReplaySeek(first, snapshot(hour), back).seconds, 0);
});

test("chart taps replace pending targets and retain minutes when stepping", () => {
  const view = snapshot(0);
  const first = nextReplaySeek(null, view, hour);
  const chart = 12 * hour + 17 * 60;
  assert.equal(nextReplaySeek(first, view, chart), first);
  const target = shiftReplayTime(view, chart, hour);
  assert.equal(nextReplaySeek(first, snapshot(hour), target).seconds, 13 * hour + 17 * 60);
});

test("both endpoints clamp, with no duplicate seek or repeat on a rounded reply", () => {
  const view = snapshot(60);
  assert.equal(shiftReplayTime(view, null, -hour), 0);
  assert.equal(shiftReplayTime(view, view.maxTSec - 60, hour), view.maxTSec);
  assert.equal(nextReplaySeek(null, view, 60), null);
  const request = nextReplaySeek(null, view, 7201);
  assert.equal(nextReplaySeek(request, snapshot(7200), 7201), null);
});

test("finishing a log clear releases one deferred seek without a retry loop", () => {
  const before = snapshot(24 * hour, [{ type: "end" }]);
  const sent = nextReplaySeek(null, before, 23 * hour);
  const after = snapshot(before.tSec);
  const retry = nextReplaySeek(sent, after, sent.seconds);
  assert.equal(retry.seconds, sent.seconds);
  assert.equal(nextReplaySeek(retry, after, sent.seconds), retry);
  assert.equal(nextReplaySeek(retry, snapshot(after.tSec), sent.seconds), null);
  assert.equal(nextReplaySeek(retry, snapshot(sent.seconds), sent.seconds), null);
});
