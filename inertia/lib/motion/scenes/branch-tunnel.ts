import type { SceneFactory } from "../scene.js";
import { mix, rgba } from "../theme.js";
import { approach, clamp01, hash, smooth, smoothstep } from "../timing.js";

const LANES = 30;
const FAR = 15;
const NEAR = 0.9;
const SLOT = 1.7;
const CRUISE = 0.62;
const COMET_SPEED = 4.2;
const ARRIVAL_SURGE = 16.5;
const CLICK_SURGE = 8.5;
const SURGE_DECAY = 1.6;
const REMEMBERED_SLOTS = 60;

type Branch = {
  from: number;
  to: number;
  near: number;
  far: number;
  accent: boolean;
  phase: number;
  number: number;
};

function forkBranches(slot: number): Branch[] {
  const branches: Branch[] = [];
  for (let i = 0; i < 3; i++) {
    const random = (salt: number) => hash(slot, i * 17 + salt, 91);
    if (random(0) > 0.86) continue;
    const from = Math.floor(random(1) * LANES);
    const near = slot * SLOT + random(2) * SLOT;
    branches.push({
      from,
      to: from + (random(3) < 0.5 ? -1 : 1) * (1 + Math.floor(random(4) * 2)),
      near,
      far: near + 2.6 + random(5) * 3.2,
      accent: random(6) < 0.62,
      phase: random(7) * 9,
      number: 100 + Math.floor(random(8) * 880),
    });
  }
  return branches;
}

