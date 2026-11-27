import React, { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useDexIndex, findPokemon } from '@utils/dex'
import { TYPE_COLORS, TYPE_ICONS, getSpriteUrl, calculateTypeEffectiveness } from '@utils/pokeapi'
import { mulberry32, setupBattle, simulate, winProbability } from '@utils/battle'
import DexNameList from '@components/DexNameList'
import styles from './BattleSimulator.module.css'

const NATURES = {
  Hardy:{ atk:1,def:1,spa:1,spd:1,spe:1}, Lonely:{atk:1.1,def:0.9,spa:1,spd:1,spe:1},
  Brave:{atk:1.1,def:1,spa:1,spd:1,spe:0.9}, Adamant:{atk:1.1,def:1,spa:0.9,spd:1,spe:1},
  Naughty:{atk:1.1,def:1,spa:1,spd:0.9,spe:1}, Bold:{atk:0.9,def:1.1,spa:1,spd:1,spe:1},
  Docile:{atk:1,def:1,spa:1,spd:1,spe:1}, Relaxed:{atk:1,def:1.1,spa:1,spd:1,spe:0.9},
  Impish:{atk:1,def:1.1,spa:0.9,spd:1,spe:1}, Lax:{atk:1,def:1.1,spa:1,spd:0.9,spe:1},
  Timid:{atk:0.9,def:1,spa:1,spd:1,spe:1.1}, Hasty:{atk:1,def:0.9,spa:1,spd:1,spe:1.1},
  Serious:{atk:1,def:1,spa:1,spd:1,spe:1}, Jolly:{atk:1,def:1,spa:0.9,spd:1,spe:1.1},
  Naive:{atk:1,def:1,spa:1,spd:0.9,spe:1.1}, Modest:{atk:0.9,def:1,spa:1.1,spd:1,spe:1},
  Mild:{atk:1,def:0.9,spa:1.1,spd:1,spe:1}, Quiet:{atk:1,def:1,spa:1.1,spd:1,spe:0.9},
  Bashful:{atk:1,def:1,spa:1,spd:1,spe:1}, Rash:{atk:1,def:1,spa:1.1,spd:0.9,spe:1},
  Calm:{atk:0.9,def:1,spa:1,spd:1.1,spe:1}, Gentle:{atk:1,def:0.9,spa:1,spd:1.1,spe:1},
  Sassy:{atk:1,def:1,spa:1,spd:1.1,spe:0.9}, Careful:{atk:1,def:1,spa:0.9,spd:1.1,spe:1},
  Quirky:{atk:1,def:1,spa:1,spd:1,spe:1},
}

