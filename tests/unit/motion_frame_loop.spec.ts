import { test } from "@japa/runner";
import { createFrameLoop } from "../../inertia/lib/motion/frame-loop.js";

function frameClock() {
  let nextId = 0;
  const pending = new Map<number, (now: number) => void>();
  return {
    pending,
    requestAnimationFrame(callback: (now: number) => void) {
      pending.set(++nextId, callback);
      return nextId;
    },
    cancelAnimationFrame(id: number) {
      pending.delete(id);
    },
    tick(now: number) {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) {
        callback(now);
      }
    },
  };
}

test("returning to a tab keeps an offscreen scene paused", ({ assert }) => {
  const clock = frameClock();
  const drawn: number[] = [];
  const loop = createFrameLoop((dt) => drawn.push(dt), clock, false);
  loop.setVisible(true);
  clock.tick(1000);
  loop.setDocumentHidden(true);
  loop.setVisible(false);
  loop.setDocumentHidden(false);
  assert.equal(clock.pending.size, 0);
  clock.tick(2000);
  assert.deepEqual(drawn, [0]);
  loop.dispose();
});

test("visible scene resumes with one loop and no time jump, then disposes", ({ assert }) => {
  const clock = frameClock();
  const drawn: number[] = [];
  const loop = createFrameLoop((dt) => drawn.push(dt), clock, false);
  loop.setVisible(true);
  loop.setVisible(true);
  assert.equal(clock.pending.size, 1);
  clock.tick(1000);
  clock.tick(1020);
  loop.setDocumentHidden(true);
  assert.equal(clock.pending.size, 0);
  loop.setDocumentHidden(false);
  clock.tick(5000);
  assert.deepEqual(drawn, [0, 0.02, 0]);
  loop.dispose();
  loop.setVisible(true);
  loop.setDocumentHidden(false);
  assert.equal(clock.pending.size, 0);
});

test("reduced motion never schedules frames", ({ assert }) => {
  const clock = frameClock();
  const loop = createFrameLoop(() => assert.fail("unexpected animation"), clock, true);
  loop.setVisible(true);
  loop.setDocumentHidden(false);
  assert.equal(clock.pending.size, 0);
  loop.dispose();
});
