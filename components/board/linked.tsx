/** text with its https links made clickable; a GitHub compare link reads as plain words */
export function Linked({ text }: { text: string }) {
  return text.split(/(https:\/\/\S+)/).map((part, i) =>
    part.startsWith('https://') ? (
      <a key={i} href={part} target="_blank" rel="noreferrer" className="font-medium text-blue-700 underline underline-offset-2">
        {part.includes('/compare/') ? 'See every line it wrote on GitHub' : part}
      </a>
    ) : (
      part
    ),
  );
}
