import React, { useMemo, useState } from 'react'
import { useQuery } from 'react-query'
import { motion } from 'framer-motion'
import { TYPE_COLORS } from '@utils/pokeapi'
import styles from './MovesDex.module.css'

const CATEGORIES = ['all', 'physical', 'special', 'status']
const TYPES = ['all', ...Object.keys(TYPE_COLORS).filter(t => t !== 'unknown' && t !== 'shadow')]
const COLUMNS = [
  { key: 'name', label: 'Move' },
  { key: 'type', label: 'Type' },
  { key: 'category', label: 'Cat.' },
  { key: 'power', label: 'Power', num: true },
  { key: 'accuracy', label: 'Acc.', num: true },
  { key: 'pp', label: 'PP', num: true },
  { key: 'generation', label: 'Gen', num: true },
]
const PAGE = 80

// built by research/pokestudy/export.py from PokeAPI's moves.csv
async function fetchMoves() {
  const res = await fetch(`${import.meta.env.BASE_URL}data/moves.json`)
  if (!res.ok) throw new Error('could not load moves')
  const { fields, rows } = await res.json()
  return rows.map(r => Object.fromEntries(fields.map((f, i) => [f, r[i]])))
}

export default function MovesDex() {
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState({ key: 'name', dir: 1 })
  const [shown, setShown] = useState(PAGE)
  const { data: moves, isLoading, isError } = useQuery(['moves'], fetchMoves, { staleTime: Infinity })

  const rows = useMemo(() => {
    if (!moves) return []
    const q = search.trim().toLowerCase().replace(/\s+/g, '-')
    const out = moves.filter(m =>
      (!q || m.name.includes(q)) &&
      (type === 'all' || m.type === type) &&
      (category === 'all' || m.category === category))
    const { key, dir } = sort
    // nulls (status moves have no power, some moves never miss) always go last
    return out.sort((a, b) => {
      if (a[key] == null) return 1
      if (b[key] == null) return -1
      return a[key] < b[key] ? -dir : a[key] > b[key] ? dir : 0
    })
  }, [moves, search, type, category, sort])

  function toggleSort(key, num) {
    setSort(s => (s.key === key ? { key, dir: -s.dir } : { key, dir: num ? -1 : 1 }))
  }

  return (
    <div className={styles.page}>
      <div className="container">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className={styles.title}>Move Dex</h1>
          <p className={styles.subtitle}>{moves ? `${moves.length} moves` : 'All moves'}, sortable by any column</p>
        </motion.div>

        <div className={styles.filters}>
          <input
            type="text"
            placeholder="Search moves…"
            value={search}
            onChange={e => { setSearch(e.target.value); setShown(PAGE) }}
            className={styles.search}
          />
          <select value={type} onChange={e => { setType(e.target.value); setShown(PAGE) }} className={styles.select}>
            {TYPES.map(t => <option key={t} value={t}>{t === 'all' ? 'All types' : t}</option>)}
          </select>
          <div className={styles.cats}>
            {CATEGORIES.map(c => (
              <button key={c} className={c === category ? styles.catOn : styles.cat}
                onClick={() => { setCategory(c); setShown(PAGE) }}>
                {c}
              </button>
            ))}
          </div>
        </div>

        {isLoading && <p className={styles.muted}>Loading moves…</p>}
        {isError && <p className={styles.muted}>Couldn't load moves.</p>}

        {moves && (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    {COLUMNS.map(c => (
                      <th key={c.key} onClick={() => toggleSort(c.key, c.num)} className={c.num ? styles.num : ''}>
                        {c.label}{sort.key === c.key ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, shown).map(m => (
                    <tr key={m.id}>
                      <td className={styles.name}>{m.name.replace(/-/g, ' ')}</td>
                      <td>
                        <span className="type-badge" style={{ background: TYPE_COLORS[m.type], fontSize: 10, padding: '2px 8px' }}>{m.type}</span>
                      </td>
                      <td className={styles.cat2}>{m.category}</td>
                      <td className={styles.num}>{m.power ?? '—'}</td>
                      <td className={styles.num}>{m.accuracy ?? '—'}</td>
                      <td className={styles.num}>{m.pp ?? '—'}</td>
                      <td className={styles.num}>{m.generation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={styles.muted}>
              Showing {Math.min(shown, rows.length)} of {rows.length}
              {shown < rows.length && (
                <button className={styles.more} onClick={() => setShown(s => s + PAGE)}>Show more</button>
              )}
            </p>
          </>
        )}
      </div>
    </div>
  )
}
