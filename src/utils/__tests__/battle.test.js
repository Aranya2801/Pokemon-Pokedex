import { describe, expect, it } from 'vitest'
import { calculateTypeEffectiveness, TYPE_CHART } from '../pokeapi'
import { calcStat, damage, mulberry32, setupBattle, simulate, winProbability } from '../battle'
import { expandRow, findPokemon, slimPokemon } from '../dex'

const NEUTRAL = { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 }

function mon(name, types, [hp, atk, def, spa, spd, spe]) {
  return expandRow([0, name, types, [hp, atk, def, spa, spd, spe], 1, 0],
    ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'])
}

describe('type chart', () => {
  it('is keyed by attacking type', () => {
    // this used to be backwards (fire -> water came out as 2x)
    expect(calculateTypeEffectiveness('fire', ['water'])).toBe(0.5)
    expect(calculateTypeEffectiveness('water', ['fire'])).toBe(2)
    expect(calculateTypeEffectiveness('electric', ['steel'])).toBe(1)
  })

  it('handles dual types and immunities', () => {
    expect(calculateTypeEffectiveness('ice', ['dragon', 'ground'])).toBe(4)
    expect(calculateTypeEffectiveness('ground', ['fire', 'flying'])).toBe(0)
    expect(calculateTypeEffectiveness('fighting', ['bug', 'poison'])).toBe(0.25)
  })

  it('matches the Gen 6+ chart totals', () => {
    const vals = Object.values(TYPE_CHART).flatMap(r => Object.values(r))
    expect(vals.filter(v => v === 2)).toHaveLength(51)
    expect(vals.filter(v => v === 0.5)).toHaveLength(61)
    expect(vals.filter(v => v === 0)).toHaveLength(8)
  })
})

describe('stat formula', () => {
  it('matches known Garchomp numbers at level 100', () => {
    expect(calcStat(108, { level: 100, ev: 252, isHp: true })).toBe(420)
    expect(calcStat(130, { level: 100, ev: 252, nature: 1.1 })).toBe(394)
    expect(calcStat(102, { level: 100, ev: 0, nature: 1 })).toBe(240)
  })

  it('gives Shedinja 1 HP', () => {
    expect(calcStat(1, { level: 100, ev: 252, isHp: true })).toBe(1)
  })
})

describe('damage', () => {
  it('follows the base formula', () => {
    // floor(floor(42 * 80 * 300 / 250) / 50) + 2 = 82
    expect(damage({ level: 100, power: 80, atk: 300, def: 250, stab: 1, mult: 1 })).toBe(82)
    expect(damage({ level: 100, power: 80, atk: 300, def: 250, stab: 1.5, mult: 2 })).toBe(246)
  })

  it('does nothing into an immunity', () => {
    expect(damage({ level: 50, power: 80, atk: 200, def: 100, mult: 0 })).toBe(0)
  })
})

describe('simulation', () => {
  const blastoise = mon('blastoise', ['water'], [79, 83, 100, 85, 105, 78])
  const charizard = mon('charizard', ['fire', 'flying'], [78, 84, 78, 109, 85, 100])

  it('is reproducible for a fixed seed', () => {
    const [a, b] = setupBattle(blastoise, charizard, { atkLevel: 50, defLevel: 50, atkNature: NEUTRAL, defNature: NEUTRAL })
    const r1 = simulate(a, b, mulberry32(42), { log: true })
    const r2 = simulate(a, b, mulberry32(42), { log: true })
    expect(r1).toEqual(r2)
  })

  it('favours the type advantage', () => {
    const [a, b] = setupBattle(blastoise, charizard, { atkLevel: 50, defLevel: 50, atkNature: NEUTRAL, defNature: NEUTRAL })
    const odds = winProbability(a, b, { n: 500, seed: 7 })
    expect(odds.p).toBeGreaterThan(0.9)
    expect(odds.lo).toBeLessThanOrEqual(odds.p)
    expect(odds.hi).toBeGreaterThanOrEqual(odds.p)
  })
})

describe('slimPokemon', () => {
  it('drops everything except what teams need', () => {
    const full = { ...mon('pikachu', ['electric'], [35, 55, 40, 50, 50, 90]), moves: new Array(100).fill({}) }
    const slim = slimPokemon(full)
    expect(slim.moves).toBeUndefined()
    expect(slim.types[0].type.name).toBe('electric')
    expect(slim.stats).toHaveLength(6)
  })
})

describe('findPokemon', () => {
  const idx = [
    expandRow([6, 'charizard', ['fire', 'flying'], [78, 84, 78, 109, 85, 100], 1, 0], ['hp']),
    expandRow([122, 'mr-mime', ['psychic', 'fairy'], [40, 45, 65, 100, 120, 90], 1, 0], ['hp']),
  ]
  it('finds by id, name, spaced name and prefix', () => {
    expect(findPokemon(idx, '6').name).toBe('charizard')
    expect(findPokemon(idx, 'Charizard ').name).toBe('charizard')
    expect(findPokemon(idx, 'Mr. Mime').name).toBe('mr-mime')
    expect(findPokemon(idx, 'char').name).toBe('charizard')
    expect(findPokemon(idx, 'missingno')).toBeNull()
  })
})
