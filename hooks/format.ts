export const LEVELS = { warn: 70, danger: 90 } as const

export const COLORS = { ok: '#3b82f6', warn: '#f59e0b', danger: '#ef4444' } as const

export const colorFor = (percent: number) =>
  percent >= LEVELS.danger ? COLORS.danger : percent >= LEVELS.warn ? COLORS.warn : COLORS.ok

export const formatDuration = (ms: number) => {
  const minutes = Math.max(0, Math.floor(ms / 60000))
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const rest = minutes % 60

  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${String(rest).padStart(2, '0')}min`

  return `${rest}min`
}

/** Troca espaços por espaços sem quebra, para que um bloco nunca se parta no meio. */
export const solid = (text: string) => text.replace(/ /g, '\u00A0')
