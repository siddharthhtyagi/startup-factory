/** `href` with the founder's open idea attached, so navigation keeps it open. */
export function withIdea(href: string, ref: string | null | undefined) {
  return ref ? `${href}?idea=${encodeURIComponent(ref)}` : href;
}
