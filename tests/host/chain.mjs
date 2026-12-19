// A recording stand-in for gpui elements: every builder call returns the same
// element; ids, handlers, text and children are recorded. Inside a list's row
// renderer a handler throws, as the app does.
export const rec = globalThis.__rec ??= { byId: new Map(), texts: [], inRows: false, dup: [] };
export function reset() { rec.byId.clear(); rec.texts.length = 0; rec.dup.length = 0; }
export const chain = () => {
  const el = { id: null, on: {}, texts: [], kids: [], calls: {} };
  const p = new Proxy(function () {}, {
    get: (_t, k) => {
      if (k === "then") return undefined;
      if (k === "__el") return el;
      return (...a) => {
        el.calls[k] = a;
        for (const x of a) if (typeof x === "number" && Number.isNaN(x)) throw new Error(`${String(k)}(NaN)`);
        if (k === "id") { el.id = a[0]; if (rec.byId.has(a[0])) rec.dup.push(a[0]); rec.byId.set(a[0], el); }
        else if (k === "child" || k === "children") {
          for (const c of k === "child" ? [a[0]] : a[0]) {
            if (c === undefined || c === null) throw new Error(`${k}(${c})`);
            if (typeof c === "string" || typeof c === "number") { el.texts.push(String(c)); rec.texts.push(String(c)); }
            else el.kids.push(c);
          }
        }
        else if (k.startsWith("on_")) {
          if (rec.inRows) throw new Error(`${k} inside a row renderer`);
          const name = k === "on_mouse_down" || k === "on_mouse_up" ? `${k}:${a[0]}` : k; el.on[name] = a[a.length - 1];
        }
        else if (k === "when") { if (a[0]) a[1](p); }
        else if (k === "map") { return a[0](p) ?? p; }
        return p;
      };
    },
    apply: () => p,
  });
  return p;
};
