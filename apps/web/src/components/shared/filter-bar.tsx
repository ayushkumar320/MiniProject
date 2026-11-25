import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/forms/native-select";
import { Input } from "@/components/ui/input";

export type FilterField =
  | { type: "search"; name: string; label: string; value?: string; placeholder?: string }
  | { type: "select"; name: string; label: string; value?: string; options: { value: string; label: string }[]; allLabel?: string }
  | { type: "date"; name: string; label: string; value?: string };

/** Plain GET form: works without JavaScript and keeps filters in the URL (shareable, back-button friendly). */
export function FilterBar({ fields, hidden }: { fields: FilterField[]; hidden?: Record<string, string> }) {
  return (
    <form method="get" className="mb-4 grid gap-2 rounded-2xl border bg-card p-3 sm:flex sm:flex-wrap sm:items-end">
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {fields.map((f) => (
        <label key={f.name} className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted-foreground sm:w-auto sm:min-w-44 sm:flex-1">
          {f.label}
          {f.type === "search" ? (
            <span className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input type="search" name={f.name} defaultValue={f.value} placeholder={f.placeholder} className="h-10 pl-8" enterKeyHint="search" />
            </span>
          ) : f.type === "date" ? (
            <Input type="date" name={f.name} defaultValue={f.value} className="h-10" />
          ) : (
            <NativeSelect name={f.name} defaultValue={f.value ?? ""}>
              <option value="">{f.allLabel ?? "All"}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </NativeSelect>
          )}
        </label>
      ))}
      <Button type="submit" variant="secondary" className="h-10 px-4">Apply</Button>
    </form>
  );
}
