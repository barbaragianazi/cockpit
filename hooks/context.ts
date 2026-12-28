import type { SessionContextUsage } from 'claude-code'

export type ContextView = {
  /** O percentual que aparece na faixa. */
  percent: number
  /** O que define a cor: quão perto a conversa está de ser compactada. */
  alert: number
}

/**
 * O uso do contexto como a pessoa o sente: sobre a janela em que o Claude Code
 * compacta a conversa, que pode ser bem menor que a capacidade do modelo.
 *
 * A compactação acontece antes de a janela encher (ex.: 167 mil de 200 mil), então
 * a cor segue o ponto de disparo; só com o percentual, o vermelho chegaria tarde.
 * Sem esses dados, vale a capacidade do modelo. `null` antes da primeira resposta.
 */
export const contextOf = (context: SessionContextUsage): ContextView | null => {
  if (context.percent === undefined) return null

  const detail = context.breakdown

  if (!detail || !(detail.rawMaxTokens > 0)) {
    return { percent: context.percent, alert: context.percent }
  }

  const percent = Math.round((detail.totalTokens / detail.rawMaxTokens) * 100)
  const threshold = detail.isAutoCompactEnabled ? detail.autoCompactThreshold : undefined

  return {
    percent,
    alert: threshold ? Math.max(percent, (detail.totalTokens / threshold) * 100) : percent,
  }
}

export type ContextDetails = ContextView & {
  used: number
  /** O tamanho da janela, em tokens. */
  window: number
  /** Se a janela é a de compactação; senão, é a capacidade do modelo. */
  isExact: boolean
  /** Em quantos tokens a compactação automática dispara; ausente se está desligada. */
  compactsAt?: number
  isAutoOff: boolean
}

/** O que o painel do contexto mostra. `null` enquanto não há uso informado. */
export const detailsOf = (context: SessionContextUsage): ContextDetails | null => {
  const view = contextOf(context)

  if (!view) return null

  const detail = context.breakdown

  if (!detail || !(detail.rawMaxTokens > 0)) {
    return {
      ...view,
      used: context.tokens ?? (context.window * view.percent) / 100,
      window: context.window,
      isExact: false,
      isAutoOff: false,
    }
  }

  return {
    ...view,
    used: detail.totalTokens,
    window: detail.rawMaxTokens,
    isExact: true,
    compactsAt: detail.isAutoCompactEnabled ? detail.autoCompactThreshold : undefined,
    isAutoOff: !detail.isAutoCompactEnabled,
  }
}
