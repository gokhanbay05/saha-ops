import { useMemo } from "react";

interface HighlightQuoteProps {
  text: string;
  quote?: string | null;
}

/** Highlights matching NLP evidence phrase inside a review comment cleanly. */
export function HighlightQuote({ text, quote }: HighlightQuoteProps) {
  const parts = useMemo(() => {
    const cleanQuote = (quote ?? "").trim();
    if (!cleanQuote || cleanQuote.length < 3) return null;
    const lowerText = text.toLocaleLowerCase("tr");
    const lowerQuote = cleanQuote.toLocaleLowerCase("tr");
    const idx = lowerText.indexOf(lowerQuote);
    if (idx === -1) return null;
    return {
      before: text.slice(0, idx),
      match: text.slice(idx, idx + cleanQuote.length),
      after: text.slice(idx + cleanQuote.length),
    };
  }, [text, quote]);

  if (!parts) return <>{text}</>;
  return (
    <>
      {parts.before}
      <mark className="rounded bg-error-primary px-1 py-0.5 font-medium text-error-primary">
        {parts.match}
      </mark>
      {parts.after}
    </>
  );
}
