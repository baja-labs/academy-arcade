import { chain, rec } from "./chain.mjs";
export const div = chain, image = chain, svg = chain;
export const PathBuilder = { fill: chain };
export const Background = { linear_gradient: chain, checkerboard: chain };
export class View {}
globalThis.window = { paint_path: chain, viewport_size: () => ({ width: 1500, height: 950 }) };
