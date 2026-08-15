export class BrowserSpeaker {
  constructor(synthesis = globalThis.speechSynthesis) {
    this.synthesis = synthesis;
    this.activeResolve = null;
  }

  get supported() {
    return Boolean(this.synthesis && globalThis.SpeechSynthesisUtterance);
  }

  cancel() {
    this.synthesis?.cancel();
    this.activeResolve?.();
    this.activeResolve = null;
  }

  speak(text, { lang = "zh-CN", rate = 1, pitch = 1 } = {}) {
    if (!text) return Promise.resolve();
    if (!this.supported) return Promise.resolve();
    return new Promise((resolve) => {
      this.activeResolve = resolve;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = rate;
      utterance.pitch = pitch;
      const finish = () => {
        if (this.activeResolve === resolve) this.activeResolve = null;
        resolve();
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      this.synthesis.speak(utterance);
    });
  }

  async speakSegments(segments) {
    for (const segment of segments) {
      await this.speak(segment.text, segment);
    }
  }
}

export class BrowserRecognizer {
  constructor() {
    const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
    this.Recognition = Recognition;
    this.active = null;
    this.activeResolve = null;
  }

  get supported() {
    return Boolean(this.Recognition);
  }

  abort() {
    try {
      this.active?.abort();
    } catch {
      // The recognition service may already be stopped.
    }
    this.activeResolve?.({ transcript: "", confidence: 0, aborted: true });
    this.active = null;
    this.activeResolve = null;
  }

  listen({ lang = "zh-CN", timeoutMs = 9000 } = {}) {
    if (!this.supported) return Promise.resolve({ transcript: "", confidence: 0, unsupported: true });
    this.abort();
    return new Promise((resolve) => {
      const recognition = new this.Recognition();
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.active = null;
        this.activeResolve = null;
        resolve(result);
      };
      this.active = recognition;
      this.activeResolve = finish;
      recognition.lang = lang;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 3;
      recognition.onresult = (event) => {
        const alternative = event.results?.[0]?.[0];
        finish({
          transcript: alternative?.transcript?.trim() ?? "",
          confidence: Number.isFinite(alternative?.confidence) ? alternative.confidence : 0.7
        });
      };
      recognition.onerror = (event) => finish({ transcript: "", confidence: 0, error: event.error });
      recognition.onend = () => finish({ transcript: "", confidence: 0 });
      const timer = setTimeout(() => {
        try { recognition.stop(); } catch { /* no-op */ }
        finish({ transcript: "", confidence: 0, timeout: true });
      }, timeoutMs);
      try {
        recognition.start();
      } catch (error) {
        finish({ transcript: "", confidence: 0, error: error.message });
      }
    });
  }
}

