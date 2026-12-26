export const METHOD_LABELS = {
  recall: "Active Recall",
  "fill-blank": "Fill-in-the-Blank",
  explain: "Explain Concept",
  practice: "Practice / Applied",
};

const STOPWORDS = new Set([
  "about", "after", "again", "against", "because", "before", "being", "between",
  "could", "during", "every", "first", "found", "great", "however", "important",
  "large", "might", "never", "other", "should", "since", "small", "something",
  "still", "their", "there", "these", "thing", "think", "those", "through",
  "under", "using", "where", "which", "while", "within", "without", "would",
]);

function splitSentences(text) {
  return text
    .replace(/[-•*]\s+/g, ". ")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.length <= 260);
}

function extractDefinition(sentences) {
  for (const s of sentences) {
    const colonMatch = s.match(/^([A-Za-z0-9\s/()-]{3,45}):\s+(.{15,})$/);
    if (colonMatch) {
      return { term: colonMatch[1].trim(), detail: colonMatch[2].trim() };
    }
    const isMatch = s.match(
      /^([A-Z][A-Za-z0-9\s-]{2,35})\s+(?:is|are|refers to|means)\s+(.{15,})$/
    );
    if (isMatch) {
      return { term: isMatch[1].trim(), detail: s };
    }
  }
  return null;
}

function buildFillBlank(sentence) {
  const words = sentence.match(/\b[A-Za-z]{6,}\b/g) || [];
  const keyword = words.find((w) => !STOPWORDS.has(w.toLowerCase()));
  if (!keyword) return null;

  const masked = sentence.replace(new RegExp(`\\b${keyword}\\b`), "______");
  return { masked, answer: keyword };
}

function assignScheduleDates(tasks, examDate) {
  const today = new Date();
  let availableDays = 7;

  if (examDate) {
    const exam = new Date(examDate);
    const diff = Math.floor((exam - today) / (1000 * 60 * 60 * 24));
    availableDays = Math.max(1, diff > 3 ? diff - 2 : diff);
  }

  return tasks.map((task, idx) => {
    const offset =
      tasks.length <= 1
        ? 1
        : Math.max(1, Math.round(((idx + 1) / tasks.length) * availableDays));
    const target = new Date(today);
    target.setDate(today.getDate() + offset);
    return {
      ...task,
      scheduledDate: target.toISOString().split("T")[0],
    };
  });
}

function getMethodPattern(subjectStyle) {
  if (subjectStyle === "theory") {
    return ["recall", "explain", "fill-blank", "recall"];
  }
  if (subjectStyle === "applied") {
    return ["practice", "fill-blank", "practice", "explain"];
  }
  return ["recall", "fill-blank", "explain", "practice"];
}

export function generateTasksFromSections({
  sections,
  topicName,
  subjectStyle = "mixed",
  examDate = null,
}) {
  const pattern = getMethodPattern(subjectStyle);
  const drafts = [];

  sections.slice(0, 12).forEach((section, index) => {
    const sentences = splitSentences(section.content);
    if (sentences.length === 0) return;

    const method = pattern[index % pattern.length];
    const definition = extractDefinition(sentences);
    const keySentence = sentences[0];
    const secondSentence = sentences[1] || keySentence;
    const cleanHeading = section.heading.replace(/^Slide \d+:\s*/i, "").trim();

    if (method === "fill-blank") {
      const drill = buildFillBlank(secondSentence) || buildFillBlank(keySentence);
      if (drill) {
        drafts.push({
          tempId: `draft_${Date.now()}_${index}`,
          title: `Fill in the blank: ${cleanHeading}`,
          prompt: `Complete the statement from memory:\n"${drill.masked}"`,
          answerHint: `Missing term: ${drill.answer}`,
          method: "fill-blank",
          difficulty: 1,
          estimatedMins: 10,
        });
        return;
      }
    }

    if (method === "recall") {
      drafts.push({
        tempId: `draft_${Date.now()}_${index}`,
        title: definition
          ? `Recall definition: ${definition.term}`
          : `Active recall: ${cleanHeading}`,
        prompt: definition
          ? `Without checking your notes, define "${definition.term}" and state why it matters in ${topicName}.`
          : `Close your notes and list the key takeaways from "${cleanHeading}".`,
        answerHint: definition ? definition.detail : keySentence,
        method: "recall",
        difficulty: 2,
        estimatedMins: 12,
      });
      return;
    }

    if (method === "practice") {
      drafts.push({
        tempId: `draft_${Date.now()}_${index}`,
        title: `Apply concept: ${cleanHeading}`,
        prompt: `Create and solve a concrete example, mini-problem, or code/diagram walkthrough using "${cleanHeading}".`,
        answerHint: `Key reference: ${keySentence}`,
        method: "practice",
        difficulty: 3,
        estimatedMins: 20,
      });
      return;
    }

    drafts.push({
      tempId: `draft_${Date.now()}_${index}`,
      title: `Explain in your own words: ${cleanHeading}`,
      prompt: `Teach "${cleanHeading}" out loud or in writing as if explaining it to a classmate who missed the lecture.`,
      answerHint: `Check that you covered: ${sentences.slice(0, 2).join(" ")}`,
      method: "explain",
      difficulty: 2,
      estimatedMins: 15,
    });
  });

  if (drafts.length === 0 && sections.length > 0) {
    drafts.push({
      tempId: `draft_${Date.now()}_fallback`,
      title: `Summarize core concepts: ${topicName}`,
      prompt: `Write a 3-bullet summary of the most testable points in "${topicName}" without looking at your notes.`,
      answerHint: sections[0].content.slice(0, 220),
      method: "explain",
      difficulty: 2,
      estimatedMins: 15,
    });
  }

  return assignScheduleDates(drafts, examDate);
}