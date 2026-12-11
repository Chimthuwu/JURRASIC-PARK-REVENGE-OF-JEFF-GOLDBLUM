// Flat line-of-sight and routing round the static boxes in `colliders`, for the dinosaurs.
import { colliders } from './world.js';
import { pushOut } from './physics.js';
import { T } from './tuning.js';

const RADIUS = T.raptor.radius;

// Does the segment a-b cross any box, grown by `pad`? Boxes no taller than `over` are ignored.
export function blocked(ax, az, bx, bz, pad = 0, over = 0) {
  const dx = bx - ax, dz = bz - az;
  for (const c of colliders) {
    if (c.h <= over) continue;
    let from = 0, to = 1, miss = false;
    for (const [start, delta, centre, half] of [[ax, dx, c.x, c.hx + pad], [az, dz, c.z, c.hz + pad]]) {
      if (Math.abs(delta) < 1e-9) { if (Math.abs(start - centre) >= half) miss = true; continue; }
      const t1 = (centre - half - start) / delta, t2 = (centre + half - start) / delta;
      from = Math.max(from, Math.min(t1, t2));
      to = Math.min(to, Math.max(t1, t2));
    }
    if (!miss && from < to) return true;
  }
  return false;
}

const span = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Corner points of every box, and which of them can see each other. Built once, on first use.
const graphs = new Map();
function build(radius) {
  const body = Math.max(0.05, radius - 0.05), corner = radius + 0.2;
  const walkable = (a,b) => !blocked(a.x,a.z,b.x,b.z,body);
  const { x, north, south } = T.bounds;
  const nodes = [];
  for (const c of colliders) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const n = { x: c.x + sx * (c.hx + corner), z: c.z + sz * (c.hz + corner) };
      if (Math.abs(n.x) > x || n.z < north || n.z > south) continue;
       if (colliders.some((o) => Math.abs(n.x - o.x) < o.hx + body && Math.abs(n.z - o.z) < o.hz + body)) continue;
      nodes.push(n);
    }
  }
  const links = nodes.map(() => []);
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (!walkable(nodes[i], nodes[j])) continue;
      const d = span(nodes[i], nodes[j]);
      links[i].push([j, d]);
      links[j].push([i, d]);
    }
  }
  return { nodes, links, walkable, radius };
}

// The next point to head for on the shortest way from `from` to `target`.
export function waypoint(from, target, radius = RADIUS) {
  const goal = { x: target.x, z: target.z };
  pushOut(goal, radius);
  const key = Math.round(radius * 4) / 4;
  let graph = graphs.get(key);
  if (!graph) { graph = build(key); graphs.set(key, graph); }
  const walkable = graph.walkable;
  if (walkable(from, goal)) return goal;
  const { nodes, links } = graph;
  const cost = nodes.map((n) => (span(from, n) > 0.3 && walkable(from, n) ? span(from, n) : Infinity));
  const first = nodes.map((_, i) => i);
  const done = new Array(nodes.length).fill(false);
  let best = Infinity, next = goal;
  for (;;) {
    let i = -1;
    for (let k = 0; k < nodes.length; k++) if (!done[k] && cost[k] < (i < 0 ? best : cost[i])) i = k;
    if (i < 0) return next;
    done[i] = true;
    const total = cost[i] + span(nodes[i], goal);
    if (total < best && walkable(nodes[i], goal)) { best = total; next = nodes[first[i]]; }
    for (const [j, d] of links[i]) {
      if (cost[i] + d < cost[j]) { cost[j] = cost[i] + d; first[j] = first[i]; }
    }
  }
}
