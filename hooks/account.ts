import type { AccountState, Kind, Reason } from '../types'

/** De quanto em quanto tempo a conta é relida (só se a leitura anterior ficou velha). */
export const CHECK_MS = 5 * 60_000

/** Depois disso sem uma leitura nova, a conta deixa de ser mostrada como confirmada. */
export const STALE_MS = 10 * 60_000

export const LOADING: AccountState = { status: 'loading', checkedAt: 0 }

const text = (value: unknown) =>
  typeof value === 'string' && value !== '' ? value : undefined

/**
 * Lê a saída JSON do `claude auth status`.
 * Devolve `null` quando não é um JSON de objeto (ex.: erro do shell), para quem
 * chama tentar outro caminho.
 */
export const parseAuthStatus = (stdout: string, now: number): AccountState | null => {
  let data: unknown

  try {
    data = JSON.parse(stdout)
  } catch {
    return null
  }

  if (data === null || typeof data !== 'object' || Array.isArray(data)) return null

  const status = data as Record<string, unknown>

  if (status.loggedIn !== true) return { status: 'out', checkedAt: now }

  const method = text(status.authMethod)
  const provider = text(status.apiProvider)

  if (method !== 'claude.ai' || (provider !== undefined && provider !== 'firstParty')) {
    return { status: 'unsupported', method: method ?? provider, checkedAt: now }
  }

  return {
    status: 'ok',
    email: text(status.email),
    orgName: text(status.orgName),
    orgId: text(status.orgId),
    plan: text(status.subscriptionType),
    method,
    checkedAt: now,
  }
}

/**
 * A pasta da extensão do Claude Code no VS Code, entre as instaladas, para a versão
 * em uso. Ela traz o próprio executável, e nem sempre há um `claude` no PATH.
 */
export const extensionFolder = (names: readonly string[], version: string) =>
  names.find(
    name =>
      name === `anthropic.claude-code-${version}` ||
      name.startsWith(`anthropic.claude-code-${version}-`),
  )

/** O tipo da conta pelo plano da assinatura. Plano desconhecido não é chutado. */
export const kindOf = (account: AccountState): Kind => {
  const plan = (account.plan ?? '').toLowerCase()

  if (plan.includes('team') || plan.includes('enterprise')) return 'work'
  if (plan.includes('pro') || plan.includes('max') || plan.includes('free')) return 'personal'

  return 'unknown'
}

export type View = 'ok' | 'loading' | 'out' | 'unsupported' | 'unverified'

/** O que o painel pode afirmar agora. Leitura velha ou com erro nunca é "ok". */
export const viewOf = (account: AccountState, now: number): View => {
  if (account.status === 'error') return 'unverified'
  if (account.status === 'ok' && now - account.checkedAt > STALE_MS) return 'unverified'

  return account.status
}

/**
 * O Claude Code diz o mesmo ("não encontrado ou em local inseguro") quando o
 * comando não existe e quando a pasta atual não é permitida; não dá para separar.
 */
export const classifyError = (message: string): Reason =>
  /ENOENT|not found|unsafe location/i.test(message) ? 'missing' : 'failed'

/** `b***@gmail.com`: a primeira letra e o domínio, nada além disso. */
export const maskEmail = (email: string) => {
  const at = email.lastIndexOf('@')

  if (at < 1) return '***'

  return `${email[0]}***${email.slice(at)}`
}

/** Mascara qualquer e-mail dentro de um texto livre (ex.: o nome de uma organização). */
export const maskEmailsIn = (value: string) =>
  value.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, maskEmail)

/** A conta individual vem como "<e-mail>'s Organization": não é uma organização de verdade. */
export const isIndividualOrg = (orgName: string | undefined) =>
  orgName !== undefined && /'s Organization$/i.test(orgName)

const PLANS: Record<string, string> = {
  free: 'Free',
  pro: 'Pro',
  max: 'Max',
  team: 'Team',
  enterprise: 'Enterprise',
}

export const planLabel = (plan: string | undefined) =>
  plan === undefined ? undefined : (PLANS[plan.toLowerCase()] ?? plan)

const KIND_LABELS: Record<Kind, string> = {
  personal: 'Pessoal',
  work: 'Corporativa',
  unknown: 'Conta Claude',
}

/** O nome da conta que fica sempre visível; quando não é confirmada, diz isso. */
export const labelFor = (view: View, kind: Kind) => {
  if (view === 'ok') return KIND_LABELS[kind]
  if (view === 'loading') return 'Lendo conta…'
  if (view === 'out') return 'Sem login'
  if (view === 'unsupported') return 'Conta via API'

  return 'Não verificada'
}

const KIND_ICONS: Record<Kind, string> = { personal: '👤', work: '💼', unknown: '' }

/** O emoji que vai na frente do nome na linha do Cockpit; só para conta pessoal ou corporativa. */
export const iconFor = (view: View, kind: Kind) => (view === 'ok' ? KIND_ICONS[kind] : '')
