/** Vietnamese is counted per syllable, so the rate is a bit above English's ~200. */
const WORDS_PER_MINUTE = 220;
/** Code is skimmed, not read word by word. */
const CODE_WEIGHT = 1 / 3;

const countWords = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Estimated reading time of a markdown body, in whole minutes (at least 1). */
export function readingMinutes(markdown: string): number {
  let codeWords = 0;
  const prose = markdown
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, (block) => {
      codeWords += countWords(block);
      return " ";
    })
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1") // images → alt text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links → label
    .replace(/<[^>]+>/g, " ");
  const words = countWords(prose) + codeWords * CODE_WEIGHT;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

const relativeFormat = new Intl.RelativeTimeFormat("vi", { numeric: "auto" });

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** "vừa xong", "5 phút trước", "hôm qua", "3 ngày trước", … — lower case, to sit mid-sentence. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const seconds = (new Date(iso).getTime() - now.getTime()) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relativeFormat.format(Math.round(seconds / size), unit).toLocaleLowerCase("vi");
  }
  return "vừa xong";
}
