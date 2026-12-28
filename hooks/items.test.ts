import { expect, test } from 'claude-code/testing'

import { layoutFor, parseHidden, toggled } from './items'
import type { Measure } from './items'

const ALL: Measure[] = [
  { hasIcon: true, label: 'Sessão', value: '12m' },
  { hasIcon: true, label: '5h', value: '6% ↻ 4h59' },
  { hasIcon: true, label: 'Semanal', value: '6% ↻ 6d23h' },
  { hasIcon: true, label: 'Contexto', value: '10%' },
  { hasIcon: true, label: 'Conta', value: 'Pessoal', isAccount: true },
]

test('parseHidden: só aceita itens conhecidos; o padrão é mostrar tudo', () => {
  expect(parseHidden(undefined)).toEqual([])
  expect(parseHidden('conta')).toEqual([])
  expect(parseHidden(['conta', 'outro', 3, 'sessao'])).toEqual(['sessao', 'conta'])
})

test('toggled: oculta e volta a mostrar', () => {
  expect(toggled([], 'conta')).toEqual(['conta'])
  expect(toggled(['conta', 'sessao'], 'conta')).toEqual(['sessao'])
})

test('layoutFor: no terminal, linha, blocos ou lista conforme o espaço', () => {
  expect(layoutFor(ALL, 120, 'terminal')).toBe('linha')
  expect(layoutFor(ALL, 80, 'terminal')).toBe('blocos')
  expect(layoutFor(ALL, 40, 'terminal')).toBe('lista')
})

test('layoutFor: no VS Code, fileiras de blocos só quando nem eles cabem lado a lado', () => {
  // Os blocos ocupam 446 px: 48 colunas na fonte padrão do Windows, 62 em fontes mais estreitas.
  expect(layoutFor(ALL, 90, 'vscode')).toBe('linha')
  expect(layoutFor(ALL, 61, 'vscode')).toBe('blocos')
  expect(layoutFor(ALL.slice(0, 2), 40, 'vscode')).toBe('linha')
})

test('layoutFor: sem medida, vale a linha', () => {
  expect(layoutFor(ALL, undefined, 'vscode')).toBe('linha')
  expect(layoutFor(ALL, 0, 'terminal')).toBe('linha')
})
