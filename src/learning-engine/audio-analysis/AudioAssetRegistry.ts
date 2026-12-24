import lines from "../../lib/voiceLines.json";
export const voices = ["meera", "arjun"] as const;
export const registry = Object.entries(lines).flatMap(([key, line]) =>
  voices.map((voice) => ({
    id: voice + "/" + key,
    key,
    voice,
    language: "ml",
    transcript: line.spoken,
    url: "./audio/" + voice + "/" + key + ".mp3",
    category: key.startsWith("phrase-") ? "phrase" : "instruction",
  })),
);
export type Asset = (typeof registry)[number];
