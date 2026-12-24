import type { AssessmentQuestion } from '../types';

export type NarrationLine = { ml: string; en: string; roman?: string };

/**
 * Friendly phrases used by the auto-running assessment flow.
 * `roman` is a romanised Malayalam version. If a computer has no Malayalam
 * speech voice installed we read the roman text with a native Indian voice,
 * so the child still hears Malayalam words.
 */
export const PHRASES = {
  welcome: {
    ml: 'ഹലോ! നമുക്ക് കളിച്ചു പഠിക്കാം.',
    roman: 'Hello! Namukku kalichu padikkaam.',
    en: "Hello! Let's play and learn.",
  },
  letsGo: {
    ml: 'നമുക്ക് തുടങ്ങാം!',
    roman: 'Namukku thudangaam!',
    en: "Let's begin!",
  },
  listen: {
    ml: 'ശ്രദ്ധിച്ച് കേൾക്കൂ.',
    roman: 'Shraddichu kelkku.',
    en: 'Listen carefully.',
  },
  greatJob: {
    ml: 'വളരെ നന്നായി!',
    roman: 'Valare nannayi!',
    en: 'Great job!',
  },
  wellDone: {
    ml: 'നന്നായി ചെയ്തു!',
    roman: 'Nannayi cheythu!',
    en: 'You did it!',
  },
  super: {
    ml: 'കൊള്ളാം! അടുത്തതിലേക്ക് പോകാം.',
    roman: 'Kollaam! Adutthathilekku pokaam.',
    en: 'Well done! Let us go to the next one.',
  },
  tryAgain: {
    ml: 'വീണ്ടും ശ്രമിക്കാം.',
    roman: 'Veendum shramikkaam.',
    en: "Let's try again.",
  },
  allDone: {
    ml: 'എല്ലാം പൂർത്തിയായി! അഭിനന്ദനങ്ങൾ!',
    roman: 'Ellam poorthiyaayi! Abhinandanangal!',
    en: 'All finished! Congratulations!',
  },
  nextRound: {
    ml: 'അടുത്ത പ്രവർത്തനം.',
    roman: 'Aduttha pravarthanam.',
    en: 'Next activity.',
  },
  pressEnter: {
    ml: 'കഴിഞ്ഞാൽ Enter അമർത്തൂ.',
    roman: 'Kazhinjaal Enter amarthu.',
    en: 'Press Enter when you are done.',
  },
  iAmDone: {
    ml: 'ഞാൻ പൂർത്തിയാക്കി.',
    roman: 'Njaan poorthiyaakki.',
    en: 'I am done.',
  },
  colourFun: {
    ml: 'നിറങ്ങളുമായി കളിക്കാം!',
    roman: 'Nirangalumaayi kalikkaam!',
    en: "Let's play with colours!",
  },
  tapColour: {
    ml: 'നിറത്തിൽ തൊടൂ.',
    roman: 'Nirathil thodu.',
    en: 'Tap the colour.',
  },
  pickOne: {
    ml: 'ശരിയായ ഉത്തരം തിരഞ്ഞെടുക്കൂ.',
    roman: 'Sheriyaya uttharam thiranjedukku.',
    en: 'Choose the right answer.',
  },
};

/** Romanised Malayalam for every built-in round (fallback narration). */
const ROMAN_BY_ACTIVITY: Record<string, string> = {
  'builtin-ca-identify-parts': 'Chitrangal nokku. Sheriyaya computer bhaagam thiranjedukkuka.',
  'builtin-ca-match-parts': 'Oro chitravum athinte perumaayi cherkkuka.',
  'builtin-mouse-single-click': 'Valiya button onnu click cheyyuka.',
  'builtin-mouse-double-click': 'Valiya button iratta click cheyyuka.',
  'builtin-mouse-right-click': 'Valiya buttonil right click cheyyuka.',
  'builtin-mouse-group-select': 'Ella nakshatrangalum click cheythu thiranjedukkuka.',
  'builtin-kb-type-name': 'Pettiyil ningalude peru type cheyyuka.',
  'builtin-kb-type-number': '1 2 3 4 5 enna samkhyakal type cheyyuka.',
  'builtin-kb-space': 'Space bar upayogichu type cheyyuka: red ball.',
  'builtin-kb-enter': 'Ningalude peru type cheythu Enter amarthuka.',
  'builtin-kb-backspace': 'Adhika aksharam maattuka. Cat aakkuka.',
  'builtin-kb-small-word': 'Sun enna vaakk type cheyyuka.',
  'builtin-color-identify': 'Chuvappu niram thiranjedukkuka.',
  'builtin-color-match': 'Ore niramulla jodikal cherkkuka.',
  'builtin-color-hunt': 'Chuvappu niramulla ellam thattuka.',
  'builtin-color-picture': 'Chuvappu niramulla chitram thiranjedukkuka.',
  'builtin-color-fill-heart': 'Ishtamulla niram upayogichu hridayam nirakkuka.',
  'builtin-pic-match': 'Chitram sheriyaya perumaayi cherkkuka.',
  'builtin-pic-identify': 'Ethaanu apple?',
  'builtin-num-recognize': '3 enna samkhya thiranjedukkuka.',
  'builtin-num-count': 'Nakshatrangal enni sheriyaya samkhya thiranjedukkuka.',
  'builtin-num-order': 'Cheruthil ninnu valuthilekku kramikarikkuka.',
  'builtin-alpha-recognize': 'A enna aksharam thiranjedukkuka.',
  'builtin-alpha-match-case': 'Valiya aksharavum cheriya aksharavum cherkkuka.',
  'builtin-alpha-order': 'Aksharangal kramathil vekkuka: A B C D.',
  'builtin-word-type': 'Cat enna vaakk type cheyyuka.',
  'builtin-draw-free': 'Ningalkku ishtamulla chitram varaykkuka.',
  'builtin-draw-color-shape': 'Ishtamulla niram upayogichu vrittam nirakkuka.',
};

