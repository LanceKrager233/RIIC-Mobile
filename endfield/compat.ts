// Android 12 emulators may still have WebView 101. Match cancellable fetch semantics.
if (typeof AbortSignal.timeout !== "function") {
  AbortSignal.timeout = (duration: number) => {
    const task = new AbortController();
    setTimeout(() => task.abort(new DOMException("Request timed out", "TimeoutError")), duration);
    return task.signal;
  };
}
if (typeof AbortSignal.any !== "function") {
  AbortSignal.any = (signals: AbortSignal[]) => {
    const task = new AbortController();
    const cancel = (source: AbortSignal) => {
      task.abort(source.reason);
      for (const signal of signals) signal.removeEventListener("abort", abort);
    };
    const abort = (event: Event) => cancel(event.target as AbortSignal);
    for (const signal of signals) {
      if (signal.aborted) { cancel(signal); break; }
      signal.addEventListener("abort", abort, { once: true });
    }
    return task.signal;
  };
}
