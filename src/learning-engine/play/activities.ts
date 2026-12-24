// Each round has a spoken cue, an optional illustrated subject and a finite
// vocabulary. A missing target means the learner is free to choose.
export type Round = {
  cue: string;
  subject: string;
  items: string[];
  target?: string;
};
export type Kind =
  | 'journey'
  | 'pair'
  | 'timeline'
  | 'story'
  | 'shape'
  | 'balance'
  | 'groups'
  | 'leaf'
  | 'beads'
  | 'rhythm'
  | 'turtle'
  | 'relay'
  | 'code'
  | 'birds'
  | 'packet';
export type Activity = {
  name: string;
  kind: Kind;
  rounds: Round[];
  closing: string;
};
function round(
  cue: string,
  subject: string,
  choices: string,
  answer?: number,
): Round {
  const items = choices.split('|');
  return {
    cue,
    subject,
    items,
    target: answer === undefined ? undefined : items[answer],
  };
}
function game(
  kind: Kind,
  name: string,
  closing: string,
  ...rounds: Round[]
): Activity {
  return { kind, name, closing, rounds };
}
function match(
  name: string,
  cue: string,
  subjects: string,
  answers: string,
  closing: string,
) {
  return game(
    'pair',
    name,
    closing,
    ...subjects.split('|').map((s, i) => round(cue, s, answers, i)),
  );
}
function order(name: string, cue: string, items: string, closing: string) {
  const parts = items.split('|');
  return game(
    'timeline',
    name,
    closing,
    ...parts.map((_, i) =>
      round(i === 0 ? cue : 'അടുത്ത ഘട്ടം ഏത്?', String(i + 1), items, i),
    ),
  );
}
const beads = '★|◆|●|♥';
const moves = '👏 കൈ കൊട്ടാം|🙌 കൈ ഉയർത്താം|👋 കൈ വീശാം';
export const activities: Record<string, Activity> = {
  M01A01: game(
    'journey',
    'Maniyan’s story trail',
    'മണിയൻ പശുവിനെ കണ്ടു. ഇനി കഥ പറയാം!',
    round('മണിയൻ എങ്ങോട്ട് പോകട്ടെ?', '🐈', '🌳 മരച്ചുവട്ടിലേക്ക്|🌸 പൂന്തോട്ടത്തിലേക്ക്'),
    round(
      'അവിടെ മണിയൻ ഒരു പശുവിനെ കണ്ടു. പശുവിനെ തൊടൂ.',
      '🐈',
      '🐕 നായ|🐄 പശു|🐓 കോഴി',
      1,
    ),
    round('പശുവിന് എന്തു കൊടുക്കാം?', '🐄', '🌿 പുല്ല്|🧵 നൂൽ|📘 പുസ്തകം', 0),
    round(
      'മണിയൻ ഇനി എന്തു ചെയ്യട്ടെ?',
      '🐈',
      '🏡 വീട്ടിലേക്ക് മടങ്ങാം|🐄 പശുവിനൊപ്പം ഇരിക്കാം',
    ),
  ),
  M01A02: match(
    'Who fits the clue?',
    'സൂചന കേട്ട് ജീവിയെ കണ്ടെത്തൂ.',
    'നീണ്ട തുമ്പിക്കൈ|പറക്കാൻ ചിറക്|നീന്താൻ ചിറകുകൾ',
    '🐘 ആന|🦜 തത്ത|🐟 മീൻ',
    'മൂന്നു ജീവികളെയും കണ്ടെത്തി!',
  ),
  M01A03: game(
    'story',
    'Puppet theatre',
    'പാവകളുടെ സംഭാഷണം കൂട്ടുകാരനൊപ്പം അവതരിപ്പിക്കാം.',
    round('ഒരു പാവയെ തിരഞ്ഞെടുക്കൂ.', '', '🐍 പാമ്പ്|🐊 മുതല'),
    round('പാമ്പ് ചോദിച്ചു. എനിക്ക് എങ്ങനെ നീങ്ങാം?', '🐍', 'ഇഴയാം|പറക്കാം', 0),
    round('മുതല ചോദിച്ചു. നമുക്ക് എവിടെ കാണാം?', '🐊', '🏞️ പുഴയോരം|🌳 മരച്ചുവട്'),
    round('പിരിയുമ്പോൾ എന്തു പറയാം?', '', 'വീണ്ടും കാണാം|പോയി വരാം'),
  ),
  M01A04: order(
    'Butterfly life cycle',
    'പൂമ്പാറ്റയുടെ ജീവിതം എവിടെ തുടങ്ങുന്നു?',
    '🥚 മുട്ട|🐛 പുഴു|🟤 പ്യൂപ്പ|🦋 പൂമ്പാറ്റ',
    'പുഴു പൂമ്പാറ്റയായി!',
  ),
  M01A05: game(
    'journey',
    'Boat trip',
    'നിന്റെ യാത്രയുടെ കഥ പറയാം.',
    round('വെള്ളത്തിലൂടെ പോകാൻ എന്ത് വേണം?', '🌊', '🛶 വള്ളം|🚲 സൈക്കിൾ', 0),
    round('ആരെ കാണണം?', '🛶', '🐢 ആമ|🐠 മീൻ|🐬 ഡോൾഫിൻ'),
    round('അതെങ്ങോട്ട് നീന്തട്ടെ?', '🌊', '🏝️ ദ്വീപിലേക്ക്|🪸 പവിഴപ്പുറ്റിലേക്ക്'),
  ),
  M02A01: match(
    'Find a home',
    'ഈ ജീവി എവിടെ താമസിക്കും?',
    '🐟 മീൻ|🐪 ഒട്ടകം|🐻‍❄️ ധ്രുവക്കരടി',
    '🏞️ കുളം|🏜️ മരുഭൂമി|❄️ മഞ്ഞുപ്രദേശം',
    'ഓരോ ജീവിക്കും ചേരുന്ന ഇടം കണ്ടെത്തി.',
  ),
  M02A02: match(
    'Ecosystem connections',
    'ഇവയ്ക്ക് വെള്ളമോ തണലോ നൽകുന്നത് ഏത്?',
    '🪷 താമര വളരുന്ന ഇടം|🪺 കിളിയുടെ കൂടിനു താങ്ങ്|🌾 നെല്ല് വളരുന്ന ഇടം',
    '🏞️ കുളം|🌳 മരം|🌱 വയൽ',
    'മരവും വെള്ളവും ജീവികൾക്ക് ആവശ്യമാണ്.',
  ),
  M02A03: match(
    'Wildlife food pairs',
    'ഈ ജീവിക്ക് ചേരുന്ന ഭക്ഷണം കണ്ടെത്തൂ.',
    '🦌 മാൻ|🐅 കടുവ|🐼 പാണ്ട',
    '🌿 പുല്ല്|🥩 മാംസം|🎋 മുള',
    'ഭക്ഷണരീതികൾ വ്യത്യസ്തമാണ്.',
  ),
  M03A01: game(
    'shape',
    'Connect the corners',
    'മൂന്ന് വശം. മൂന്ന് മൂല. ഒരു ത്രികോണം!',
    ...[0, 1, 2, 0].map((n, i) =>
      round(
        [
          'ഒന്നിൽ തുടങ്ങാം.',
          'രണ്ടിലേക്ക് വരയ്ക്കൂ.',
          'മൂന്നിലേക്ക് വരയ്ക്കൂ.',
          'ഒന്നിലേക്ക് മടങ്ങൂ.',
        ][i],
        '',
        '1|2|3',
        n,
      ),
    ),
  ),
  M03A02: game(
    'balance',
    'Balance the scale',
    'തുല്യമായി! ഒരു കിലോ എന്നാൽ ആയിരം ഗ്രാം.',
    round('ഒരു കിലോയ്ക്ക് തുല്യമായി തൂക്കങ്ങൾ ചേർക്കൂ.', '1 kg', '100 g|200 g|500 g'),
  ),
  M03A03: game(
    'groups',
    'Pack the egg trays',
    'രണ്ട് നിര. അഞ്ചു വീതം. ആകെ പത്ത്!',
    ...Array.from({ length: 10 }, (_, i) =>
      round(
        'രണ്ട് നിരയിലും അഞ്ച് മുട്ട വീതം വയ്ക്കൂ.',
        String(i + 1),
        'ഒന്നാം നിര|രണ്ടാം നിര',
      ),
    ),
  ),
  M04A01: game(
    'story',
    'A helping hand',
    'ഇനി കഥാപാത്രങ്ങൾ മാറി അഭിനയിക്കാം.',
    round(
      'കൂട്ടുകാരന്റെ പുസ്തകങ്ങൾ താഴെ വീണു. എന്തു ചോദിക്കാം?',
      '📚',
      'സഹായിക്കട്ടെ?|നീ തന്നെ എടുക്കൂ',
      0,
    ),
    round('കൂട്ടുകാരൻ സമ്മതിച്ചു. എന്ത് എടുക്കാം?', '🤝', '📕 ചുവന്ന പുസ്തകം|📘 നീല പുസ്തകം'),
    round('കൂട്ടുകാരൻ നന്ദി പറഞ്ഞു. എന്തു പറയാം?', '😊', 'സന്തോഷം|വീണ്ടും കാണാം'),
  ),
  M04A02: game(
    'story',
    'Make a nature poster',
    'നിന്റെ സന്ദേശം കൂട്ടുകാരെ കാണിക്കാം.',
    round('ആർക്കായി സന്ദേശം ഒരുക്കാം?', '', '🐦 പക്ഷികൾ|🐕 നായ്ക്കൾ'),
    round('വേനലിൽ ദാഹം മാറ്റാൻ എന്തു വയ്ക്കാം?', '☀️', '💧 വെള്ളം|🪨 കല്ല്', 0),
    round('ഒരു സന്ദേശം തിരഞ്ഞെടുക്കൂ.', '', 'വെള്ളം വയ്ക്കൂ|ജീവികളെ സ്നേഹിക്കൂ'),
  ),
  M04A03: game(
    'leaf',
    'Serve a sadya',
    'സദ്യ തയ്യാറായി. സഹായിച്ചവർക്ക് നന്ദി!',
    ...['🍚 ചോറ്', '🥗 തോരൻ', '🥭 അച്ചാർ', '🍌 പഴം'].map((s, i) =>
      round(
        'ഇലയിൽ ' + s.split(' ')[1] + ' വിളമ്പൂ.',
        '🍃',
        '🍚 ചോറ്|🥗 തോരൻ|🥭 അച്ചാർ|🍌 പഴം',
        i,
      ),
    ),
  ),
  M05A01: game(
    'story',
    'Ask for help',
    'സഹായം ചോദിക്കാൻ പരിശീലിച്ചു.',
    round('അറിയാത്ത കുപ്പി കണ്ടു. എന്ത് ചെയ്യാം?', '🧴', 'അകന്നു നിൽക്കാം|തുറന്നു നോക്കാം', 0),
    round('ആരോട് പറയാം?', '', '🧑‍🏫 അധ്യാപകനോട്|🧸 പാവയോട്', 0),
    round('സഹായം ചോദിക്കാം.', '', 'എന്നെ സഹായിക്കൂ|ഇവിടെ വരാമോ?'),
  ),
  M05A02: game(
    'packet',
    'Find the date',
    'രണ്ടു പാക്കറ്റിലും തീയതി കണ്ടെത്തി.',
    round(
      'പാൽ പാക്കറ്റിലെ കാലാവധി തീയതി തൊടൂ.',
      '🥛 പാൽ',
      '₹ 28|500 ml|12-06-2027',
      2,
    ),
    round('തൈര് പാക്കറ്റിലും തീയതി കണ്ടെത്തൂ.', '🥣 തൈര്', '18-07-2027|200 g|₹ 24', 0),
  ),
  M06A01: order(
    'Fish growth log',
    'ആദ്യ ദിവസത്തെ ചിത്രം തൊടൂ.',
    '🐟 ദിവസം 1 · 2 cm|🐟 ദിവസം 8 · 3 cm|🐟 ദിവസം 15 · 4 cm',
    'ഈ പട്ടികയിൽ മീനിന്റെ നീളം രണ്ട് സെന്റിമീറ്റർ കൂടി.',
  ),
  M06A02: order(
    'Hatching puzzle',
    'മുട്ട വിരിയുന്നതിനു മുൻപുള്ള ചിത്രം ഏത്?',
    '🥚 മുട്ട|🐣 വിരിയുന്നു|🐥 കുഞ്ഞ്',
    'മുട്ട വിരിഞ്ഞു. കോഴിക്കുഞ്ഞ് പുറത്ത് വന്നു.',
  ),
  M06A03: game(
    'beads',
    'Keychain workshop',
    'താക്കോൽച്ചങ്ങലയുടെ മാതൃക തയ്യാറായി.',
    ...[0, 1, 0, 1].map((i) =>
      round('മാതൃക നോക്കി മുത്ത് ചേർക്കൂ.', '★ ◆ ★ ◆', beads, i),
    ),
  ),
  M07A01: game(
    'beads',
    'Design a dreamcatcher',
    'നിന്റെ സ്വന്തം രൂപകൽപ്പന!',
    ...Array.from({ length: 6 }, () =>
      round('ഇഷ്ടമുള്ള മുത്ത് തിരഞ്ഞെടുത്ത് വളയിൽ ചേർക്കൂ.', '', beads),
    ),
  ),
  M07A02: game(
    'rhythm',
    'Make a movement song',
    'ഈ താളം വീണ്ടും കേൾക്കാം.',
    ...Array.from({ length: 4 }, () =>
      round('ഒരു ചലനം തിരഞ്ഞെടുത്ത് പാട്ടുണ്ടാക്കാം.', '🎶', moves),
    ),
  ),
  M07A03: game(
    'turtle',
    'Build a turtle',
    'ആമയുടെ മാതൃക തയ്യാറായി.',
    ...['പുറംതോട്', 'തല', 'കാലുകൾ', 'വാൽ'].map((s, i) =>
      round('ആമയുടെ ' + s + ' ചേർക്കൂ.', '', 'പുറംതോട്|തല|കാലുകൾ|വാൽ', i),
    ),
  ),
  M08A01: game(
    'relay',
    'Pass the baton',
    'എല്ലാവർക്കും ഊഴം ലഭിച്ചു!',
    ...[0, 1, 2, 1].map((n, i) =>
      round(
        'സൂചനയ്ക്ക് ചേരുന്ന പ്രവർത്തനം തൊടൂ.',
        ['▶', '🤝', '✋', '🤝'][i],
        'തുടങ്ങുക|കൈമാറുക|നിർത്തുക',
        n,
      ),
    ),
  ),
  M08A02: game(
    'story',
    'My movement plan',
    'അധ്യാപകനൊപ്പം നിനക്ക് ചേരുന്ന ചലനം മാത്രം ചെയ്യാം.',
    round('ഇഷ്ടമുള്ള ചലനം തിരഞ്ഞെടുക്കൂ.', '🪑', moves + '|ഇടവേള'),
    round('നിനക്ക് ഇനി എന്താണ് വേണ്ടത്?', '', '🪑 വിശ്രമം|💧 വെള്ളം|🤝 സഹായം'),
  ),
  M09A01: game(
    'code',
    'Animal QR explorer',
    'കണ്ടെത്തിയ വിവരം പങ്കുവയ്ക്കാം.',
    ...[0, 1, 2].map((i) =>
      round(
        'കോഡ് തൊട്ട് സൂചന തുറക്കൂ. പിന്നെ ജീവിയെ കണ്ടെത്തൂ.',
        ['നീണ്ട തുമ്പിക്കൈ', 'വളഞ്ഞ കൊക്ക്', 'വരയുള്ള ശരീരം'][i],
        '🐘 ആന|🦜 തത്ത|🐅 കടുവ',
        i,
      ),
    ),
  ),
  M09A02: game(
    'story',
    'Make a picture story',
    'നിന്റെ ചിത്രകഥ തയ്യാറായി!',
    round('കഥയിലെ നായകൻ ആരാണ്?', '', '🐈 പൂച്ച|🐇 മുയൽ|🐘 ആന'),
    round('എവിടെ പോയി?', '', '🏡 വീട്ടിലേക്ക്|🌳 കാട്ടിലേക്ക്|🌊 കടൽക്കരയിലേക്ക്'),
    round('ആരെ കണ്ടു?', '', '🐦 പക്ഷിയെ|🐢 ആമയെ|🦋 പൂമ്പാറ്റയെ'),
    round('കഥ എങ്ങനെ അവസാനിക്കണം?', '', 'ഒരുമിച്ചു കളിച്ചു|വീട്ടിലേക്ക് മടങ്ങി'),
  ),
  M09A03: game(
    'birds',
    'Count visiting birds',
    'മൂന്നു തവണ കണ്ട പക്ഷികളുടെ എണ്ണം രേഖപ്പെടുത്തി.',
    ...[2, 1, 3].map((n) =>
      round('പാത്രത്തിനരികിൽ എത്ര പക്ഷികൾ ഉണ്ട്?', '🐦'.repeat(n), '1|2|3', n - 1),
    ),
  ),
};
export function allowed(a: Activity, history: string[], value: string) {
  if (complete(a, history)) return false;
  const r = a.rounds[a.kind === 'balance' ? 0 : history.length];
  if (!r?.items.includes(value)) return false;
  if (a.kind === 'balance') return weight(history) + parseInt(value) <= 1000;
  if (a.kind === 'groups') return history.filter((x) => x === value).length < 5;
  return !r.target || r.target === value;
}
export const weight = (items: string[]) =>
  items.reduce((s, x) => s + parseInt(x), 0);
export function complete(a: Activity, h: string[]) {
  return a.kind === 'balance'
    ? weight(h) === 1000
    : h.length === a.rounds.length;
}
