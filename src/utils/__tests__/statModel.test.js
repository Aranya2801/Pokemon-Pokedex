import { describe, expect, it } from 'vitest'
import { predictTypes } from '../statModel'

const S = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed']
const mon = (stats, height, weight) => ({ stats: stats.map((v, i) => ({ base_stat: v, stat: { name: S[i] } })), height, weight })

// expected values come from sklearn's predict_proba on the same model
describe('stat model port', () => {
  it('matches sklearn for Steelix', () => {
    const [a, b, c] = predictTypes(mon([75, 85, 200, 55, 65, 30], 92, 4000))
    expect(a.type).toBe('steel')
    expect(a.p).toBeCloseTo(0.512, 2)
    expect(b.type).toBe('rock')
    expect(b.p).toBeCloseTo(0.216, 2)
    expect(c.type).toBe('ground')
  })

  it('matches sklearn for Machamp', () => {
    const [a] = predictTypes(mon([90, 130, 80, 65, 85, 55], 16, 1300))
    expect(a.type).toBe('fighting')
    expect(a.p).toBeCloseTo(0.2286, 2)
  })
})
