/**
 * SVG path for a full circle that starts at 12 o'clock and runs clockwise. Rings built from this
 * animate from the top without SVG `rotation` / `origin` props, which React Native Web turns into an
 * invalid DOM attribute (`transform-origin`) and a red error screen in development.
 */
export const ringPath = (cx: number, cy: number, r: number) =>
  `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`;
