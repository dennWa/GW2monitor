export function net(gross) {
  if (!gross) return 0
  const listing = Math.max(1, Math.round(gross * 0.05))
  const exchange = Math.max(1, Math.round(gross * 0.1))
  return gross - listing - exchange
}
