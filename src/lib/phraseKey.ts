/** Sentence segmentation and matching key for bundled lesson phrase clips. */
export function splitPhrases(text: string) {
  return (text.match(/[^.!?]+[.!?]*/g) || [])
    .map((part) => part.trim())
    .filter(Boolean);
}

export function phraseKey(text: string) {
  return text
    .normalize('NFC')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, ' ')
    .replace(/[.,!?;:।—–―·…"'“”‘’()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
