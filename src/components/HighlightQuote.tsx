import { Text } from '@astryxdesign/core/Text';
import type { AspectItem } from '../types/kds';

interface HighlightQuoteProps {
  text: string;
  aspects: AspectItem[];
}

interface TextSegment {
  text: string;
  sentiment: 'negative' | 'positive' | 'neutral' | null;
}

export function HighlightQuote({ text, aspects }: HighlightQuoteProps) {
  const quotes = aspects
    .map((a) => ({ quote: a.rationale_quote?.trim(), sentiment: a.sentiment }))
    .filter((q): q is { quote: string; sentiment: AspectItem['sentiment'] } =>
      Boolean(q.quote && q.quote.length > 1),
    );

  if (quotes.length === 0) {
    return <Text as="p">{text}</Text>;
  }

  const lower = text.toLocaleLowerCase('tr-TR');
  const ranges: Array<{
    start: number;
    end: number;
    sentiment: AspectItem['sentiment'];
  }> = [];

  for (const { quote, sentiment } of quotes) {
    let idx = text.indexOf(quote);
    if (idx === -1) {
      idx = lower.indexOf(quote.toLocaleLowerCase('tr-TR'));
    }
    if (idx !== -1) {
      ranges.push({ start: idx, end: idx + quote.length, sentiment });
    }
  }

  if (ranges.length === 0) {
    return <Text as="p">{text}</Text>;
  }

  ranges.sort((a, b) => a.start - b.start || b.end - a.end);

  const merged: typeof ranges = [];
  for (const r of ranges) {
    const prev = merged[merged.length - 1];
    if (!prev || r.start >= prev.end) {
      merged.push({ ...r });
    } else if (r.end > prev.end) {
      prev.end = r.end;
      if (r.sentiment === 'negative') prev.sentiment = 'negative';
    }
  }

  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const r of merged) {
    if (r.start > cursor) {
      segments.push({ text: text.slice(cursor, r.start), sentiment: null });
    }
    segments.push({ text: text.slice(r.start, r.end), sentiment: r.sentiment });
    cursor = r.end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), sentiment: null });
  }

  return (
    <Text as="p" color="secondary">
      {segments.map((seg, i) => {
        if (!seg.sentiment) {
          return (
            <Text key={i} as="span" color="secondary">
              {seg.text}
            </Text>
          );
        }
        return (
          <Text key={i} as="span" weight="semibold" color="primary">
            “{seg.text}”
          </Text>
        );
      })}
    </Text>
  );
}