/** Malayalam titles for the friendly "Level" splash screens. */
const TITLE_ML: Record<string, string> = {
  'builtin-ca-identify-parts': 'കമ്പ്യൂട്ടർ ഭാഗങ്ങൾ',
  'builtin-ca-match-parts': 'ഭാഗങ്ങൾ ചേർക്കാം',
  'builtin-mouse-single-click': 'ഒറ്റ ക്ലിക്ക്',
  'builtin-mouse-double-click': 'ഇരട്ട ക്ലിക്ക്',
  'builtin-mouse-right-click': 'റൈറ്റ് ക്ലിക്ക്',
  'builtin-mouse-group-select': 'നക്ഷത്രങ്ങൾ തിരഞ്ഞെടുക്കാം',
  'builtin-kb-type-name': 'പേര് ടൈപ്പ് ചെയ്യാം',
  'builtin-kb-type-number': 'സംഖ്യകൾ ടൈപ്പ് ചെയ്യാം',
  'builtin-kb-space': 'സ്പേസ് ബാർ',
  'builtin-kb-enter': 'Enter കീ',
  'builtin-kb-backspace': 'Backspace കീ',
  'builtin-kb-small-word': 'ചെറിയ വാക്ക്',
  'builtin-color-identify': 'നിറം തിരഞ്ഞെടുക്കാം',
  'builtin-color-match': 'നിറങ്ങൾ ചേർക്കാം',
  'builtin-color-hunt': 'ചുവപ്പ് നിറം കണ്ടെത്താം',
  'builtin-color-picture': 'നിറമുള്ള ചിത്രം',
  'builtin-color-fill-heart': 'ഹൃദയം നിറം നൽകാം',
  'builtin-pic-match': 'ചിത്രം ചേർക്കാം',
  'builtin-pic-identify': 'ചിത്രം തിരിച്ചറിയാം',
  'builtin-num-recognize': 'സംഖ്യകൾ',
  'builtin-num-count': 'എണ്ണാം',
  'builtin-num-order': 'ക്രമത്തിൽ വെക്കാം',
  'builtin-alpha-recognize': 'അക്ഷരങ്ങൾ',
  'builtin-alpha-match-case': 'അക്ഷര ജോടികൾ',
  'builtin-alpha-order': 'അക്ഷര ക്രമം',
  'builtin-word-type': 'വാക്ക് ടൈപ്പ് ചെയ്യാം',
  'builtin-draw-free': 'സ്വതന്ത്ര ചിത്രരചന',
  'builtin-draw-color-shape': 'നിറം നൽകാം',
};

export function roundNarration(question: AssessmentQuestion): NarrationLine {
  const cfg = (question.config || {}) as any;
  return {
    // Never read English text with a Malayalam voice: leave `ml` empty when the
    // activity has no Malayalam line, and let the romanised fallback handle it.
    ml: question.activity_instructions_ml || cfg.prompt_ml || '',
    en: question.activity_instructions || cfg.prompt || '',
    roman: cfg.instructions_roman || ROMAN_BY_ACTIVITY[question.activity_id] || cfg.prompt_roman || undefined,
  };
}

export function roundTitle(question: AssessmentQuestion): NarrationLine {
  const cfg = (question.config || {}) as any;
  return {
    ml: cfg.title_ml || TITLE_ML[question.activity_id] || question.activity_title || '',
    en: question.activity_title || '',
    roman: cfg.title_roman || undefined,
  };
}

export function praiseLine(): NarrationLine {
  return PHRASES.greatJob;
}

declare const __ROUND_CLIPS__: string[];
export function hasRoundClip(activityId: string, language: 'ml' | 'en') {
  return (
    typeof __ROUND_CLIPS__ !== 'undefined' &&
    __ROUND_CLIPS__.includes(`${activityId}_${language}.mp3`)
  );
}
export function clipBaseFor(activityId: string) {
  // A project without recordings goes straight to the existing system voice.
  if (typeof __ROUND_CLIPS__ !== 'undefined' &&
      !__ROUND_CLIPS__.includes(activityId + '_ml.mp3') &&
      !__ROUND_CLIPS__.includes(activityId + '_en.mp3')) return undefined;
  const base = (import.meta as any).env?.BASE_URL || './';
  return `${base}audio/rounds/${activityId}`;
}
