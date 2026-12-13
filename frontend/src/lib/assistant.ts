export interface AssistantMessage {
  role: "user" | "assistant";
  content: string;
}

export const ASSISTANT_SUGGESTED_QUESTIONS: string[] = [
  "How does QueueFlow help manage queues?",
  "Can customers join or book appointments before arriving?",
  "How do I try the QueueFlow interface?",
];

export async function askDealFlowAssistant(
  question: string,
  _history: AssistantMessage[] = []
): Promise<{ reply: string }> {
  void _history;
  const q = question.toLowerCase();

  if (q.includes("demo") || q.includes("try")) {
    return {
      reply:
        "You can explore the QueueFlow landing page walkthrough and preview cards above, or open Sign Up / Login to preview the authentication experience.",
    };
  }

  if (q.includes("appointment") || q.includes("book") || q.includes("join")) {
    return {
      reply:
        "QueueFlow is designed for smart digital queue and appointment management, giving businesses clear intake, priority rules, and transparent status updates.",
    };
  }

  return {
    reply:
      "QueueFlow is a smart digital queue and appointment management platform. Use the sections on this page to explore features, walkthroughs, and common questions.",
  };
}
