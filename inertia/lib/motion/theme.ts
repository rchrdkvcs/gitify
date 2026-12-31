export type Rgb = readonly [red: number, green: number, blue: number];

const COLOR_TOKENS = {
  accentLight: "--ui-color-primary-200",
  accent: "--ui-color-primary-400",
  neutral50: "--ui-color-neutral-50",
  neutral300: "--ui-color-neutral-300",
  neutral400: "--ui-color-neutral-400",
  neutral500: "--ui-color-neutral-500",
  neutral600: "--ui-color-neutral-600",
  neutral700: "--ui-color-neutral-700",
  neutral800: "--ui-color-neutral-800",
  neutral900: "--ui-color-neutral-900",
  background: "--ui-bg",
} as const;

export type MotionTheme = Record<keyof typeof COLOR_TOKENS, Rgb> & { fontFamily: string };

/** Resolves the design tokens, declared in oklch, to RGB channels that scenes can blend. */
export function readMotionTheme(element: Element): MotionTheme {
  const styles = getComputedStyle(element);
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const ctx = probe.getContext("2d", { willReadFrequently: true })!;
  const resolve = (token: string): Rgb => {
    ctx.fillStyle = styles.getPropertyValue(token).trim();
    ctx.fillRect(0, 0, 1, 1);
    const [red, green, blue] = ctx.getImageData(0, 0, 1, 1).data;
    return [red!, green!, blue!];
  };
  const colors = Object.fromEntries(
    Object.entries(COLOR_TOKENS).map(([name, token]) => [name, resolve(token)]),
  ) as Record<keyof typeof COLOR_TOKENS, Rgb>;
  return { ...colors, fontFamily: styles.fontFamily };
}

export const rgba = (color: Rgb, alpha = 1) =>
  `rgba(${Math.round(color[0])},${Math.round(color[1])},${Math.round(color[2])},${alpha})`;

export const mix = (from: Rgb, to: Rgb, k: number): Rgb => [
  from[0] + (to[0] - from[0]) * k,
  from[1] + (to[1] - from[1]) * k,
  from[2] + (to[2] - from[2]) * k,
];
