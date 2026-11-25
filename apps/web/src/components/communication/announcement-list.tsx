import { Megaphone } from "lucide-react";
import { deleteAnnouncement } from "@/actions/communication";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { EmptyState } from "@/components/shared/empty-state";
import { fmtDateTime } from "@/lib/format";

type Item = {
  id: string; title: string; body: string; createdAt: Date; authorId: string;
  author: { name: string }; class: { name: string; section: string } | null; subject: { code: string } | null;
};

export function AnnouncementList({ items, canDeleteFor }: { items: Item[]; canDeleteFor?: string | "all" }) {
  if (items.length === 0) return <EmptyState icon={Megaphone} title="No announcements yet" />;
  return (
    <ul className="space-y-3">
      {items.map((a) => (
        <li key={a.id}>
          <article className="rounded-2xl border bg-card p-4 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold">{a.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {a.author.name} · {a.class ? `${a.class.name} ${a.class.section}${a.subject ? ` · ${a.subject.code}` : ""}` : "Everyone"} · {fmtDateTime(a.createdAt)}
                </p>
              </div>
              {(canDeleteFor === "all" || canDeleteFor === a.authorId) && (
                <ConfirmAction action={deleteAnnouncement.bind(null, a.id)} variant="ghost" destructive label="Delete"
                  title="Delete this announcement?" confirmLabel="Delete" success="Deleted" description="Students will no longer see it." />
              )}
            </div>
            <p className="mt-2 text-sm whitespace-pre-line">{a.body}</p>
          </article>
        </li>
      ))}
    </ul>
  );
}
