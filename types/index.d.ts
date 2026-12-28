/** Os itens da faixa que podem ser ocultados. */
export type ItemId = 'sessao' | 'cinco-horas' | 'semanal' | 'contexto' | 'conta'

/** Em que ponto está o pedido de compactar feito pelo painel do contexto. */
export type CompactState = {
  step: 'idle' | 'confirm' | 'running' | 'done' | 'failed'
  /** Tokens antes e depois, quando o Claude Code informa. */
  before?: number
  after?: number
  /** Por que não compactou, quando o Claude Code diz. */
  reason?: string
}

/** Tipo da conta, como o Cockpit a chama: vem do plano da assinatura. */
export type Kind = 'personal' | 'work' | 'unknown'

/** Por que a leitura da conta não aconteceu (quando `status` é `error`). */
export type Reason = 'missing' | 'failed'

/**
 * A conta ativa como a CLI (`claude auth status`) a descreve.
 * Fica só na memória da sessão; nada disso é gravado em disco.
 */
export type AccountState = {
  status: 'loading' | 'ok' | 'out' | 'unsupported' | 'error'
  reason?: Reason
  email?: string
  orgName?: string
  orgId?: string
  plan?: string
  method?: string
  /** Quando a leitura foi feita (ms). 0 enquanto nada foi lido. */
  checkedAt: number
}

declare module 'claude-code' {
  interface PluginState {
    'cockpit': {
      tick: number
      account: Shaped<AccountState>
      revealEmail: boolean
      hidden: Shaped<ItemId[]>
      compact: Shaped<CompactState>
    }
  }
}
