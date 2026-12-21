// All dimensions are CSS pixels in the stationary rack's local coordinates.
export const railDesign = {
  sagRatio: .02, maxSag: 24, inset: 10, top: 22,
  depth: .23, turn: 17, maxTurn: 42,
}
export function railGeometry(width: number, height: number) {
  const { inset, top, sagRatio, maxSag } = railDesign
  const span = Math.max(1, width - 2 * inset)
  const delta = Math.min(maxSag, span * sagRatio)
  const sides = width >= 1080 ? 3 : width >= 620 ? 2 : 1
  const step = span * (.415 / sides)
  const length = Math.max(1, height - top - delta - 22)
  const breadth = Math.min(length * .89, width * (sides === 1 ? .66 : sides === 2 ? .42 : .29))
  const path = 'M ' + inset + ' ' + top + ' Q ' + (inset + span / 2) + ' ' + (top + 2 * delta) + ' ' + (inset + span) + ' ' + top
  return { inset, span, top, delta, sides, step, length, breadth, path }
}
export type Rail = ReturnType<typeof railGeometry>

export function placement(rail: Rail, offset: number) {
  const { span, step, inset, top, delta, sides } = rail
  const t = Math.min(1, Math.max(0, .5 + offset * step / span))
  const depth = Math.abs(offset)
  return {
    x: inset + t * span, y: top + 4 * delta * t * (1 - t),
    scale: 1 / (1 + depth * railDesign.depth),
    angle: -Math.sign(offset) * Math.min(railDesign.maxTurn, depth * railDesign.turn),
    opacity: Math.max(0, Math.min(1, 1 - (depth - sides) * 2)),
  }
}
