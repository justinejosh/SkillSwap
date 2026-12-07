// Student study guidance. Availability and attempt rules still come from the assessment API.
const basicStudyTopics = new Map<string, readonly string[]>([
  ["Python Programming Fundamentals", ["Core syntax", "Control flow", "Reading Python code"]],
  ["Java Programming Fundamentals", ["Data types and expressions", "Arrays", "Loops", "Methods and strings"]],
  ["JavaScript Fundamentals", ["Core syntax", "Reading JavaScript code", "Debugging examples"]],
  ["HTML & CSS Fundamentals", ["Semantic HTML", "Accessible forms", "CSS selectors", "Responsive layouts"]],
  ["SQL Fundamentals", ["SELECT queries", "Filtering", "Joins", "Aggregation", "NULL values"]],
  ["Database Management Basics", ["Keys and relationships", "Transactions", "Normalization", "Indexes and backups"]],
  ["Computer Networking Basics", ["IP addressing", "Name resolution", "Subnets and routing", "Network troubleshooting"]],
  ["Computer Troubleshooting", ["Collecting evidence", "Isolating faults", "Safe recovery", "Verifying fixes"]],
  ["Git & GitHub Basics", ["Repository status", "Staging and commits", "Branches", "History and collaboration"]],
  ["Microsoft Excel Fundamentals", ["Formulas and ranges", "Cell references", "Basic functions", "Sorting data"]],
  ["Bookkeeping Fundamentals", ["Double-entry bookkeeping", "Accounts", "Recording transactions"]],
  ["Introductory Statistics", ["Summarizing data", "Basic probability", "Sampling", "Interpreting claims"]],
  ["English Grammar", ["Agreement and tense", "Clauses", "Punctuation", "Modifiers"]],
  ["Food Safety and Hygiene", ["Hygiene", "Preventing contamination", "Safe food handling"]],
  ["Chess Fundamentals", ["Piece movement", "Standard chess rules", "How games end"]],
]);

export function assessmentStudyTopics(skillName: string) {
  return basicStudyTopics.get(skillName) ?? [];
}
