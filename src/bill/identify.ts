export const sceOnly =
  'We currently support Southern California Edison only. More utilities are coming soon.'

export type BillCheck = 'sce' | 'other-utility' | 'not-a-bill' | 'unreadable'

// Phrases SCE prints on its bills, from its published bill guides.
const sceMarkers = [
  /\byour rate:/i,
  /\bdetails of your (?:new|tracked) charges\b/i,
  /\byour past and current electricity usage\b/i,
  /\bbilling period:/i,
  /\bservice a(?:ccount|ddress)\b/i,
  /\bbase services charge\b/i,
  /\bamount due\b/i,
  /\benergy[- ](?:summer|winter)\b/i,
  /\bsce\.com\b/i,
]
const statement =
  /\b(?:billing period|bill period|service address|amount due|total due|total amount due|meter reading|electric(?:ity)? (?:bill|service))\b/gi

/** Decides whether the text of a document is an SCE electricity bill. */
export function identifyBill(text: string): BillCheck {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length < 60) return 'unreadable'
  const namesSce = /\bsouthern california edison\b|\(SCE\)/i.test(clean)
  const measuresPower = /\bk\s?w\s?h\b/i.test(clean)
  // One phrase can appear in any letter, so a bill needs several of them.
  if (
    namesSce &&
    measuresPower &&
    sceMarkers.filter((marker) => marker.test(clean)).length >= 2
  )
    return 'sce'
  const phrases = new Set(
    [...clean.matchAll(statement)].map((match) => match[0].toLowerCase()),
  )
  return !namesSce && measuresPower && phrases.size >= 2
    ? 'other-utility'
    : 'not-a-bill'
}

/** Checks the utility name returned by the photo reader. */
export function isSceProvider(provider = '') {
  return /\bsouthern california edison\b|\bSCE\b/i.test(provider)
}

export const billProblems: Record<Exclude<BillCheck, 'sce'>, string> = {
  'other-utility': sceOnly,
  'not-a-bill':
    'This doesn’t look like an electricity bill. Choose your SCE bill as a PDF or photo.',
  unreadable: 'We couldn’t read this bill. Try the PDF from sce.com.',
}
