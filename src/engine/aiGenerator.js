const VALID_METHODS = new Set(["recall", "fill-blank", "explain", "practice"]);

function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function assignScheduleDates(tasks, examDate) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let availableDays = 7;

  if (examDate) {
    const [y, m, d] = examDate.split("-").map(Number);
    const exam = new Date(y, m - 1, d);
    const diff = Math.floor((exam - today) / (1000 * 60 * 60 * 24));
    availableDays = Math.max(1, diff > 3 ? diff - 2 : Math.max(1, diff));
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
      scheduledDate: toLocalISO(target),
    };
  });
}

export async function generateTasksWithGemini({
  apiKey,
  model = "gemini-2.5-flash",
  sections,
  topicName,
  courseName,
  subjectStyle = "mixed",
  examDate = null,
  taskCount = 8,
}) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("Add your Gemini API key in AI Settings first.");
  }

  // Combine parsed slides/pages into a compact study excerpt
  const materialText = sections
    .map((sec) => `### ${sec.heading}\n${sec.content}`)
    .join("\n\n")
    .slice(0, 28000);

  const styleGuidance =
    subjectStyle === "theory"
      ? "Focus heavily on conceptual recall, definitions, comparisons, and explain-in-your-own-words questions."
      : subjectStyle === "applied"
      ? "Focus heavily on applied problem-solving, code tracing, worked scenarios, and edge cases."
      : "Use a balanced mix of conceptual recall, fill-in-the-blank drills, explanations, and applied practice problems.";

  const systemPrompt = `You are an expert university exam tutor. Analyze the provided lecture notes/slides and generate ${taskCount} high-value, actionable exam study tasks.

Course: ${courseName}
Topic: ${topicName}
Subject Style: ${subjectStyle} (${styleGuidance})

Rules:
- Match the language of the study notes (e.g., if the notes are in Norwegian, write the tasks in Norwegian; if English, write in English).
- Never create vague tasks like "Read chapter 3" or "Review slides". Every task must test active recall, understanding, or application.
- For "fill-blank", include a clear sentence with "______" in the prompt and the missing term(s) in answerHint.
- Return ONLY a valid JSON array of objects with this exact structure:
[
  {
    "title": "Short specific task title (max 70 chars)",
    "prompt": "Clear question, fill-in-the-blank statement, explanation prompt, or applied exercise",
    "answerHint": "Concise key answer or checklist to self-grade after attempting",
    "method": "recall" | "fill-blank" | "explain" | "practice",
    "difficulty": 1 | 2 | 3,
    "estimatedMins": 10 | 15 | 20 | 25 | 30
  }
]

Study Material:
${materialText}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model.trim()
  )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: systemPrompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.4,
      },
    }),
  });

  if (!response.ok) {
    let errMsg = `Gemini API error (${response.status})`;
    try {
      const errData = await response.json();
      if (errData?.error?.message) errMsg = errData.error.message;
    } catch {
      // Keep status message
    }
    throw new Error(errMsg);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Gemini returned an empty response. Try again or switch to Offline Mode.");
  }

  // Strip code fences defensively if a model includes them
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("Could not read JSON from Gemini response. Try regenerating.");
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("Gemini did not return a list of tasks. Try again.");
  }

  const normalized = parsed.map((item, idx) => ({
    tempId: `ai_draft_${Date.now()}_${idx}`,
    title: String(item.title || `Study task ${idx + 1}`).slice(0, 120),
    prompt: String(item.prompt || item.title || ""),
    answerHint: String(item.answerHint || ""),
    method: VALID_METHODS.has(item.method) ? item.method : "recall",
    difficulty: Math.min(3, Math.max(1, Number(item.difficulty) || 2)),
    estimatedMins: Math.min(120, Math.max(5, Number(item.estimatedMins) || 15)),
    isCustom: false,
  }));

  return assignScheduleDates(normalized, examDate);
}