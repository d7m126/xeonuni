// Plain Node cannot load next-intl's navigation (it imports "next/navigation"), so render tests
// get a bare <a> instead. Real addresses, with their language, are checked in the browser tests.
// Import this before any component that uses "@/i18n/navigation".
import { createElement, type ComponentProps } from "react";

const id = require.resolve("../../src/i18n/navigation");
require.cache[id] = {
  id,
  filename: id,
  loaded: true,
  children: [], // Playwright walks these to find what each test file depends on.
  exports: { Link: (props: ComponentProps<"a">) => createElement("a", props) },
} as unknown as NodeJS.Module;
