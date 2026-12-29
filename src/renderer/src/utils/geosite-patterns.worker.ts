// Only the Activity label uses this approximation. The core evaluates the actual routing rule.
let expressions: Array<[RegExp, string]> = []
self.onmessage = (event: MessageEvent<Map<string, string> | string[]>): void => {
  const input = event.data
  if (input instanceof Map) {
    expressions = []
    for (const [pattern, name] of input) {
      try {
        expressions.push([new RegExp(pattern.replace(/^\(\?i\)/, ''), 'i'), name])
      } catch {
        // Some Go expressions are not valid ECMAScript patterns.
      }
    }
    return
  }
  const labels = new Map<string, string>()
  for (const host of input) {
    const hit = expressions.find(([re]) => re.test(host))
    if (hit) labels.set(host, hit[1])
  }
  self.postMessage(labels)
}
