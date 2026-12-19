// In-memory Herdr surface. No filesystem, shell or network access.
export const H = { store: new Map(), overlays: [], closed: [], runs: [], props: {}, visible: true };
export const shared = k => H.store.get(k);
export const setShared = (k, v) => H.store.set(k, v);
export const settings = () => ({ zoom: 1 });
export const playSound = () => {};
export const run = (name, args) => { H.runs.push([name, args]); };
export const openOverlay = spec => { H.overlays.push(spec); return "ov" + H.overlays.length; };
export const closeOverlay = id => { H.closed.push(id); };
export const window = () => ({ active: H.active ?? true, visible: H.visible });
export const props = () => H.props;
export const checking = () => false;
export const nextCommand = () => new Promise(() => {});
export const spaces = () => H.spaces ?? [];
