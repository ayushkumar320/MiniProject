"use client";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { SendHorizontal } from "lucide-react";
import { toast } from "sonner";
import { announcementSchema, messageSchema, startConversationSchema } from "@stc/core";
import { createAnnouncement, sendMessage, startConversation } from "@/actions/communication";
import { applyServerErrors, SelectField, TextAreaField, TextField } from "@/components/forms/field";
import { Button } from "@/components/ui/button";

export function AnnouncementForm({ classes }: { classes?: { value: string; label: string }[] }) {
  const router = useRouter();
  const form = useForm({ resolver: zodResolver(announcementSchema), defaultValues: { teachingAssignmentId: "", title: "", body: "" } });
  const onSubmit = form.handleSubmit(async (v) => {
    const r = await createAnnouncement(v);
    if (!r.ok) return void (toast.error(r.error), applyServerErrors(form, r.fieldErrors));
    toast.success("Announcement published");
    form.reset();
    router.refresh();
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {classes && <SelectField form={form} name="teachingAssignmentId" label="Class" options={classes} placeholder="Choose a class" />}
      <TextField form={form} name="title" label="Title" />
      <TextAreaField form={form} name="body" label="Message" rows={4} />
      <Button type="submit" className="h-10 w-fit" disabled={form.formState.isSubmitting}>Publish</Button>
    </form>
  );
}

export function ReplyForm({ conversationId }: { conversationId: string }) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const form = useForm({ resolver: zodResolver(messageSchema), defaultValues: { conversationId, body: "" } });
  const onSubmit = form.handleSubmit(async (v) => {
    const r = await sendMessage(v);
    if (!r.ok) return void toast.error(r.error);
    form.reset({ conversationId, body: "" });
    router.refresh();
  });
  return (
    <form ref={ref} onSubmit={onSubmit} noValidate className="flex items-end gap-2">
      <label htmlFor="reply" className="sr-only">Message</label>
      <textarea
        id="reply" rows={1} placeholder="Write a message…  (Enter to send, Shift+Enter for a new line)" enterKeyHint="send"
        className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ref.current?.requestSubmit(); }
        }}
        {...form.register("body")}
      />
      <Button type="submit" size="icon" className="size-11 rounded-xl" disabled={form.formState.isSubmitting} aria-label="Send">
        <SendHorizontal />
      </Button>
    </form>
  );
}

export function NewConversationForm({ people, label }: { people: { value: string; label: string }[]; label: string }) {
  const form = useForm({ resolver: zodResolver(startConversationSchema), defaultValues: { otherUserId: "", body: "" } });
  const onSubmit = form.handleSubmit(async (v) => {
    const r = await startConversation(v); // redirects on success
    if (r && !r.ok) return void (toast.error(r.error), applyServerErrors(form, r.fieldErrors));
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-3">
      <SelectField form={form} name="otherUserId" label={label} options={people} placeholder="Choose…" />
      <TextAreaField form={form} name="body" label="Message" rows={3} />
      <Button type="submit" className="h-10 w-fit" disabled={form.formState.isSubmitting}>Send</Button>
    </form>
  );
}
