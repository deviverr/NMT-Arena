/**
 * Typography for long-form legal/help text without @tailwindcss/typography.
 * Applied to a container; styles its descendant p/ul/ol/h2/h3/table/a.
 */
export const LEGAL_PROSE = [
  "text-slate-700 dark:text-arena-100",
  "[&_a]:font-semibold [&_a]:text-arena-700 [&_a]:underline [&_a]:underline-offset-2 dark:[&_a]:text-arena-200",
  "[&_h2]:text-2xl [&_h2]:font-black [&_h2]:text-arena-700 dark:[&_h2]:text-arena-100",
  "[&_h3]:mt-5 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:text-slate-900 dark:[&_h3]:text-arena-50",
  "[&_p]:mt-3 [&_p]:leading-relaxed",
  "[&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5",
  "[&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5",
  "[&_li]:leading-relaxed [&_b]:font-bold [&_b]:text-slate-900 dark:[&_b]:text-arena-50",
  "[&_table]:mt-3 [&_table]:w-full [&_table]:min-w-[480px] [&_table]:text-left [&_table]:text-sm",
  "[&_th]:border-b [&_th]:border-arena-100 [&_th]:py-2 [&_th]:pr-3 [&_th]:font-bold dark:[&_th]:border-arena-800",
  "[&_td]:border-b [&_td]:border-arena-50 [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top dark:[&_td]:border-arena-900"
].join(" ");
