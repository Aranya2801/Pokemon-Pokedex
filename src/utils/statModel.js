import model from '../data/statModel.json'

// Multinomial logistic regression exported from research/pokestudy/export.py.
// Features have to be built exactly like pokestudy/features.py does.
const STATS = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed']

export function featureVector(pokemon) {
  const base = Object.fromEntries(pokemon.stats.map(s => [s.stat.name, s.base_stat]))
  const bst = STATS.reduce((sum, s) => sum + base[s], 0)
  const h = Math.max(pokemon.height / 10, 0.1) // API gives decimetres / hectograms
  const w = Math.max(pokemon.weight / 10, 0.1)
  return [
    ...STATS.map(s => base[s] / bst),
    bst,
    Math.log(h),
    Math.log(w),
    Math.log(w / h ** 3),
  ]
}

export function predictTypes(pokemon, k = 3) {
  const x = featureVector(pokemon).map((v, i) => (v - model.mean[i]) / model.scale[i])
  const logits = model.coef.map((row, c) => row.reduce((s, wi, i) => s + wi * x[i], model.intercept[c]))
  const max = Math.max(...logits)
  const exp = logits.map(l => Math.exp(l - max))
  const z = exp.reduce((a, b) => a + b, 0)
  return model.classes
    .map((type, i) => ({ type, p: exp[i] / z }))
    .sort((a, b) => b.p - a.p)
    .slice(0, k)
}
