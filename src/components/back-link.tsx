import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="mb-6 inline-flex min-h-11 items-center gap-1.5 rounded-sm font-semibold text-primary underline underline-offset-4 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden"
    >
      <ArrowLeft aria-hidden className="size-4 shrink-0 rtl:-scale-x-100" />
      <span>{children}</span>
    </Link>
  );
}
