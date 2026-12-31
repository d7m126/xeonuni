import { UserText } from "@/components/user-text";

/**
 * Keeps a person's words in their own direction inside a translated sentence, for a {placeholder}
 * in t.rich. next-intl renders an element there, but its types only allow text and tag functions.
 */
export function isolated(text: string) {
  // The key is for the list that t.rich returns.
  return (<UserText key="text">{text}</UserText>) as unknown as string;
}
