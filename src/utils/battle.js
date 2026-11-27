import { calculateTypeEffectiveness } from './pokeapi'

// Small deterministic RNG so a given seed always replays the same battle
export function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Gen III+ stat formula
export function calcStat(base, { level = 50, iv = 31, ev = 0, nature = 1, isHp = false } = {}) {
  const core = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100)
  if (isHp) return base === 1 ? 1 : core + level + 10 // Shedinja
  return Math.floor((core + 5) * nature)
}

const NATURE_KEY = { attack: 'atk', defense: 'def', 'special-attack': 'spa', 'special-defense': 'spd', speed: 'spe' }

// 510 EVs split evenly (85 each) - legal, and doesn't favour either side
export function battleStats(pokemon, level, nature) {
  const out = {}
  for (const s of pokemon.stats) {
    const name = s.stat.name
    const isHp = name === 'hp'
    out[name] = calcStat(s.base_stat, {
      level, ev: 85, isHp, nature: isHp ? 1 : nature[NATURE_KEY[name]] ?? 1,
    })
  }
  return out
}

// Each side just uses an 80 BP STAB move of its best type into the target,
// physical or special depending on which attacking stat is higher.
export function pickMove(attacker, atkStats, defender) {
  const defTypes = defender.types.map(t => t.type.name)
  let best = null
  for (const t of attacker.types) {
    const type = t.type.name
    const mult = calculateTypeEffectiveness(type, defTypes)
    if (!best || mult > best.mult) best = { type, mult }
  }
  const physical = atkStats.attack >= atkStats['special-attack']
  return { ...best, power: 80, physical }
}

// Gen V+ damage formula, minus items/abilities/weather
export function damage({ level, power, atk, def, stab = 1.5, mult, crit = false, roll = 1 }) {
  if (mult === 0) return 0
  let d = Math.floor(Math.floor((Math.floor((2 * level) / 5 + 2) * power * atk) / def) / 50) + 2
  if (crit) d = Math.floor(d * 1.5)
  d = Math.floor(d * roll)
  d = Math.floor(d * stab)
  d = Math.floor(d * mult)
  return Math.max(1, d)
}

function side(pokemon, stats, level, opponent) {
  const move = pickMove(pokemon, stats, opponent)
  return { pokemon, stats, level, move, hp: stats.hp }
}

export function simulate(a, b, rng, { maxTurns = 100, log = false } = {}) {
  const A = { ...a, hp: a.stats.hp }
  const B = { ...b, hp: b.stats.hp }
  const entries = []

  const hit = (user, target, turn) => {
    const m = user.move
    const crit = rng() < 1 / 24
    const roll = (85 + Math.floor(rng() * 16)) / 100
    const atk = m.physical ? user.stats.attack : user.stats['special-attack']
    const def = m.physical ? target.stats.defense : target.stats['special-defense']
    const dmg = damage({ level: user.level, power: m.power, atk, def, mult: m.mult, crit, roll })
    target.hp = Math.max(0, target.hp - dmg)
    if (log) entries.push({ round: turn, actor: user.pokemon.name, damage: dmg, mult: m.mult, crit,
                            targetHp: target.hp, targetMax: target.stats.hp })
  }

  for (let turn = 1; turn <= maxTurns; turn++) {
    const sa = A.stats.speed, sb = B.stats.speed
    const aFirst = sa > sb || (sa === sb && rng() < 0.5)
    const [first, second] = aFirst ? [A, B] : [B, A]
    hit(first, second, turn)
    if (second.hp > 0) hit(second, first, turn)
    if (A.hp === 0 || B.hp === 0) break
  }

  const winner = A.hp > 0 && B.hp === 0 ? 'a' : B.hp > 0 && A.hp === 0 ? 'b' : 'draw'
  return { winner, hpA: A.hp, hpB: B.hp, entries }
}

export function setupBattle(attacker, defender, { atkLevel, defLevel, atkNature, defNature }) {
  const sa = battleStats(attacker, atkLevel, atkNature)
  const sb = battleStats(defender, defLevel, defNature)
  return [side(attacker, sa, atkLevel, defender), side(defender, sb, defLevel, attacker)]
}

// Monte Carlo over the damage roll / crits / speed ties.
// Returns P(attacker wins) with a 95% Wilson interval.
export function winProbability(a, b, { n = 1000, seed = 1 } = {}) {
  const rng = mulberry32(seed)
  let wins = 0, draws = 0
  for (let i = 0; i < n; i++) {
    const r = simulate(a, b, rng).winner
    if (r === 'a') wins++
    else if (r === 'draw') draws++
  }
  const p = wins / n
  const z = 1.96
  const denom = 1 + (z * z) / n
  const centre = (p + (z * z) / (2 * n)) / denom
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom
  // clamp so float error can't put the bound on the wrong side of p
  const lo = wins === 0 ? 0 : Math.min(p, Math.max(0, centre - half))
  const hi = wins === n ? 1 : Math.max(p, Math.min(1, centre + half))
  return { p, lo, hi, n, draws }
}
