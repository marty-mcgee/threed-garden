// A phrase match is a review lead. Never infer a legal effect or date from the title.
export function reviewSignals(title: string) {
  const signals: string[] = []
  if (/\bamend(?:ment|ments|ing|ed|s)?\b/i.test(title)) signals.push('Amendment')
  if (/\bcorrect(?:ion|ions|ing|ed)?\b/i.test(title)) signals.push('Correction')
  if (/\b(?:effective|compliance|applicability|implementation) dates?\b|\b(?:postponement|postponing|delay|extension)\b/i.test(title)) {
    signals.push('Check dates')
  }
  if (/\b(?:withdrawal|withdrawn|rescission|revocation)\b/i.test(title)) signals.push('Check status')
  return signals
}
