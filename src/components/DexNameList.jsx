import React from 'react'
import { useDexIndex } from '@utils/dex'

// one <datalist> per page gives every picker autocomplete for free
export default function DexNameList() {
  const { data } = useDexIndex()
  if (!data) return null
  return (
    <datalist id="dex-names">
      {data.map(p => <option key={p.id} value={p.name} />)}
    </datalist>
  )
}
