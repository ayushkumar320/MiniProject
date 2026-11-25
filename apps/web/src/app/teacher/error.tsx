"use client";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-2xl border bg-card px-6 py-14 text-center">
      <TriangleAlert className="mb-3 size-8 text-warning" aria-hidden="true" />
      <h1 className="text-lg font-semibold">This page couldn't load</h1>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">Something went wrong on our side. Your data is safe — try again.</p>
      <Button className="mt-4" onClick={reset}>Try again</Button>
    </div>
  );
}
