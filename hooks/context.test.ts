import { expect, test } from 'claude-code/testing'

import { contextOf, detailsOf } from './context'
import { COLORS, colorFor } from './format'

const usage = (tokens: number, raw: number, threshold?: number, isOn = true) =>
  ({
    tokens,
    window: 1_000_000,
    percent: Math.round(tokens / 10_000),
    breakdown: {
      totalTokens: tokens,
      rawMaxTokens: raw,
      autoCompactThreshold: threshold,
      isAutoCompactEnabled: isOn,
    },
  }) as any

test('o percentual segue a janela de compactação, não a capacidade do modelo', () => {
  expect(contextOf(usage(363_500, 400_000, 367_000))?.percent).toBe(91)
  expect(contextOf(usage(363_500, 1_000_000, 967_000))?.percent).toBe(36)
  expect(contextOf(usage(43_710, 200_000, 167_000))?.percent).toBe(22)
  expect(contextOf(usage(150_000, 300_000, 267_000))?.percent).toBe(50)
})

test('a cor avisa antes da compactação, mesmo em janelas pequenas', () => {
  const near = contextOf(usage(160_000, 200_000, 167_000))

  expect(near?.percent).toBe(80)
  expect(colorFor(near!.alert)).toBe(COLORS.danger)
  expect(colorFor(contextOf(usage(363_500, 400_000, 367_000))!.alert)).toBe(COLORS.danger)
  expect(colorFor(contextOf(usage(43_710, 400_000, 367_000))!.alert)).toBe(COLORS.ok)
})

test('com a compactação automática desligada, a cor segue só o percentual', () => {
  expect(contextOf(usage(160_000, 200_000, 167_000, false))).toEqual({ percent: 80, alert: 80 })
})

test('sem o detalhe, vale a capacidade do modelo; sem resposta ainda, nada', () => {
  expect(contextOf({ tokens: 363_500, window: 1_000_000, percent: 36 })).toEqual({
    percent: 36,
    alert: 36,
  })
  expect(contextOf({ window: 1_000_000 })).toBe(null)
})

test('o painel recebe os tokens, a janela e o ponto de compactação', () => {
  expect(detailsOf(usage(312_200, 400_000, 367_000))).toEqual({
    percent: 78,
    alert: (312_200 / 367_000) * 100,
    used: 312_200,
    window: 400_000,
    isExact: true,
    compactsAt: 367_000,
    isAutoOff: false,
  })
  expect(detailsOf(usage(100_000, 400_000, 367_000, false))?.compactsAt).toBe(undefined)
  expect(detailsOf(usage(100_000, 400_000, 367_000, false))?.isAutoOff).toBe(true)
  expect(detailsOf({ tokens: 363_500, window: 1_000_000, percent: 36 })?.isExact).toBe(false)
  expect(detailsOf({ window: 1_000_000 })).toBe(null)
})
