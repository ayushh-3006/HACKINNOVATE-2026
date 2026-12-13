export interface AssistantMessage {
  role: "user" | "assistant";
  content: string;
}

export const ASSISTANT_SUGGESTED_QUESTIONS: string[] = [
  "How does QueueFlow help manage queues?",
  "Can customers book appointments before arriving?",
  "How do live tokens and wait times work?",
];

export async function askQueueFlowAssistant(
  question: string,
  _history: AssistantMessage[] = []
): Promise<{ reply: string }> {
  void _history;
  const q = question.toLowerCase();

  if (q.includes("token") || q.includes("wait") || q.includes("live")) {
    return {
      reply:
        "Visitors receive a digital token number when they check in or join a queue, and can track the currently serving token, their position in line, and estimated wait time.",
    };
  }

  if (q.includes("appointment") || q.includes("book") || q.includes("slot")) {
    return {
      reply:
        "QueueFlow supports both scheduled appointment slots and walk-in digital tokens so organizations can balance planned visits and on-site arrivals.",
    };
  }

  return {
    reply:
      "QueueFlow is a smart digital queue and appointment management platform. Explore the sections on this page to see how digital tokens, live tracking, and counter management work together.",
  };
}
