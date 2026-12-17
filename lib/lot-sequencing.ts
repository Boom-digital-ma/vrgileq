export type PriceTier = 'high' | 'middle' | 'low'

export interface SequenceableLot {
  id?: string
  lot_number: number | null
  title: string
  start_price?: number | string | null
  current_price?: number | string | null
  metadata?: Record<string, any> | null
  retail_price?: number | null
  tier?: PriceTier
  [key: string]: any
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'our', 'all',
  'set', 'pack', 'kit', 'piece', 'pieces', 'pcs', 'count', 'ct', 'new', 'box',
  'open', 'item', 'lot', 'inch', 'inches', 'ft', 'feet', 'oz', 'lb', 'lbs',
  'gal', 'gallon', 'qt', 'ml', 'mm', 'cm', 'size', 'color', 'black', 'white',
  'gray', 'grey', 'blue', 'red', 'green', 'silver', 'brown', 'clear', 'pro',
  'plus', 'ultra', 'super', 'heavy', 'duty', 'home', 'depot', 'brand', 'model',
  'series', 'edition', 'style', 'grade', 'multi', 'use', 'indoor', 'outdoor',
])

export function parsePriceValue(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0
  if (typeof raw !== 'string') return 0
  const cleaned = raw.replace(/[^0-9.-]/g, '')
  const parsed = Number.parseFloat(cleaned)
  return Number.isFinite(parsed) ? parsed : 0
}

export function extractRetailPrice(lot: SequenceableLot): number {
  if (typeof lot.retail_price === 'number' && lot.retail_price > 0) {
    return lot.retail_price
  }

  const meta = lot.metadata || {}
  const candidateKeys = [
    'Retail Price',
    'retail_price',
    'Retail',
    'retail',
    'MSRP',
    'msrp',
    'Estimated Retail',
    'estimated_retail',
    'List Price',
    'list_price',
    'Unit Retail',
    'unit_retail',
  ]

  for (const key of candidateKeys) {
    if (meta[key] !== undefined && meta[key] !== null && meta[key] !== '') {
      const val = parsePriceValue(meta[key])
      if (val > 0) return val
    }
  }

  // Case-insensitive fallback over metadata keys containing "retail" or "msrp"
  for (const [k, v] of Object.entries(meta)) {
    const lower = k.toLowerCase()
    if ((lower.includes('retail') || lower.includes('msrp')) && v != null && v !== '') {
      const val = parsePriceValue(v)
      if (val > 0) return val
    }
  }

  const fallback = parsePriceValue(lot.start_price) || parsePriceValue(lot.current_price)
  return fallback > 0 ? fallback : 0
}

export function extractTitleTokens(title: string): string[] {
  return (title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !/^\d+$/.test(tok) && !STOPWORDS.has(tok))
}

export function titleSimilarity(titleA: string, titleB: string): number {
  const a = (titleA || '').trim().toLowerCase()
  const b = (titleB || '').trim().toLowerCase()
  if (!a || !b) return 0
  if (a === b) return 1

  const tokensA = extractTitleTokens(a)
  const tokensB = extractTitleTokens(b)
  if (tokensA.length === 0 || tokensB.length === 0) return 0

  const setA = new Set(tokensA)
  const setB = new Set(tokensB)

  let intersection = 0
  for (const tok of setA) {
    if (setB.has(tok)) intersection++
  }

  const union = setA.size + setB.size - intersection
  const jaccard = union > 0 ? intersection / union : 0

  // Extra penalty if the primary noun (last meaningful token) or first keyword matches
  const firstMatch = tokensA[0] === tokensB[0] ? 0.25 : 0
  const lastMatch =
    tokensA[tokensA.length - 1] === tokensB[tokensB.length - 1] ? 0.25 : 0

  return Math.min(1, jaccard + firstMatch + lastMatch)
}

