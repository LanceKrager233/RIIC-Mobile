// tools/build-endfield.mjs exposes the rows validated by tools/release-notes.cjs.
declare module "virtual:riic-mobile-history" {
  type Change = [kind: "新增" | "优化" | "修复", text: string];
  const entries: [version: string, date: string, notes: Change[]][];
  export default entries;
}
