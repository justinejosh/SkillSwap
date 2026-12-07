// Student copy. Keep explanations consistent across Help, FAQs and profile details.
export const matchScoreFactors = "Recommendation scores consider student ratings (50%), exchange completion (30%), and academic similarity (20%).";
export const partnerAveraging = "Ratings and completion rates are averaged for each swap partner first. The results are then averaged across different swap partners, giving each partner equal weight.";
export const matchScoreMeaning = "A recommendation score is shown out of 100 points. It does not predict whether a swap will succeed.";
export const unrankedExplanation = "There is not enough information to calculate a recommendation score yet. You can still request or accept skill swaps.";
export const leaderboardEligibility = "To qualify for the leaderboards, complete verified exchanges with at least two different swap partners. Knoxite also needs ratings and completion records it can verify.";
export const noPublishedAssessment = "No assessment has been published for this skill.";

const studentMessages: Readonly<Record<string, string>> = Object.freeze({
  "No validated peer ratings": "No student ratings from verified exchanges yet",
  "Completion-rate evidence unavailable": "Not enough exchange history to calculate a completion rate",
  "Complete exchanges with at least two distinct partners for leaderboard eligibility.": "Complete exchanges with at least two different swap partners to qualify.",
  "Reliable concluded-exchange history is not yet available.": "There is not enough completed exchange history yet.",
  "No validated peer rating is available.": "No student rating from a verified exchange yet.",
  "Both selected skills must form an active reciprocal match.": "Choose skills that you and your partner want to learn from each other.",
  "The reciprocal skill selections changed. Review the profiles before sending another request.": "The selected skills changed. Check both profiles before sending another request.",
});

export function studentMessage(message: string) {
  return Object.hasOwn(studentMessages, message) ? studentMessages[message] : message;
}