function PokemonSelector({ label, onSelect, selected }) {
  const [input, setInput] = useState('')
  const [notFound, setNotFound] = useState(false)
  const { data: index } = useDexIndex()
  const pick = () => {
    const p = findPokemon(index, input)
    setNotFound(!p)
    if (p) onSelect(p)
  }

  return (
    <div className={styles.selector}>
      <label className={styles.selectorLabel}>{label}</label>
      <div className={styles.selectorInput}>
        <input
          type="text"
          placeholder="Name or ID (e.g. charizard, 6)"
          list="dex-names"
          value={input}
          onChange={e => setInput(e.target.value)}
          className={styles.input}
          onKeyDown={e => { if (e.key === 'Enter') pick() }}
        />
        <button
          className={styles.searchBtn}
          onClick={pick}
          disabled={!input.trim()}
        >
          →
        </button>
      </div>
      {notFound && <p className={styles.notFound}>No Pokémon matches "{input}"</p>}
      {selected && (
        <motion.div
          className={styles.selectedPoke}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ '--poke-color': TYPE_COLORS[selected.types[0].type.name] }}
        >
          <div className={styles.selectedGlow} />
          <img src={getSpriteUrl(selected.id, 'official-artwork')} alt={selected.name} className={styles.selectedSprite} />
          <div className={styles.selectedInfo}>
            <span className={styles.selectedId}>#{selected.id}</span>
            <span className={styles.selectedName}>{selected.name.replace(/-/g, ' ')}</span>
            <div className={styles.selectedTypes}>
              {selected.types.map(t => (
                <span key={t.type.name} className="type-badge"
                  style={{ background: TYPE_COLORS[t.type.name], fontSize: '10px', padding: '2px 8px' }}>
                  {t.type.name}
                </span>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  )
}

export default function BattleSimulator() {
  const [attacker, setAttacker] = useState(null)
  const [defender, setDefender] = useState(null)
  const [atkLevel, setAtkLevel] = useState(50)
  const [defLevel, setDefLevel] = useState(50)
  const [atkNature, setAtkNature] = useState('Timid')
  const [defNature, setDefNature] = useState('Bold')
  const [battleLog, setBattleLog] = useState([])
  const [simulating, setSimulating] = useState(false)

  // Type matchup
  const matchup = useMemo(() => {
    if (!attacker || !defender) return null
    const atkTypes = attacker.types.map(t => t.type.name)
    const defTypes = defender.types.map(t => t.type.name)
    const results = atkTypes.map(at => ({
      type: at,
      mult: calculateTypeEffectiveness(at, defTypes)
    }))
    return results
  }, [attacker, defender])

  const [odds, setOdds] = useState(null)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6))

  function simulateBattle() {
    if (!attacker || !defender) return
    setSimulating(true)
    const [a, b] = setupBattle(attacker, defender, {
      atkLevel, defLevel, atkNature: NATURES[atkNature], defNature: NATURES[defNature],
    })
    const one = simulate(a, b, mulberry32(seed), { log: true })
    const winner = one.winner === 'a' ? attacker.name : one.winner === 'b' ? defender.name : 'Draw'
    setBattleLog([...one.entries, { winner, finalAtkHp: one.hpA, finalDefHp: one.hpB }])
    setOdds(winProbability(a, b, { n: 1000, seed }))
    setSeed(s => s + 1)
    setTimeout(() => setSimulating(false), 300)
  }

  const lastEntry = battleLog[battleLog.length - 1]

  return (
    <div className={styles.page}>
      <div className="container">
        <DexNameList />
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className={styles.title}>Battle Simulator</h1>
          <p className={styles.subtitle}>
            Both sides use an 80 BP STAB move with the real damage formula (31 IVs, 85 EVs per stat).
            Win odds come from 1000 simulated battles.
          </p>
        </motion.div>

        <div className={styles.arenaGrid}>
          {/* Attacker */}
          <div className={styles.side}>
            <PokemonSelector label="⚔️ Attacker" onSelect={setAttacker} selected={attacker} />
            {attacker && (
              <div className={styles.config}>
                <label className={styles.configLabel}>Level</label>
                <input type="range" min={1} max={100} value={atkLevel}
                  onChange={e => setAtkLevel(Number(e.target.value))} className={styles.range} />
                <span className={styles.rangeVal}>{atkLevel}</span>
                <label className={styles.configLabel}>Nature</label>
                <select value={atkNature} onChange={e => setAtkNature(e.target.value)} className={styles.select}>
                  {Object.keys(NATURES).map(n => <option key={n}>{n}</option>)}
                </select>
              </div>
            )}
          </div>

          {/* VS */}
          <div className={styles.vsCenter}>
            <div className={styles.vs}>VS</div>
            {matchup && (
              <div className={styles.matchupInfo}>
                {matchup.map(({ type, mult }) => (
                  <div key={type} className={styles.matchupRow}>
                    <span className="type-badge" style={{ background: TYPE_COLORS[type], fontSize: '10px', padding: '2px 8px' }}>{type}</span>
                    <span className={styles.matchupMult} style={{ color: mult >= 2 ? '#ff3b3b' : mult === 0 ? '#555' : mult < 1 ? '#22c55e' : '#9090b0' }}>
                      {mult === 0 ? '0×' : `${mult}×`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Defender */}
          <div className={styles.side}>
            <PokemonSelector label="🛡️ Defender" onSelect={setDefender} selected={defender} />
            {defender && (
              <div className={styles.config}>
                <label className={styles.configLabel}>Level</label>
                <input type="range" min={1} max={100} value={defLevel}
                  onChange={e => setDefLevel(Number(e.target.value))} className={styles.range} />
                <span className={styles.rangeVal}>{defLevel}</span>
                <label className={styles.configLabel}>Nature</label>
                <select value={defNature} onChange={e => setDefNature(e.target.value)} className={styles.select}>
                  {Object.keys(NATURES).map(n => <option key={n}>{n}</option>)}
                </select>
              </div>
            )}
          </div>
        </div>

        {attacker && defender && (
          <div className={styles.battleControls}>
            <motion.button
              className={styles.battleBtn}
              onClick={simulateBattle}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              disabled={simulating}
            >
              {simulating ? '⚡ Simulating...' : '⚡ Simulate Battle!'}
            </motion.button>
          </div>
        )}

        {/* Battle Log */}
        <AnimatePresence>
          {battleLog.length > 0 && (
            <motion.div
              className={styles.battleLog}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <h2 className={styles.logTitle}>⚔️ Battle Result</h2>

              {lastEntry?.winner && (
                <div className={`${styles.winner} ${lastEntry.winner === attacker?.name ? styles.winnerAtk : styles.winnerDef}`}>
                  <span className={styles.winnerLabel}>🏆 Winner</span>
                  <span className={styles.winnerName}>{lastEntry.winner.replace(/-/g, ' ')}</span>
                </div>
              )}

              {odds && (
                <p className={styles.odds}>
                  <span style={{ textTransform: 'capitalize' }}>{attacker.name.replace(/-/g, ' ')}</span> wins <strong>{(odds.p * 100).toFixed(1)}%</strong> of {odds.n} battles
                  {' '}(95% CI {(odds.lo * 100).toFixed(1)}–{(odds.hi * 100).toFixed(1)}%)
                  {odds.draws > 0 && `, ${odds.draws} draws`}
                </p>
              )}

              <div className={styles.logEntries}>
                {battleLog.filter(e => !e.winner).map((entry, i) => (
                  <motion.div
                    key={i}
                    className={styles.logEntry}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.02 }}
                  >
                    <span className={styles.logRound}>R{entry.round}</span>
                    <span className={styles.logActor} style={{ color: entry.actor === attacker?.name ? '#ff3b3b' : '#4fc3f7' }}>
                      {entry.actor.replace(/-/g, ' ')}
                    </span>
                    <span className={styles.logDamage}>
                      dealt <strong>{entry.damage}</strong> dmg
                      {entry.mult > 1 && <span style={{ color: '#ff3b3b' }}> ({entry.mult}×)</span>}
                      {entry.mult < 1 && entry.mult > 0 && <span style={{ color: '#22c55e' }}> ({entry.mult}×)</span>}
                      {entry.crit && <span style={{ color: '#ffd700' }}> crit</span>}
                    </span>
                    <div className={styles.hpBar}>
                      <div className={styles.hpFill} style={{ width: `${(entry.targetHp / entry.targetMax) * 100}%`, background: entry.targetHp / entry.targetMax > 0.5 ? '#22c55e' : entry.targetHp / entry.targetMax > 0.2 ? '#ffd700' : '#ff3b3b' }} />
                    </div>
                    <span className={styles.hpNum}>{entry.targetHp}</span>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
