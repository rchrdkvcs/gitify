import { topicSuggestions } from "@shared/preferences";
import { STAGE_HEIGHT, STAGE_WIDTH, stagedScene } from "../scene.js";
import { SelectionTracker, placeOnBoard } from "../selection.js";
import { rgba } from "../theme.js";
import { easeOut, lerp, progress, spring } from "../timing.js";

const CENTER = [STAGE_WIDTH / 2, STAGE_HEIGHT / 2] as const;
const PLACES = [
  { x: -114, y: -88 },
  { x: 114, y: -88 },
  { x: -118, y: 0 },
  { x: 118, y: 0 },
  { x: -114, y: 88 },
  { x: 114, y: 88 },
];
const LONGEST_LABEL = 12;
const FAR = 7;
const RINGS = 9;
const RESTING_DEPTH = 1.2;

const shorten = (topic: string) =>
  topic.length > LONGEST_LABEL ? `${topic.slice(0, LONGEST_LABEL - 1)}…` : topic;

/** Topics float in a tunnel around "toi"; choosing one pulls it to the foreground. */
export const topicTunnelScene = stagedScene<{ topics: string[] }>(3, (brush) => {
  const { ctx, theme } = brush;
  const selections = new SelectionTracker();
  let board: string[] = [];

  return ({ time, elapsed }, { topics }) => {
    board = placeOnBoard(board, topics, topicSuggestions, PLACES.length);
    const intro = easeOut(progress(time, 0, 1));

    for (let i = 0; i < RINGS; i++) {
      const z = 1 + (((i - time * 0.35) % RINGS) + RINGS) % RINGS * ((FAR - 1) / RINGS); // prettier-ignore
      const fade = Math.min(1, (z - 1) / 0.35) * Math.min(1, (FAR - z) / 2.5);
      const color = rgba(theme.neutral600, 0.5 * fade * intro);
      brush.box(...CENTER, (STAGE_WIDTH - 8) / z, (STAGE_HEIGHT - 8) / z, color);
    }
    for (const side of [-1, 1]) {
      for (const edge of [-1, 1]) {
        const corner = (z: number) =>
          [
            CENTER[0] + (side * (STAGE_WIDTH - 8)) / 2 / z,
            CENTER[1] + (edge * (STAGE_HEIGHT - 8)) / 2 / z,
          ] as const;
        brush.wire([corner(1), corner(FAR)], rgba(theme.neutral700, 0.7 * intro));
      }
    }

    const cards = board.map((topic, i) => {
      const state = selections.update(topic, topics.includes(topic), elapsed);
      const arrival = easeOut(progress(state.seen, i * 0.06, 0.8 + i * 0.06));
      const pulled = state.active ? spring(state.changed) : state.lit;
      const drift = Math.sin(time * 0.9 + i * 1.9) * 0.035;
      const depth = lerp(FAR, lerp(RESTING_DEPTH, 1, pulled) + drift, arrival);
      const place = PLACES[i]!;
      return {
        ...state,
        topic,
        arrival,
        scale: 1 / depth,
        x: CENTER[0] + place.x / depth,
        y: CENTER[1] + place.y / depth,
      };
    });

    for (const { x, y, lit, active, changed } of cards) {
      if (lit < 0.01) continue;
      const reach = active ? easeOut(progress(changed, 0, 0.45)) : 1;
      const along = (k: number) => [lerp(CENTER[0], x, k), lerp(CENTER[1], y, k)] as const;
      brush.wire([along(0), along(reach)], rgba(theme.accent, 0.6 * lit), 1.25);
      for (let packet = 0; packet < 3; packet++) {
        const k = 1 - ((time * 0.6 + packet / 3) % 1);
        if (k < reach) brush.square(...along(k), 2 + k * 3, rgba(theme.accentLight, lit));
      }
    }
    brush.you(...CENTER, intro, Math.exp(-(time % 1.4) * 3) * 4);

    for (const { topic, x, y, scale, lit, active, changed, arrival } of cards) {
      ctx.globalAlpha = arrival * lerp(0.75, 1, lit);
      const label = shorten(topic);
      brush.tag(label, x, y, scale, lit);
      const echo = easeOut(progress(changed, 0, 0.7));
      if (active && echo < 1) {
        const width = (label.length * 7 + 14) * scale;
        const color = rgba(theme.accent, 1 - echo);
        brush.box(x, y, width + echo * 26, 20 * scale + echo * 26, color, 1.5);
      }
      ctx.globalAlpha = 1;
    }
  };
});