/** Endless flight through a tunnel of git branches; pull requests land in accent on their lane. */
export const branchTunnelScene: SceneFactory = (ctx, theme) => {
  const known = new Map<number, Branch[]>();
  let surge = ARRIVAL_SURGE;
  let surged = 0;

  const branchesIn = (slot: number) => {
    let branches = known.get(slot);
    if (!branches) {
      branches = forkBranches(slot);
      known.set(slot, branches);
      if (known.size > REMEMBERED_SLOTS) known.delete(known.keys().next().value!);
    }
    return branches;
  };

  return {
    still: 6,
    draw({ time: t, elapsed, width: w, height: h, pixelRatio }) {
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const slowed = approach(surge, 0, elapsed, SURGE_DECAY);
      surged += (surge - slowed) / SURGE_DECAY;
      surge = slowed;
      const travelled = t * CRUISE + surged;
      const streak = clamp01(surge / 9);
      const reveal = smooth(clamp01(t / 0.7));

      const halfW = w * 0.62;
      const halfH = h * 0.64;
      const perimeter = 4 * (halfW + halfH);
      const driftX = Math.sin(t * 0.21) * w * 0.02;
      const driftY = Math.cos(t * 0.17) * h * 0.02;

      const wall = (lane: number): [number, number] => {
        let d = ((((lane + 0.5) / LANES) % 1) + 1) % 1;
        d *= perimeter;
        if (d < 2 * halfW) return [-halfW + d, -halfH];
        d -= 2 * halfW;
        if (d < 2 * halfH) return [halfW, -halfH + d];
        d -= 2 * halfH;
        if (d < 2 * halfW) return [halfW - d, halfH];
        return [-halfW, halfH - (d - 2 * halfW)];
      };
      const project = (x: number, y: number, z: number, lift = 0): [number, number] => {
        const k = (1 - lift) / z;
        const depth = 1 - 1 / z;
        return [w / 2 + driftX * depth + x * k, h / 2 + driftY * depth + y * k];
      };
      const fade = (z: number) => smoothstep(FAR, 5, z) * smoothstep(NEAR, 1.35, z) * reveal;

      const ringPath = (z: number) => {
        const [x0, y0] = project(-halfW, -halfH, z);
        const [x1, y1] = project(halfW, halfH, z);
        ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      };

      for (let k = Math.ceil((travelled + NEAR) / 0.85); k * 0.85 - travelled < FAR; k++) {
        const z = k * 0.85 - travelled;
        ctx.strokeStyle = rgba(theme.neutral600, fade(z) * (k % 4 === 0 ? 0.6 : 0.24));
        ctx.lineWidth = 1;
        ringPath(z);
      }

      const depths = [1, 1.3, 1.7, 2.3, 3.2, 4.6, 7, 11, FAR];
      for (let lane = 0; lane < LANES; lane++) {
        const [x, y] = wall(lane);
        const trunk = lane % 3 === 1;
        for (let i = 0; i < depths.length - 1; i++) {
          const z = depths[i]!;
          const alpha = fade((z + depths[i + 1]!) / 2) * (trunk ? 0.85 : 0.28);
          if (alpha < 0.01) continue;
          ctx.strokeStyle = rgba(trunk ? theme.neutral500 : theme.neutral700, alpha);
          ctx.lineWidth = trunk ? Math.max(1, 2.6 / z) : 1;
          ctx.beginPath();
          ctx.moveTo(...project(x, y, z));
          ctx.lineTo(...project(x, y, depths[i + 1]!));
          ctx.stroke();
        }
      }

      const tile = (lane: number, z: number, size: number, lift: number) => {
        const half = size / (perimeter / LANES);
        const length = (size / halfW) * 1.6 * (1 + streak * 5);
        const corners = [
          [lane - half, z - length],
          [lane + half, z - length],
          [lane + half, z + length],
          [lane - half, z + length],
        ] as const;
        ctx.beginPath();
        corners.forEach(([l, depth], i) => {
          const [x, y] = wall(l);
          const point = project(x, y, Math.max(0.5, depth), lift);
          if (i) ctx.lineTo(...point);
          else ctx.moveTo(...point);
        });
        ctx.closePath();
      };

      const firstCell = Math.floor((travelled + NEAR) / 1.3);
      for (let cell = firstCell + 11; cell >= firstCell; cell--) {
        for (let lane = 1; lane < LANES; lane += 3) {
          if (hash(cell, lane, 5) > 0.62) continue;
          const z = (cell + hash(cell, lane, 6)) * 1.3 - travelled;
          if (z < NEAR || z > FAR) continue;
          tile(lane, z, 9, 0);
          ctx.fillStyle = rgba(theme.background, reveal);
          ctx.fill();
          ctx.strokeStyle = rgba(theme.neutral400, fade(z));
          ctx.lineWidth = Math.max(1, 2.4 / z);
          ctx.stroke();
        }
      }

      const firstSlot = Math.floor((travelled - 6) / SLOT);
      for (let slot = Math.ceil((travelled + FAR) / SLOT); slot >= firstSlot; slot--) {
        for (const branch of branchesIn(slot)) {
          const near = branch.near - travelled;
          const far = branch.far - travelled;
          if (far < NEAR || near > FAR) continue;
          const span = far - near;
          const bend = Math.min(1.1, span * 0.35);
          const aside = (z: number) =>
            z > far - bend ? smooth(clamp01((far - z) / bend)) : smooth(clamp01((z - near) / bend));
          const point = (z: number) => {
            const k = aside(z);
            const [x, y] = wall(branch.from + (branch.to - branch.from) * k);
            return project(x, y, z, k * 0.11);
          };
          const color = branch.accent ? theme.accent : theme.neutral400;
          const travel = (t * COMET_SPEED + branch.phase) % (span + 5.5);
          const comet = far - travel;

          const steps = 44;
          for (let i = 0; i < steps; i++) {
            // Denser close to the camera, where perspective stretches each piece.
            const z0 = near + span * (i / steps) ** 1.7;
            const z1 = near + span * ((i + 1) / steps) ** 1.7;
            if (z0 < NEAR || z0 > FAR) continue;
            const heat = comet < z0 ? Math.exp(-(z0 - comet) / 0.9) : 0;
            const alpha = fade(z0) * Math.min(1, (branch.accent ? 0.5 : 0.4) + heat);
            ctx.strokeStyle = rgba(
              branch.accent ? mix(color, theme.accentLight, heat * 0.8) : color,
              alpha,
            );
            ctx.lineWidth = Math.max(1, (3.2 + heat * 5) / z0);
            ctx.beginPath();
            ctx.moveTo(...point(z0));
            ctx.lineTo(...point(z1));
            ctx.stroke();
          }

          for (const share of span > 4 ? [0.36, 0.5, 0.64] : [0.42, 0.6]) {
            const z = near + span * share;
            if (z < NEAR || z > FAR) continue;
            const lit = comet < z ? Math.exp(-(z - comet) / 1.4) : 0;
            tile(branch.to, z, 9 + lit * 9, 0.11);
            ctx.fillStyle = rgba(branch.accent ? color : theme.background, fade(z));
            ctx.fill();
            ctx.strokeStyle = rgba(color, fade(z));
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          if (near < NEAR) continue;
          const since = (travel - span) / COMET_SPEED;
          const landed = since > 0 ? Math.exp(-since * 2.4) : 0;
          tile(branch.from, near, 12 + landed * 12, 0);
          ctx.fillStyle = rgba(branch.accent ? color : theme.background, fade(near));
          ctx.fill();
          ctx.strokeStyle = rgba(color, fade(near));
          ctx.stroke();
          if (!branch.accent) continue;

          if (landed > 0.02) {
            for (const echo of [0, 0.22, 0.44]) {
              const z = near - since * 1.6 + echo;
              if (z < NEAR) continue;
              ctx.strokeStyle = rgba(theme.accent, landed * fade(z) * (0.85 - echo * 1.5));
              ctx.lineWidth = Math.max(1, 3 / z);
              ringPath(z);
            }
          }
          if (near < 5.5) {
            const [x, y] = project(...wall(branch.from), near, 0.06);
            ctx.font = `500 ${Math.min(20, 30 / near)}px ${theme.fontFamily}`;
            ctx.textAlign = x > w / 2 ? "right" : "left";
            ctx.textBaseline = "middle";
            ctx.fillStyle = rgba(mix(theme.neutral400, theme.accent, landed), fade(near));
            ctx.fillText(`#${branch.number}`, x + (x > w / 2 ? -16 : 16) / Math.sqrt(near), y);
          }
        }
      }
    },
    accelerate() {
      surge += CLICK_SURGE;
    },
  };
};
