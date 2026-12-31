export type Projected = [x: number, y: number, scale: number];
export type Projection = (x: number, y: number, z: number) => Projected;

/** Perspective camera orbiting the origin of a scene where y points up. */
export function camera(options: {
  yaw: number;
  pitch: number;
  distance: number;
  zoom: number;
  center: readonly [x: number, y: number];
}): Projection {
  const { yaw, pitch, distance, zoom, center } = options;
  const [sinYaw, cosYaw] = [Math.sin(yaw), Math.cos(yaw)];
  const [sinPitch, cosPitch] = [Math.sin(pitch), Math.cos(pitch)];
  return (x, y, z) => {
    const turnedX = x * cosYaw - z * sinYaw;
    const turnedZ = x * sinYaw + z * cosYaw;
    const upright = y * cosPitch + turnedZ * sinPitch;
    const depth = turnedZ * cosPitch - y * sinPitch;
    const scale = distance / (distance + depth);
    return [center[0] + turnedX * zoom * scale, center[1] - upright * zoom * scale, scale];
  };
}

/** Point at share `u` of a square of half-size `radius`, starting from a corner. */
export function pointOnSquare(u: number, radius: number): [x: number, z: number] {
  const walked = (((u % 1) + 1) % 1) * 4;
  const along = (walked % 1) * 2 - 1;
  if (walked < 1) return [along * radius, -radius];
  if (walked < 2) return [radius, along * radius];
  if (walked < 3) return [-along * radius, radius];
  return [-radius, -along * radius];
}

const CORNERS = [0, 0.25, 0.5, 0.75];

export const squareOnGround = (at: Projection, radius: number, centerX = 0) =>
  CORNERS.map((u) => {
    const [x, z] = pointOnSquare(u, radius);
    return at(centerX + x, 0, z);
  });
