import { parseMarkdownLite, type Inline } from "@/lib/coach";

function Inlines({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) => (p.bold ? <strong key={i} className="font-semibold">{p.text}</strong> : <span key={i}>{p.text}</span>))}
    </>
  );
}

/** Renders the safe Markdown subset as React elements (never as HTML). */
export function Markdown({ text }: { text: string }) {
  const blocks = parseMarkdownLite(text);
  return (
    <div className="space-y-2.5">
      {blocks.map((b, i) =>
        b.kind === "h" ? (
          <p key={i} className="pt-1 font-semibold">
            <Inlines parts={b.parts} />
          </p>
        ) : b.kind === "p" ? (
          <p key={i}>
            <Inlines parts={b.parts} />
          </p>
        ) : b.kind === "ul" ? (
          <ul key={i} className="list-disc space-y-1 pl-5 marker:text-muted-foreground">
            {b.items.map((it, j) => (
              <li key={j}>
                <Inlines parts={it} />
              </li>
            ))}
          </ul>
        ) : (
          <ol key={i} className="list-decimal space-y-1 pl-5 marker:text-muted-foreground">
            {b.items.map((it, j) => (
              <li key={j}>
                <Inlines parts={it} />
              </li>
            ))}
          </ol>
        ),
      )}
    </div>
  );
}
