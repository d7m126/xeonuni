import type messages from "../../messages/en.json";
import type { routing } from "./routing";

// Makes TypeScript reject text keys and languages that do not exist.
declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
