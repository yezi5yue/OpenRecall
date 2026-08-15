const COMMANDS = new Map([
  ["start", ["开始", "开始学习"]],
  ["continue", ["继续", "继续学习"]],
  ["repeat", ["重复", "再说一遍", "再读一遍"]],
  ["slower", ["慢一点", "读慢一点"]],
  ["spell", ["拼读", "怎么拼", "拼写"]],
  ["meaning", ["什么意思", "解释", "释义"]],
  ["unknown", ["不会", "不知道", "我不会"]],
  ["next", ["下一个", "跳过"]],
  ["pause", ["暂停", "等一下"]],
  ["stop", ["结束", "停止", "退出"]]
]);

export function normalizeAnswer(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9' -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectCommand(value) {
  const normalized = String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[，。！？,.!?\s]/g, "");
  for (const [command, phrases] of COMMANDS) {
    if (phrases.some((phrase) => normalized === phrase.replace(/\s/g, ""))) return command;
  }
  return null;
}

export function evaluateAnswer(item, transcript) {
  const answer = normalizeAnswer(transcript);
  const candidates = [item.word, ...(item.aliases ?? [])].map(normalizeAnswer);
  return {
    correct: Boolean(answer) && candidates.includes(answer),
    normalizedAnswer: answer,
    expected: candidates
  };
}

export class SessionEngine {
  constructor({ items, retryGap = 3, maxRetries = 1, snapshot = null }) {
    if (!Array.isArray(items) || !items.length) throw new Error("学习内容不能为空。");
    this.items = new Map(items.map((item) => [item.id, item]));
    this.retryGap = Math.max(1, retryGap);
    this.maxRetries = Math.max(0, maxRetries);
    this.queue = snapshot?.queue ?? items.map((item) => ({ itemId: item.id, kind: "new" }));
    this.cursor = snapshot?.cursor ?? 0;
    this.results = snapshot?.results ?? {};
    this.stats = snapshot?.stats ?? { correct: 0, incorrect: 0, followed: 0, recognitionFailures: 0 };
  }

  get currentEntry() {
    return this.queue[this.cursor] ?? null;
  }

  get currentItem() {
    const entry = this.currentEntry;
    return entry ? this.items.get(entry.itemId) : null;
  }

  get completed() {
    return this.cursor >= this.queue.length;
  }

  markFollowed({ heard = true } = {}) {
    if (heard) this.stats.followed += 1;
    else this.stats.recognitionFailures += 1;
  }

  completeCurrent({ correct, assisted = false, recognitionFailure = false }) {
    const entry = this.currentEntry;
    if (!entry) return;
    const result = this.results[entry.itemId] ?? { correct: 0, incorrect: 0, recognitionFailures: 0, attempts: 0 };
    result.attempts += 1;
    if (recognitionFailure) {
      result.recognitionFailures += 1;
      this.stats.recognitionFailures += 1;
      if (result.recognitionFailures <= this.maxRetries) this.scheduleRetry(entry.itemId);
    } else if (correct && !assisted) {
      result.correct += 1;
      this.stats.correct += 1;
    } else {
      result.incorrect += 1;
      this.stats.incorrect += 1;
      if (result.incorrect <= this.maxRetries) this.scheduleRetry(entry.itemId);
    }
    this.results[entry.itemId] = result;
    this.cursor += 1;
  }

  scheduleRetry(itemId) {
    const laterQueue = this.queue.slice(this.cursor + 1);
    if (laterQueue.some((entry) => entry.itemId === itemId && entry.kind === "retry")) return;
    const insertAt = Math.min(this.cursor + 1 + this.retryGap, this.queue.length);
    this.queue.splice(insertAt, 0, { itemId, kind: "retry" });
  }

  snapshot() {
    return structuredClone({
      queue: this.queue,
      cursor: this.cursor,
      results: this.results,
      stats: this.stats
    });
  }
}
