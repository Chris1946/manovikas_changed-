// Only educational content supplied by the activity. Never read the DOM of the staff workspace.
const names: Record<string, string> = {
  '🍌': 'പഴം',
  '🍚': 'ചോറ്',
  '🐈': 'പൂച്ച',
  '🐄': 'പശു',
  '🐓': 'കോഴി',
  '🐘': 'ആന',
  '🐍': 'പാമ്പ്',
  '🐊': 'മുതല',
  '🦋': 'പൂമ്പാറ്റ',
  '🐠': 'മീൻ',
  '🌊': 'തിരമാല',
  '🛶': 'വള്ളം',
  '🐟': 'മീൻ',
  '⛵': 'പായ്‌വഞ്ചി',
  '🌱': 'തൈ',
  '🐅': 'കടുവ',
  '🔺': 'ചുവന്ന ത്രികോണം',
  '🟡': 'മഞ്ഞ വട്ടം',
  '🟦': 'നീല ചതുരം',
  '📏': 'അളവുകോൽ',
  '🍎': 'ആപ്പിൾ',
  '📚': 'പുസ്തകങ്ങൾ',
  '🤝': 'കൈകോർക്കാം',
  '😊': 'പുഞ്ചിരി',
  '☀': 'സൂര്യൻ',
  '🐕': 'നായ',
  '🍃': 'ഇല',
  '🍽': 'പാത്രം',
  '🧴': 'കുപ്പി',
  '⚠': 'ശ്രദ്ധിക്കുക',
  '🥛': 'പാൽ',
  '🐥': 'കോഴിക്കുഞ്ഞ്',
  '🐣': 'മുട്ട വിരിയുന്നു',
  '★': 'നക്ഷത്രം',
  '◆': 'വജ്രാകൃതി',
  '●': 'വട്ടം',
  '♥': 'ഹൃദയം',
  '🧵': 'നൂൽ',
  '▲': 'ത്രികോണം',
  '■': 'ചതുരം',
  '🪢': 'കെട്ട്',
  '🎶': 'താളം',
  '🎵': 'പാട്ട്',
  '📦': 'പെട്ടി',
  '▶': 'തുടങ്ങൂ',
  '✋': 'നിർത്തൂ',
  '🏁': 'കൊടി',
  '🪑': 'കസേര',
  '🌿': 'ചെടി',
  '🔎': 'തിരയാം',
  '🖼': 'ചിത്രം',
  '🐦': 'കിളി',
  '🐦🐦': 'രണ്ട് കിളികൾ',
  '🐦🐦🐦': 'മൂന്ന് കിളികൾ',
  '12-06-2027': 'പന്ത്രണ്ട് ജൂൺ രണ്ടായിരത്തി ഇരുപത്തിയേഴ്',
  '18-07-2027': 'പതിനെട്ട് ജൂലൈ രണ്ടായിരത്തി ഇരുപത്തിയേഴ്',
  Exit: 'പുറത്തു പോകാം',
  Mute: 'ശബ്ദം നിർത്താം',
  Unmute: 'ശബ്ദം കേൾക്കാം',
  Contrast: 'നിറവ്യത്യാസം മാറ്റാം',
  'Finish lesson': 'പാഠം പൂർത്തിയാക്കാം',
  Finish: 'പൂർത്തിയാക്കാം',
};
const numbers: Record<string, string> = {
  '0': 'പൂജ്യം',
  '1': 'ഒന്ന്',
  '2': 'രണ്ട്',
  '3': 'മൂന്ന്',
  '4': 'നാല്',
  '5': 'അഞ്ച്',
  '6': 'ആറ്',
  '7': 'ഏഴ്',
  '8': 'എട്ട്',
  '9': 'ഒൻപത്',
  '10': 'പത്ത്',
  '11': 'പതിനൊന്ന്',
  '12': 'പന്ത്രണ്ട്',
  '15': 'പതിനഞ്ച്',
  '20': 'ഇരുപത്',
  '24': 'ഇരുപത്തിനാല്',
  '28': 'ഇരുപത്തെട്ട്',
  '100': 'നൂറ്',
  '200': 'ഇരുനൂറ്',
  '300': 'മുന്നൂറ്',
  '400': 'നാനൂറ്',
  '500': 'അഞ്ഞൂറ്',
  '600': 'അറുനൂറ്',
  '700': 'എഴുനൂറ്',
  '800': 'എണ്ണൂറ്',
  '900': 'തൊള്ളായിരം',
  '1000': 'ആയിരം',
};
export function label(value: string): string {
  const v = value.replace(/\uFE0F/g, '').trim();
  if (names[v]) return names[v];
  if (v.includes('₹') && v.includes(' ') && names[v.split(' ')[0]])
    return names[v.split(' ')[0]] + ' ' + label(v.slice(v.indexOf('₹')));
  const plain = v.replace(/[\p{Extended_Pictographic}\u200d]/gu, ' ').trim();
  return plain
    .replace(/[★◆●♥▲■]/gu, (c) => ' ' + names[c] + ' ')
    .replace(/₹\s*(\d+)/g, '$1 രൂപ')
    .replace(
      /\b(kg|g|ml|cm)\b/g,
      (x) =>
        (
          ({
            kg: 'കിലോഗ്രാം',
            g: 'ഗ്രാം',
            ml: 'മില്ലിലിറ്റർ',
            cm: 'സെന്റിമീറ്റർ',
          }) as Record<string, string>
        )[x],
    )
    .replace(/\d+/g, (x) => numbers[x] || x)
    .replace(/[·|→↺↶✓]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}
export function list(...parts: (string | undefined | false)[]) {
  return parts
    .filter((x): x is string => !!x)
    .map(label)
    .filter(Boolean)
    .map((x) => (/[.!?]$/.test(x) ? x : x + '.'))
    .join(' ');
}
export function choices(values: readonly string[]) {
  return values.length ? 'തിരഞ്ഞെടുക്കാം. ' + list(...values) : '';
}
export function controls(root: HTMLElement | null) {
  if (!root) return '';
  const buttons = Array.from(
    root.querySelectorAll('button:not(:disabled)'),
  ).filter(
    (b) =>
      !b.closest('.observe,.lesson-options,[hidden],.p-pieces,.p-triangle') &&
      !b.matches('[data-every-option],[data-listen-all],.stop-cam'),
  );
  return list(
    ...buttons
      .map((b) => b.textContent?.replace(/^[←↺↶▶♫]\s*/, '').trim() || '')
      .filter((x) => !x.includes('camera')),
  );
}
