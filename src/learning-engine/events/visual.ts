function hex(css: string) {
  const parts = css.match(
    /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/,
  );
  return parts && Number(parts[4] ?? 1) > 0
    ? '#' +
        parts
          .slice(1, 4)
          .map((n) => Number(n).toString(16).padStart(2, '0'))
          .join('')
    : null;
}
export function sampleWorkspace(root: HTMLElement) {
  const style = getComputedStyle(root);
  let bg: string | null = null;
  for (let n: HTMLElement | null = root; n && !bg; n = n.parentElement)
    bg = hex(getComputedStyle(n).backgroundColor);
  const fg = hex(style.color);
  if (!bg || !fg) return;
  const controls = [...root.querySelectorAll('button,input,canvas')].filter(
    (n) => n.getClientRects().length,
  );
  const palette = new Set<string>();
  for (const n of [...controls, ...root.querySelectorAll('.choice-swatch')]) {
    const colour = hex(getComputedStyle(n).backgroundColor);
    if (colour) palette.add(colour);
  }
  return [
    bg,
    fg,
    parseFloat(style.fontSize),
    controls.length,
    [...palette],
  ] as const;
}
