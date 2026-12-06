interface HighlightQuoteProps {
  text: string
  quotes: string[]
}

export function HighlightQuote({ text, quotes }: HighlightQuoteProps) {
  const cleanQuotes = quotes.filter((q) => q && q.trim().length >= 3)
  if (cleanQuotes.length === 0) {
    return <span>{text}</span>
  }

  const lower = text.toLocaleLowerCase('tr-TR')
  let bestStart = -1
  let bestLen = 0
  for (const q of cleanQuotes) {
    const idx = lower.indexOf(q.trim().toLocaleLowerCase('tr-TR'))
    if (idx !== -1 && (bestStart === -1 || idx < bestStart)) {
      bestStart = idx
      bestLen = q.trim().length
    }
  }

  if (bestStart === -1) {
    return <span>{text}</span>
  }

  return (
    <span>
      {text.slice(0, bestStart)}
      <mark className="rounded bg-amber-100/90 px-1 py-0.5 text-slate-900 dark:bg-amber-500/25 dark:text-amber-100">
        {text.slice(bestStart, bestStart + bestLen)}
      </mark>
      {text.slice(bestStart + bestLen)}
    </span>
  )
}
