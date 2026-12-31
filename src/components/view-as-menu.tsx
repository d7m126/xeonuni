"use client";

import { Check, ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { DropdownMenu } from "radix-ui";
import { useId, useTransition } from "react";
import { UserText } from "@/components/user-text";
import { localeInfo } from "@/i18n/routing";
import { viewAs } from "@/lib/view-as";

const roles = ["trainee", "mentor", "admin"] as const;

type Person = { id: string; name: string; role: (typeof roles)[number] };

export function ViewAsMenu({ people, current }: { people: Person[]; current: string }) {
  const t = useTranslations("viewAs");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  const id = useId();
  const noteId = `${id}-note`;
  const name = people.find(({ id }) => id === current)?.name ?? "";

  return (
    <DropdownMenu.Root dir={localeInfo[locale].dir}>
      <DropdownMenu.Trigger
        aria-busy={pending}
        className="flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3.5 text-start text-card-foreground hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden sm:w-72"
      >
        <span className="text-sm text-muted-foreground">{t("label")}</span>
        <span className="min-w-0 font-semibold wrap-anywhere">
          <UserText>{name}</UserText>
        </span>
        <ChevronDown aria-hidden className="ms-auto size-4 shrink-0" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          aria-describedby={noteId}
          sideOffset={6}
          className="z-50 max-h-(--radix-dropdown-menu-content-available-height) w-(--radix-dropdown-menu-trigger-width) overflow-y-auto rounded-lg border bg-card py-1.5 text-card-foreground shadow-lg"
        >
          <DropdownMenu.RadioGroup
            value={current}
            onValueChange={(id) => startTransition(() => viewAs(id, locale))}
          >
            {roles.map((role) => (
              <DropdownMenu.Group key={role} aria-labelledby={`${id}-${role}`}>
                <DropdownMenu.Label
                  id={`${id}-${role}`}
                  className="px-3.5 pt-2 pb-0.5 text-xs text-muted-foreground">
                  {t(`groups.${role}`)}
                </DropdownMenu.Label>
                {people
                  .filter((person) => person.role === role)
                  .map((person) => (
                    // The chosen one has a check mark and bold text, not only its color.
                    <DropdownMenu.RadioItem
                      key={person.id}
                      value={person.id}
                      textValue={person.name}
                      className="flex min-h-11 cursor-pointer items-center gap-2 px-3.5 outline-none data-highlighted:ring-2 data-highlighted:ring-ring data-highlighted:ring-inset data-[state=checked]:bg-secondary data-[state=checked]:font-semibold"
                    >
                      <span className="min-w-0 wrap-anywhere">
                        <UserText>{person.name}</UserText>
                      </span>
                      <DropdownMenu.ItemIndicator className="ms-auto">
                        <Check aria-hidden className="size-4" />
                      </DropdownMenu.ItemIndicator>
                    </DropdownMenu.RadioItem>
                  ))}
              </DropdownMenu.Group>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="my-1.5 border-t" />
          <p id={noteId} className="px-3.5 py-1 text-xs text-muted-foreground">
            {t("note")}
          </p>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
