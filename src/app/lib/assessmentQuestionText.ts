export const syntheticAssessmentPrefix = "SYNTHETIC TESTING ONLY \u2014 NOT SUBJECT-REVIEWED";

// Authored bank keys use a lowercase, hyphenated skill slug, a tier (B/A),
// and a question number. UUIDs and ordinary prose before a colon stay intact.
const internalQuestionPrefix = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+-[BA][0-9]{2,}:\s*/;

export function formatAssessmentQuestionText(prompt: string): string {
  const text = prompt.startsWith(syntheticAssessmentPrefix)
    ? prompt.slice(syntheticAssessmentPrefix.length).trimStart()
    : prompt;
  const formatted = text.replace(internalQuestionPrefix, "");
  // Preserve malformed, identifier-only content rather than showing a blank.
  return formatted.trim() ? formatted : prompt;
}
