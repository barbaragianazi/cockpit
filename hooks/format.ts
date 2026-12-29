export const LEVELS = { warn: 70, danger: 90 } as const

export const COLORS = { ok: '#3b82f6', warn: '#f59e0b', danger: '#ef4444' } as const

export const colorFor = (percent: number) =>
  percent >= LEVELS.danger ? COLORS.danger : percent >= LEVELS.warn ? COLORS.warn : COLORS.ok

/** A menor parte some quando é zero: "4h" e "4d", nunca "4h00" ou "4d0h". */
export const formatDuration = (ms: number) => {
  const minutes = Math.max(0, Math.floor(ms / 60000))
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const rest = minutes % 60

  if (days > 0) return hours > 0 ? `${days}d${hours}h` : `${days}d`
  if (hours > 0) return rest > 0 ? `${hours}h${String(rest).padStart(2, '0')}` : `${hours}h`

  return `${rest}m`
}

/** Tokens como se fala: 312.200 vira "312 mil"; 1.000.000, "1 milhão". */
export const formatTokens = (tokens: number) => {
  if (tokens < 1000) return String(Math.max(0, Math.round(tokens)))

  const thousands = Math.round(tokens / 1000)

  if (thousands < 1000) return `${thousands} mil`

  const millions = Math.round(thousands / 100) / 10

  return `${String(millions).replace('.', ',')} ${millions < 2 ? 'milhão' : 'milhões'}`
}

/** Troca espaços por espaços sem quebra, para que um bloco nunca se parta no meio. */
export const solid = (text: string) => text.replace(/ /g, '\u00A0')
