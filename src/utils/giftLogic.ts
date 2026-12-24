type V3 = [number, number, number];
export interface Pose { pos: V3; target: V3 }

/** Gentle snow drifts: flat around the tree and gifts, rolling further out. */
export function getGroundY(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const edge = Math.min(1, Math.max(0, (r - 5) / 6));
  return edge * (Math.sin(x * 0.27) * 0.34 + Math.cos(z * 0.31) * 0.3 + Math.sin((x + z) * 0.13) * 0.22);
}

/** Eight gifts fan round the front of the tree; the ninth sits front and centre. */
export function getGiftPlacement(index: number, total: number) {
  if (index === total - 1) return { x: 0, z: 4.0, rotY: 0 };
  const deg = [-96, -72, -48, -23, 23, 48, 72, 96][index % 8];
  const a = (deg * Math.PI) / 180;
  const r = 3.05 + (index % 2) * 0.22;
  return { x: Math.sin(a) * r, z: Math.cos(a) * r, rotY: a * 0.7 };
}

export function getOverviewPoseForViewport(w: number, h: number): Pose {
  return w / h < 0.85
    ? { pos: [1.4, 9.4, 21.5], target: [-0.5, 2.3, 0] }
    : { pos: [1.6, 6.2, 14.2], target: [-1.2, 2.6, -1] };
}
export const getCastlePresetPose = (): Pose => ({ pos: [-3.2, 6.6, 6.4], target: [-7.4, 4.4, -8.6] });
export const getPenguinPresetPose = (): Pose => ({ pos: [4.6, 2.3, 7.2], target: [3.7, 1.1, 2.4] });
export const getFinalePresetPose = (): Pose => ({ pos: [0, 4.6, 12.5], target: [0, 2.7, 0] });
export const isFinalGiftUnlocked = (opened: ReadonlySet<number>, total: number): boolean =>
  Array.from({ length: total - 1 }, (_, i) => i).every((i) => opened.has(i));
export function easeOutBack(t: number): number {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}
