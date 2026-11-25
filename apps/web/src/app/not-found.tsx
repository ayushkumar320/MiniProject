import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="text-sm font-medium text-primary">404</p>
        <h1 className="mt-1 text-2xl font-semibold">Page not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">It may have moved, or you may not have access.</p>
        <Link href="/" className={buttonVariants({ className: "mt-5" })}>Go home</Link>
      </div>
    </main>
  );
}
