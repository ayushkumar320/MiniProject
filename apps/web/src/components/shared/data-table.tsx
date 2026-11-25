import Link from "next/link";
import { cn } from "@/lib/utils";

export type Column = { key: string; header: string; className?: string; numeric?: boolean };
export type Row = { id: string; href?: string; cells: Record<string, React.ReactNode> };

/**
 * Semantic table that becomes labelled cards in narrow containers (container query, see globals.css).
 * The first column is the row header. Wide tables scroll inside a focusable region.
 */
export function DataTable({ caption, columns, rows, empty }: { caption: string; columns: Column[]; rows: Row[]; empty?: React.ReactNode }) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  return (
    <div className="data-table-wrap rounded-2xl border bg-card" tabIndex={0} role="region" aria-label={caption}>
      <table className="data-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn(c.numeric && "text-right", c.className)}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {columns.map((c, i) => {
                const content = r.cells[c.key] ?? "—";
                if (i === 0)
                  return (
                    <th key={c.key} scope="row" className={c.className}>
                      {r.href ? <Link href={r.href} className="font-medium text-foreground hover:text-primary hover:underline">{content}</Link> : content}
                    </th>
                  );
                return (
                  <td key={c.key} data-label={c.header} className={cn(c.numeric && "text-right tabular-nums", c.className)}>
                    {content}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
