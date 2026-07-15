export const MIN_HIT_TARGET = 44;

export type HitTargetBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Expand a visible panel around its center so its exact bounds are at least 44px. */
export function hitTargetBounds(
  x: number,
  y: number,
  width: number,
  height: number,
): HitTargetBounds {
  const targetWidth = Math.max(MIN_HIT_TARGET, width);
  const targetHeight = Math.max(MIN_HIT_TARGET, height);
  return {
    x: x - (targetWidth - width) / 2,
    y: y - (targetHeight - height) / 2,
    width: targetWidth,
    height: targetHeight,
  };
}
