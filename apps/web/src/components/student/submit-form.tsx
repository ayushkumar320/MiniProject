"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { submitAssignment } from "@/actions/teaching";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SubmitForm({ assignmentId, accept, resubmit }: { assignmentId: string; accept: string; resubmit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <form
      method="post"
      encType="multipart/form-data"
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        const file = fd.get("file");
        if (file instanceof File && file.size > 10 * 1024 * 1024) return setError("File is larger than 10 MB.");
        start(async () => {
          const r = await submitAssignment(fd);
          if (!r.ok) return void (setError(r.error), toast.error(r.error));
          setError(undefined);
          toast.success(r.message ?? "Submitted");
          form.reset();
          router.refresh();
        });
      }}
    >
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <label className="grid gap-1.5 text-sm font-medium">
        {resubmit ? "Replace your file" : "Your file"}
        <Input name="file" type="file" accept={accept} required className="h-auto py-2" aria-describedby="file-hint" />
        <span id="file-hint" className="text-xs font-normal text-muted-foreground">PDF, Word, PowerPoint, text, ZIP or image · max 10 MB</span>
      </label>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" className="h-11 w-full sm:w-auto" disabled={pending}>
        <Upload /> {pending ? "Uploading…" : resubmit ? "Resubmit" : "Submit assignment"}
      </Button>
    </form>
  );
}
