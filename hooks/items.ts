import type { ItemId } from '../types'

/** Os itens da faixa que a pessoa pode mostrar ou ocultar, na ordem do painel. */
export const ITEMS = [
  { id: 'sessao', icon: '🕐', label: 'Sessão', hint: 'Tempo desde o início' },
  { id: 'cinco-horas', icon: '⚡', label: '5h', hint: 'Limite de 5 horas' },
  { id: 'semanal', icon: '📅', label: 'Semanal', hint: 'Limite da semana' },
  { id: 'contexto', icon: '🧠', label: 'Contexto', hint: 'Espaço até compactar' },
  { id: 'conta', icon: '👤', label: 'Conta', hint: 'Pessoal ou corporativa' },
] as const satisfies readonly { id: ItemId; icon: string; label: string; hint: string }[]

/** Lê a escolha guardada; o que não se reconhece é ignorado, e o padrão é mostrar tudo. */
export const parseHidden = (value: unknown): ItemId[] =>
  Array.isArray(value) ? ITEMS.map(item => item.id).filter(id => value.includes(id)) : []

export const toggled = (hidden: readonly ItemId[], id: ItemId): ItemId[] =>
  hidden.includes(id) ? hidden.filter(other => other !== id) : [...hidden, id]

/** Um item pronto para a faixa: o título (ícone e nome) e o dado. */
export type Measure = { hasIcon: boolean; label: string; value: string; isButton?: boolean }

export type Layout = 'linha' | 'blocos' | 'lista'

/**
 * Quanto cada parte ocupa, em colunas. No terminal é exato. O VS Code usa letra
 * proporcional e a coluna muda com a fonte; ali são valores com folga de propósito.
 */
const UNITS = {
  terminal: { icon: 3, char: 1, gap: 4, gear: 5, button: 0 },
  vscode: { icon: 3.2, char: 0.95, gap: 3, gear: 8, button: 2.5 },
} as const

/**
 * O formato da faixa para o espaço que há: tudo em uma linha; se não couber, um
 * bloco por item, com o título em cima e o dado embaixo; em terminal muito
 * estreito, um item por linha. Sem medida, vale a linha.
 *
 * No VS Code a linha vira blocos sozinha, no ponto exato, pelo próprio desenho
 * (veja `register.tsx`). Ali `blocos` só diz que nem os blocos cabem lado a lado
 * e precisam de mais de uma fileira.
 */
export const layoutFor = (
  items: readonly Measure[],
  columns: number | undefined,
  surface: keyof typeof UNITS,
): Layout => {
  if (!columns) return 'linha'

  const unit = UNITS[surface]
  const total = (width: (item: Measure) => number) =>
    items.reduce((sum, item) => sum + width(item), 0) +
    unit.gap * Math.max(0, items.length - 1) +
    unit.gear
  const title = (item: Measure) => (item.hasIcon ? unit.icon : 0) + item.label.length * unit.char
  const value = (item: Measure) =>
    item.value.length * unit.char + (item.isButton ? unit.button : 0)

  const blocks = total(item => Math.max(title(item), value(item)))

  if (surface === 'vscode') return blocks <= columns ? 'linha' : 'blocos'

  // No terminal, a conta em linha mostra só o ícone e o nome.
  const line = total(item =>
    item.isButton ? (item.hasIcon ? unit.icon : 0) + value(item) : title(item) + 1 + value(item),
  )

  return line <= columns ? 'linha' : blocks <= columns ? 'blocos' : 'lista'
}
