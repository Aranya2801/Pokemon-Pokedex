import React, { useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, ErrorBar, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import insights from '../data/insights.json'
import styles from './Research.module.css'

const BLUE = '#338ced'
const ORANGE = '#e76624'
const AXIS = { fill: '#9c9c9c', fontSize: 11 }
const TIP = { contentStyle: { background: '#13131f', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 12 } }

const FEATURE_ORDER = ['stats', 'stats+body', 'shape', 'color', 'sprite (color+shape)', 'all']
const REPO = 'https://github.com/Aranya2801/Pokemon-Pokedex/tree/main/research'

function leakageData(model) {
  return FEATURE_ORDER.map(f => {
    const get = split => insights.typePrediction.find(r => r.features === f && r.model === model && r.split === split)
    const r = get('random'), g = get('family')
    return { features: f, random: r.macro_f1, family: g.macro_f1, randomSd: r.macro_f1_sd, familySd: g.macro_f1_sd }
  })
}

function powerData() {
  const a = insights.powerCreep['fully evolved, non-legendary'].bst.by_gen
  const b = insights.powerCreep['fully evolved, excl. UB + paradox'].bst.by_gen
  return a.map((g, i) => ({ gen: `Gen ${g.generation}`, all: g.median, strict: b[i].median }))
}

export default function Research() {
  const [model, setModel] = useState('forest')
  const leak = leakageData(model)
  const majority = insights.typePrediction.find(r => r.model === 'majority' && r.split === 'family')
  const tests = insights.powerCreep['fully evolved, non-legendary'].bst.tests
  const strict = insights.powerCreep['fully evolved, excl. UB + paradox'].bst.tests
  const legend = insights.powerCreep['legendary + mythical'].bst.tests
  const perType = [...insights.perTypeF1].sort((a, b) => b['stats+body / forest'] - a['stats+body / forest'])

  return (
    <div className={styles.page}>
      <div className="container">
        <h1 className={styles.title}>Research notes</h1>
        <p className={styles.lede}>
          The Pokédex data turned out to be a decent small dataset for a couple of questions I was curious about.
          Full write-up, code and raw numbers are in <a href={REPO}>research/</a>; everything below is generated
          from those results.
        </p>

        <section className={styles.section}>
          <h2>1. Can you guess a Pokémon's type from its stats or its sprite?</h2>
          <p>
            1025 species, 18 primary types. Models were scored with 5-fold CV twice: once with a normal random split
            and once keeping every evolution family in the same fold. With random splits, Charmeleon is in
            the test set while Charmander and Charizard are in training, which makes things look easier than they are.
          </p>
          <div className={styles.toggle}>
            {['forest', 'logreg'].map(m => (
              <button key={m} className={m === model ? styles.on : ''} onClick={() => setModel(m)}>
                {m === 'forest' ? 'Random forest' : 'Logistic regression'}
              </button>
            ))}
          </div>
          <div className={styles.chart}>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={leak} margin={{ top: 10, right: 10, left: 0, bottom: 10 }} barGap={2}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="features" tick={AXIS} interval={0} />
                <YAxis tick={AXIS} domain={[0, 0.35]} ticks={[0, 0.1, 0.2, 0.3]} label={{ value: 'macro-F1', angle: -90, position: 'insideLeft', fill: '#9c9c9c', fontSize: 11 }} />
                <Tooltip {...TIP} formatter={v => v.toFixed(3)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="random" name="random split" fill={BLUE} radius={[4, 4, 0, 0]}>
                  <ErrorBar dataKey="randomSd" stroke="#9c9c9c" width={3} />
                </Bar>
                <Bar dataKey="family" name="family split" fill={ORANGE} radius={[4, 4, 0, 0]}>
                  <ErrorBar dataKey="familySd" stroke="#9c9c9c" width={3} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className={styles.findings}>
            <li>Everything beats the majority-class baseline (macro-F1 {majority.macro_f1.toFixed(3)}), but nothing is close to solving it.</li>
            <li>Sprite colour is the most useful single signal. Silhouette shape on its own is nearly useless.</li>
            <li>The random split overstates stat-based models the most. Evolutions share a stat spread, so the model partly memorises families.</li>
          </ul>

          <h3>Which types are actually predictable from stats?</h3>
          <div className={styles.table}>
            <table>
              <thead><tr><th>type</th><th>stats + body</th><th>sprite</th><th>all features</th></tr></thead>
              <tbody>
                {perType.map(r => (
                  <tr key={r.type}>
                    <td>{r.type}</td>
                    <td>{r['stats+body / forest'].toFixed(2)}</td>
                    <td>{r['sprite (color+shape) / forest'].toFixed(2)}</td>
                    <td>{r['all / forest'].toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.small}>F1 per primary type on held-out families. Fighting, Bug and Normal have recognisable stat spreads; Fire, Grass and Water are easy from colour.</p>
        </section>

        <section className={styles.section}>
          <h2>2. Is there power creep?</h2>
          <p>
            Raw BST by generation is noisy because some gens have far more legendaries or baby Pokémon. Looking only at
            fully evolved, non-legendary species, BST rises by about {tests.ols_slope_per_gen.toFixed(1)} points per
            generation (Spearman ρ = {tests.spearman_rho.toFixed(2)}). PokeAPI doesn't flag Ultra Beasts and Paradox
            Pokémon as legendary, though, and they sit at 570–590. Dropping them roughly halves the trend
            ({strict.ols_slope_per_gen.toFixed(1)}/gen, ρ = {strict.spearman_rho.toFixed(2)}), but it doesn't go away.
            Legendaries go the other way ({legend.ols_slope_per_gen.toFixed(1)}/gen).
          </p>
          <div className={styles.chart}>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={powerData()} margin={{ top: 10, right: 10, left: 0, bottom: 10 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="gen" tick={AXIS} />
                <YAxis tick={AXIS} domain={[450, 530]} label={{ value: 'median BST', angle: -90, position: 'insideLeft', fill: '#9c9c9c', fontSize: 11 }} />
                <Tooltip {...TIP} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line dataKey="all" name="fully evolved, non-legendary" stroke={BLUE} strokeWidth={2} dot={{ r: 4 }} />
                <Line dataKey="strict" name="…excl. Ultra Beasts & Paradox" stroke={ORANGE} strokeWidth={2} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  )
}
