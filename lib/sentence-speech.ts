const closingBracket = { "(": ")", "（": "）", "[": "]", "［": "］", "【": "】" } as const;

export const sentenceVoices = { us: "en-US-JennyNeural", uk: "en-GB-SoniaNeural" } as const;
export const maxSentenceLength = 2000;

export function sentenceSpeechText(sentence: string) {
  const brackets: string[] = [];
  let result = "";
  let start = 0;
  let groupStart = 0;

  for (let index = 0; index < sentence.length; index++) {
    const character = sentence[index];
    if (Object.hasOwn(closingBracket, character)) {
      if (!brackets.length) groupStart = index;
      brackets.push(closingBracket[character as keyof typeof closingBracket]);
    } else if (character === brackets.at(-1)) {
      brackets.pop();
      if (!brackets.length) {
        result += sentence.slice(start, groupStart) + " ";
        start = index + 1;
      }
    }
  }

  const spoken = (result + sentence.slice(start))
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?，。；：！？、])/g, "$1")
    .trim();
  return /[\p{L}\p{N}]/u.test(spoken) ? spoken : "";
}
