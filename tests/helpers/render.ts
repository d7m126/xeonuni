// Renders a component to static markup in plain Node, without a browser.
import { NextIntlClientProvider } from "next-intl";
import { createElement, Fragment, type ElementType, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";

// Playwright compiles JSX into its own objects, so turn them into React elements before rendering.
type PwElement = { __pw_type: "jsx"; type: unknown; props: Record<string, unknown>; key?: string };
const wrappers = new Map<unknown, ElementType>();

function toReact(node: unknown): ReactNode {
  if (Array.isArray(node)) return node.map(toReact);
  if (!node || typeof node !== "object" || !("__pw_type" in node)) return node as ReactNode;
  const { type, props, key } = node as PwElement;
  const all = { ...props, key, children: undefined };
  // Written-out siblings are passed one by one, as React does, so it asks no keys of them.
  const children = (Array.isArray(props.children) ? props.children : [props.children]).map(toReact);
  if (typeof type === "string") return createElement(type, all, ...children);
  if (typeof type === "function") {
    if (!wrappers.has(type)) {
      wrappers.set(type, function Wrapper(p: object) {
        return toReact((type as (p: object) => unknown)(p));
      });
    }
    return createElement(wrappers.get(type)!, all, ...children);
  }
  // A fragment, or a component made by React itself (the icons).
  const fragment = (type as { __pw_jsx_fragment?: true }).__pw_jsx_fragment;
  return createElement(fragment ? Fragment : (type as ElementType), all, ...children);
}

export function render(locale: "en" | "ar", element: ReactElement) {
  // The block itself also has to go through toReact, so its own output is converted.
  const block = { __pw_type: "jsx", type: element.type, props: element.props };
  const html = renderToStaticMarkup(
    // The types want the children among the props, not as a third argument.
    // eslint-disable-next-line react/no-children-prop
    createElement(NextIntlClientProvider, {
      locale,
      messages: locale === "ar" ? ar : en,
      timeZone: "UTC",
      children: toReact(block),
    }),
  );
  return html;
}
