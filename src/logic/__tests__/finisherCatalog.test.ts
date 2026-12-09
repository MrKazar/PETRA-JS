import { describe, expect, it } from 'vitest'
import { CATALOG } from '../../data/catalog'
import { FINISHER_ZONE, finisherAnimId, formatItem, itemFromCatalog } from '../../data/finishers'
import { ZONES } from '../../data/muscles'

const cat = (id: string) => CATALOG.find((e) => e.id === id)!

describe('finisher : exercices piochés dans le catalogue', () => {
  it('tout le catalogue donne un exercice de finisher valable, relié à son animation', () => {
    for (const e of CATALOG) {
      const it = itemFromCatalog(e)
      expect(it.name.trim()).not.toBe('')
      expect(it.ex).toBe(e.id)
      expect(finisherAnimId(it)).toBe(e.id)
      if (it.kind !== 'echec') expect(it.value).toBeGreaterThan(0)
    }
  })
  it('garde le format du catalogue et se lit naturellement', () => {
    expect(formatItem(itemFromCatalog(cat('pompes')))).toMatch(/^\d+ pompes$/)
    expect(itemFromCatalog(cat('planche')).kind).toBe('temps')
    expect(itemFromCatalog(cat('dev_couche_barre')).kind).toBe('reps')
  })
  it('chaque type de finisher ouvre une zone qui existe', () => {
    for (const z of Object.values(FINISHER_ZONE)) expect(ZONES.some((x) => x.id === z)).toBe(true)
  })
})
