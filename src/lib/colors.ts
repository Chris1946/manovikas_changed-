export type ColourMeta = {
  key: string;
  en: string;
  ml: string;
  roman: string;
  hex: string;
};

/**
 * Central colour dictionary. It is used for:
 *  - drawing colour swatches inside activities (identify / match / order / group select)
 *  - Malayalam + native Indian narration of colour names
 *  - friendly colour names in the assessment report
 */
export const COLOURS: ColourMeta[] = [
  { key: 'red', en: 'Red', ml: 'ചുവപ്പ്', roman: 'Chuvappu', hex: '#E86C6C' },
  { key: 'blue', en: 'Blue', ml: 'നീല', roman: 'Neela', hex: '#5B8DEF' },
  { key: 'green', en: 'Green', ml: 'പച്ച', roman: 'Pacha', hex: '#6CCB8A' },
  { key: 'yellow', en: 'Yellow', ml: 'മഞ്ഞ', roman: 'Manja', hex: '#F2D266' },
  { key: 'orange', en: 'Orange', ml: 'ഓറഞ്ച്', roman: 'Orange', hex: '#F2A65A' },
  { key: 'purple', en: 'Purple', ml: 'പർപ്പിൾ', roman: 'Purple', hex: '#8E7CC3' },
  { key: 'pink', en: 'Pink', ml: 'പിങ്ക്', roman: 'Pink', hex: '#F49AC1' },
  { key: 'brown', en: 'Brown', ml: 'തവിട്ട്', roman: 'Thavittu', hex: '#A97C50' },
  { key: 'black', en: 'Black', ml: 'കറുപ്പ്', roman: 'Karuppu', hex: '#3B3B3B' },
  { key: 'white', en: 'White', ml: 'വെളുപ്പ്', roman: 'Veluppu', hex: '#FFFFFF' },
  { key: 'grey', en: 'Grey', ml: 'ചാരനിറം', roman: 'Chaara niram', hex: '#B9C0C4' },
  { key: 'cyan', en: 'Sky blue', ml: 'ആകാശ നീല', roman: 'Aakaasha neela', hex: '#7FD3E8' },
  { key: 'violet', en: 'Violet', ml: 'വയലറ്റ്', roman: 'Violet', hex: '#B39DDB' },
  { key: 'indigo', en: 'Indigo', ml: 'നീലക്കുതിര', roman: 'Neelakkuthira', hex: '#5C6BC0' },
  { key: 'lime', en: 'Lime', ml: 'ലൈം', roman: 'Lime', hex: '#B6E36C' },
  { key: 'gold', en: 'Gold', ml: 'സ്വർണ്ണം', roman: 'Swarnam', hex: '#E8B94F' },
];

const EXTRA_ML: Record<string, string> = {
  skyblue: 'ആകാശ നീല',
  sky: 'ആകാശ നീല',
  maroon: 'കടുംചുവപ്പ്',
  navy: 'കടുംനീല',
  beige: 'ബീജ്',
  cream: 'ക്രീം',
  silver: 'വെള്ളി',
  golden: 'സ്വർണ്ണം',
};

export function normaliseColourKey(value?: string | null): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

export function colourMeta(value?: string | null): ColourMeta | null {
  if (!value) return null;
  const raw = String(value).trim();
  const byHex = COLOURS.find((c) => c.hex.toLowerCase() === raw.toLowerCase());
  if (byHex) return byHex;
  const key = normaliseColourKey(raw);
  if (!key) return null;
  return COLOURS.find((c) => c.key === key || normaliseColourKey(c.en) === key) || null;
}

export function isColourLabel(value?: string | null): boolean {
  return !!colourMeta(value);
}

export function colourHexFor(value?: string | null): string | undefined {
  return colourMeta(value)?.hex;
}

export function colourMl(value?: string | null): string | undefined {
  const meta = colourMeta(value);
  if (meta) return meta.ml;
  const key = normaliseColourKey(value);
  return EXTRA_ML[key];
}

export function colourRoman(value?: string | null): string | undefined {
  return colourMeta(value)?.roman;
}

/** Options coming from custom activity JSON may be strings or objects. */
export function optionMeta(option: any): { label: string; hex?: string; ml?: string; roman?: string; emoji?: string } {
  if (option === null || option === undefined) return { label: '' };
  if (typeof option === 'string' || typeof option === 'number') {
    return { label: String(option), hex: colourHexFor(String(option)), ml: colourMl(String(option)), roman: colourRoman(String(option)) };
  }
  const label = option.label ?? option.name ?? option.value ?? option.colour ?? option.color ?? '';
  const hexLike = [option.hex, option.swatch, option.value].find((v) => typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v));
  const hex = hexLike || (isColourLabel(option.color) ? colourHexFor(option.color) : undefined) || (isColourLabel(String(label)) ? colourHexFor(String(label)) : undefined);
  return {
    label: String(label),
    hex,
    ml: option.ml || option.name_ml || colourMl(String(label)),
    roman: option.roman || colourRoman(String(label)),
    emoji: option.emoji || option.icon,
  };
}
