import { describe, expect, it } from 'vitest'
import { poseFor, type PoseInput } from './poses'

const base: PoseInput = { mood: 'idle', extras: {}, fill: 0.5, t: 1, moodT: 0, calm: false, still: false }
const p = (o: Partial<PoseInput>) => poseFor({ ...base, ...o })

describe('poseFor', () => {
  it('hello: saluta poi abbassa il braccio', () => {
    expect(p({ mood: 'hello', moodT: 0.5 }).armR).toBeGreaterThan(1)
    expect(p({ mood: 'hello', moodT: 3 }).armR).toBeLessThan(0.3)
  })
  it('drink: salto con braccia su, poi a terra', () => {
    const a = p({ mood: 'drink', moodT: 0.3 })
    expect(a.jumpY).toBeGreaterThan(0)
    expect(a.armL).toBeGreaterThan(2)
    expect(a.armR).toBeGreaterThan(2)
    expect(p({ mood: 'drink', moodT: 1 }).jumpY).toBe(0)
  })
  it('sleep e coffee', () => {
    const s = p({ mood: 'sleep' })
    expect(s.eyeOpen).toBe(0)
    expect(s.zzz).toBe(true)
    expect(p({ mood: 'coffee' }).eyeOpen).toBe(1)
    const ex = { jitter: true }
    const sh = [0.1, 0.2].map((t) => p({ mood: 'coffee', extras: ex, t }).shakeX)
    expect(sh.some((x) => x !== 0)).toBe(true)
  })
  it('sete', () => {
    const a = p({ extras: { thirst: 0 } })
    expect(Math.abs(a.scaleY - 1)).toBeLessThanOrEqual(0.02)
    expect(a.bodyColor).toBe('#CFEBFB')
    const b = p({ extras: { thirst: 1 } })
    expect(b.scaleY).toBeLessThanOrEqual(0.93)
    expect(b.bodyColor).toBe('#9DB4C4')
    expect(b.fan).toBe(true)
    const m = p({ extras: { thirst: 0.5 } }).bodyColor
    expect(m).not.toBe('#CFEBFB')
    expect(m).not.toBe('#9DB4C4')
  })
  it('sete: occhi socchiusi, bocca solo da calmo', () => {
    expect(p({ mood: 'thirsty', extras: { thirst: 1 }, t: 1 }).eyeOpen).toBeLessThanOrEqual(0.5)
    expect(p({ mood: 'sleep', extras: { thirst: 1 } }).eyeOpen).toBe(0)
    expect(p({ mood: 'goal', extras: { thirst: 1 } }).mouth).toBe('big')
  })
  it('ventaglio: con sete 1 Glu si fa vento col braccio destro', () => {
    const a = p({ extras: { thirst: 1 }, t: 1 })
    const b = p({ extras: { thirst: 1 }, t: 1.1 })
    expect(a.fan).toBe(true)
    for (const x of [a, b]) {
      expect(x.armR).toBeGreaterThan(1.5)
      expect(x.armR).toBeLessThan(2.7)
    }
    expect(a.armR).not.toBe(b.armR)
    expect(p({ extras: { fan: true } }).fan).toBe(true)
    expect(p({ extras: { fan: true }, still: true }).armR).toBeCloseTo(0.6 * Math.PI)
    // Gli umori che muovono le braccia da soli restano loro.
    expect(p({ mood: 'drink', extras: { fan: true }, moodT: 0.3 }).armR).toBeCloseTo(Math.PI)
  })
  it('corona', () => {
    for (const c of [7, 14, 30] as const) expect(p({ extras: { crown: c } }).crown).toBe(c)
    expect(p({ extras: { crown: 7, crownDrop: true }, moodT: 0 }).crownDropY).toBeGreaterThan(0)
    expect(p({ extras: { crown: 7, crownDrop: true }, moodT: 1.5 }).crownDropY).toBe(0)
  })
  it('inclinazione e livello', () => {
    expect(p({ extras: { tilt: 20 } }).waterTilt).toBe(-20)
    expect(p({ fill: 0.4 }).waterLevel).toBe(0.4)
  })
  it('calm spegne sete, tremarella, sudore, inclinazione; restano fascia e corona', () => {
    const a = p({ calm: true, extras: { thirst: 1, jitter: true, sweat: true, tilt: 20, headband: true, crown: 14 } })
    expect(a.shakeX).toBe(0)
    expect(a.fan).toBe(false)
    expect(a.sweat).toBe(false)
    expect(a.waterTilt).toBe(0)
    expect(a.bodyColor).toBe('#CFEBFB')
    expect(a.headband).toBe(true)
    expect(a.crown).toBe(14)
  })
  it('still: niente movimento nel tempo', () => {
    const ex = { thirst: 0.4, jitter: true }
    expect(p({ still: true, t: 0, extras: ex })).toEqual(p({ still: true, t: 7.3, extras: ex }))
    const d = p({ mood: 'drink', still: true, moodT: 0.3 })
    expect(d.jumpY).toBe(0)
    expect(d.armL).toBeLessThan(0.3)
  })

  it('salto e corona restano dentro l’anello della Home (bordo interno a y 134)', () => {
    const top = { 0: 107, 7: 119, 14: 123, 30: 129 } // ciuffo o punta della corona a riposo (scene.ts)
    for (const crown of [0, 7, 14, 30] as const) {
      for (const mood of ['drink', 'goal', 'levelup', 'workout'] as const) {
        for (let moodT = 0; moodT < 1.5; moodT += 0.02) {
          expect(top[crown] + p({ mood, moodT, extras: { crown } }).jumpY * 160).toBeLessThanOrEqual(134)
        }
      }
    }
  })

  it('walk: i piedi si alternano, il corpo ondeggia e guarda il verso', () => {
    const a = p({ walk: { phase: 0.1, dir: 1 } })
    const b = p({ walk: { phase: 0.35, dir: 1 } })
    expect(a.stepL).not.toBe(a.stepR)
    expect(a.stepL).toBeGreaterThan(a.stepR)
    expect(b.stepR).toBeGreaterThan(b.stepL)
    expect(a.bob).not.toBe(0)
    expect(a.turnY).toBe(0.6)
    expect(p({ walk: { phase: 0.1, dir: -1 } }).turnY).toBe(-0.6)
    const n = p({})
    expect(n.turnY).toBe(0)
    expect(n.stepL).toBe(0)
    expect(n.stepR).toBe(0)
    expect(n.bob).toBe(0)
  })
  it('walk da fermo: niente passi, ma guarda il verso', () => {
    const w = p({ walk: { phase: 0.1, dir: 1 }, still: true })
    expect(w.stepL).toBe(0)
    expect(w.stepR).toBe(0)
    expect(w.bob).toBe(0)
    expect(w.turnY).toBe(0.6)
  })

  it('sete con variante: parte dalla tinta della variante e sbiadisce', () => {
    const baseBody = '#D3F5E9'
    expect(p({ baseBody, extras: { thirst: 0 } }).bodyColor).toBe(baseBody)
    const full = p({ baseBody, extras: { thirst: 1 } }).bodyColor
    expect(full).not.toBe(baseBody)
    expect(full).not.toBe('#9DB4C4')
    const half = p({ baseBody, extras: { thirst: 0.5 } }).bodyColor
    expect(half).not.toBe(baseBody)
    expect(half).not.toBe(full)
  })

  it('sete: Glu classico (con o senza baseBody) arriva esattamente al grigio', () => {
    expect(p({ extras: { thirst: 1 } }).bodyColor).toBe('#9DB4C4')
    expect(p({ baseBody: '#CFEBFB', extras: { thirst: 1 } }).bodyColor).toBe('#9DB4C4')
    expect(p({ baseBody: '#cfebfb', extras: { thirst: 1 } }).bodyColor).toBe('#9DB4C4')
  })
})
