import { useQuery } from 'react-query'

// The grid used to fire ~1000 /pokemon/:id requests (each with the full
// move list) before showing anything. Now it reads one 57 KB file built by
// research/pokestudy/export.py and only hits PokeAPI on the detail page.

export function expandRow([id, name, types, stats, generation, legendary], statNames) {
  return {
    id,
    name,
    generation,
    legendary: !!legendary,
    types: types.map((t, i) => ({ slot: i + 1, type: { name: t } })),
    stats: stats.map((v, i) => ({ base_stat: v, stat: { name: statNames[i] } })),
  }
}

export async function fetchDexIndex() {
  const res = await fetch(`${import.meta.env.BASE_URL}data/pokedex.json`)
  if (!res.ok) throw new Error(`couldn't load pokedex index (${res.status})`)
  const { rows, stats } = await res.json()
  return rows.map(r => expandRow(r, stats))
}

export function useDexIndex() {
  return useQuery(['dex-index'], fetchDexIndex, { staleTime: Infinity, cacheTime: Infinity })
}

// what we keep in localStorage for teams - the full API object is ~300 KB
export function slimPokemon(p) {
  return {
    id: p.id,
    name: p.name,
    types: p.types.map(t => ({ slot: t.slot, type: { name: t.type.name } })),
    stats: p.stats.map(s => ({ base_stat: s.base_stat, stat: { name: s.stat.name } })),
  }
}

// "6", "charizard", "Mr Mime", "chari" -> best match in the index (or null)
export function findPokemon(index, query) {
  if (!index || !query) return null
  const q = String(query).trim().toLowerCase().replace(/[\s.']+/g, '-').replace(/-+$/, '')
  if (!q) return null
  if (/^\d+$/.test(q)) return index.find(p => p.id === Number(q)) || null
  return index.find(p => p.name === q) || index.find(p => p.name.startsWith(q)) || null
}