export function annotatePriceTiers<T extends SequenceableLot>(lots: T[]): (T & { retail_price: number; tier: PriceTier })[] {
  if (lots.length === 0) return []

  const enriched = lots.map((lot) => ({
    ...lot,
    retail_price: extractRetailPrice(lot),
  }))

  const sortedPrices = [...enriched]
    .map((l) => l.retail_price)
    .sort((a, b) => b - a)

  const highCutIndex = Math.max(0, Math.floor(sortedPrices.length / 3) - 1)
  const midCutIndex = Math.max(0, Math.floor((sortedPrices.length * 2) / 3) - 1)
  const highCutoff = sortedPrices[highCutIndex] ?? 0
  const lowCutoff = sortedPrices[midCutIndex] ?? 0

  return enriched.map((lot) => {
    let tier: PriceTier = 'middle'
    if (lot.retail_price >= highCutoff && highCutoff > lowCutoff) {
      tier = 'high'
    } else if (lot.retail_price <= lowCutoff && highCutoff > lowCutoff) {
      tier = 'low'
    }
    return { ...lot, tier }
  })
}

/**
 * Smart Mix algorithm:
 * 1. Splits lots into 3 balanced Retail Price tiers: High (top 33%), Middle (33%), Low (33%).
 * 2. Interleaves tiers in a steady High -> Middle -> Low rhythm across the catalog & closing windows.
 * 3. At each slot, selects the candidate from the target tier with the LOWEST title similarity
 *    to the last `windowSize` already-placed lots (preventing similar products from sitting next to each other).
 */
export function smartMixLots<T extends SequenceableLot>(
  lots: T[],
  windowSize = 4
): (T & { retail_price: number; tier: PriceTier })[] {
  if (lots.length <= 1) return annotatePriceTiers(lots)

  const withPrice = lots.map((lot, idx) => ({
    lot,
    idx,
    retail_price: extractRetailPrice(lot),
  }))

  // Sort descending by retail price (tie-break deterministically by lot_number / index)
  const sorted = [...withPrice].sort((a, b) => {
    if (b.retail_price !== a.retail_price) return b.retail_price - a.retail_price
    return (Number(a.lot.lot_number) || a.idx) - (Number(b.lot.lot_number) || b.idx)
  })

  const n = sorted.length
  const highEnd = Math.ceil(n / 3)
  const midEnd = Math.ceil((n * 2) / 3)

  const buckets: Record<PriceTier, (T & { retail_price: number; tier: PriceTier })[]> = {
    high: sorted.slice(0, highEnd).map((e) => ({ ...e.lot, retail_price: e.retail_price, tier: 'high' })),
    middle: sorted.slice(highEnd, midEnd).map((e) => ({ ...e.lot, retail_price: e.retail_price, tier: 'middle' })),
    low: sorted.slice(midEnd).map((e) => ({ ...e.lot, retail_price: e.retail_price, tier: 'low' })),
  }

  const pattern: PriceTier[] = ['high', 'middle', 'low']
  const neighborWeights = [1.0, 0.65, 0.4, 0.25, 0.15]
  const result: (T & { retail_price: number; tier: PriceTier })[] = []

  const totalRemaining = () => buckets.high.length + buckets.middle.length + buckets.low.length

  let step = 0
  while (totalRemaining() > 0) {
    // Pick target tier following High -> Middle -> Low, falling back to non-empty tiers
    let chosenTier: PriceTier | null = null
    for (let offset = 0; offset < 3; offset++) {
      const candidateTier = pattern[(step + offset) % 3]
      if (buckets[candidateTier].length > 0) {
        chosenTier = candidateTier
        break
      }
    }
    if (!chosenTier) break

    const pool = buckets[chosenTier]
    const recent = result.slice(-windowSize)

    let bestIdx = 0
    let bestScore = Number.POSITIVE_INFINITY

    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[i]
      let penalty = 0

      for (let r = 0; r < recent.length; r++) {
        const distFromEnd = recent.length - 1 - r
        const weight = neighborWeights[distFromEnd] ?? 0.1
        const sim = titleSimilarity(candidate.title, recent[r].title)
        penalty += sim * weight
      }

      if (penalty < bestScore) {
        bestScore = penalty
        bestIdx = i
        if (penalty === 0) break // Perfect zero-overlap match found early
      }
    }

    const [picked] = pool.splice(bestIdx, 1)
    result.push(picked)
    step++
  }

  return result
}

export function countAdjacentSimilarities(lots: SequenceableLot[], threshold = 0.4): number {
  let conflicts = 0
  for (let i = 1; i < lots.length; i++) {
    if (titleSimilarity(lots[i - 1].title, lots[i].title) >= threshold) {
      conflicts++
    }
  }
  return conflicts
}
