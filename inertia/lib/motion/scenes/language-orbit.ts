import { languageCatalog } from "@shared/preferences";
import { camera, squareOnGround } from "../camera.js";
import {
  type Satellite,
  drawBeam,
  drawOrbits,
  drawSatellites,
  orbitSlots,
  positionInOrbit,
} from "../orbit.js";
import { stagedScene } from "../scene.js";
import { SelectionTracker, placeOnBoard } from "../selection.js";
import { rgba } from "../theme.js";
import { easeOut, progress, spring } from "../timing.js";

const labels = new Map<string, string>(languageCatalog.map(({ id, label }) => [id, label]));
const pool = [...labels.keys()];

/** The chosen languages light up on their orbit and connect with "toi". */
export const languageOrbitScene = stagedScene<{ languages: string[] }>(3, (brush) => {
  const { theme } = brush;
  const selections = new SelectionTracker();
  let board: string[] = [];

  return ({ time, elapsed }, { languages }) => {
    board = placeOnBoard(board, languages, pool, orbitSlots.length);
    const at = camera({
      yaw: time * 0.12,
      pitch: 0.76,
      distance: 10,
      zoom: 36,
      center: [180, 118],
    });

    const chosen = board.map((id, i) => {
      const state = selections.update(id, languages.includes(id), elapsed);
      const position = positionInOrbit(orbitSlots[i]!, time);
      const drop = (1 - easeOut(progress(state.seen, 0, 0.6))) * 1.2;
      const lift = (state.active ? spring(state.changed) : state.lit) * 0.34;
      const satellite: Satellite = {
        ...position,
        label: labels.get(id) ?? id,
        y: position.y + lift + drop,
        lit: state.lit,
      };
      return { state, satellite, orbit: orbitSlots[i]!.orbit };
    });

    drawOrbits(brush, at, time, (orbit, radius) => {
      const onOrbit = chosen.filter((item) => item.orbit === orbit);
      const glow = Math.max(0, ...onOrbit.map((item) => item.state.lit));
      if (glow > 0.01) {
        brush.wire(squareOnGround(at, radius), rgba(theme.accent, 0.7 * glow), 1.5, true);
      }
      for (const { state } of onOrbit) {
        const echo = easeOut(progress(state.changed, 0, 0.9));
        if (!state.active || echo >= 1) continue;
        const grown = squareOnGround(at, radius * (1 + echo * 0.3));
        brush.wire(grown, rgba(theme.accent, (1 - echo) * 0.7), 1.5, true);
      }
    });
    for (const { state, satellite } of chosen) {
      const reach = state.active ? easeOut(progress(state.changed, 0, 0.45)) : 1;
      drawBeam(brush, at, satellite, time, reach, state.lit);
    }
    drawSatellites(
      brush,
      at,
      chosen.map((item) => item.satellite),
      time,
    );
  };
});
