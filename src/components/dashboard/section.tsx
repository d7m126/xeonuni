import { cn } from "@/lib/utils";

/** A dashboard block with its heading. */
export function Section({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  // Deliberately not a named region: the headings are enough to move between blocks.
  return (
    <section className={cn("min-w-0", className)}>
      <h2 className="text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}
