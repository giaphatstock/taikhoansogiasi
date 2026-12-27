/** Collects named durations (ms) and exposes them as a `Server-Timing` header. */
export function timer() {
  const marks: string[] = [];
  return {
    async t<T>(name: string, fn: () => PromiseLike<T> | T): Promise<T> {
      const start = performance.now();
      try {
        return await fn();
      } finally {
        marks.push(`${name};dur=${(performance.now() - start).toFixed(1)}`);
      }
    },
    value: () => marks.join(", "),
    headers: (): Record<string, string> => (marks.length ? { "Server-Timing": marks.join(", ") } : {}),
  };
}
