// Finds a way around the mountain on trails and lifts. No page code in here, so it can be tested on its own.
// Points are [x, z] in the same metres as data.js, and height(x, z) is in real metres.
window.makeRouter = ({trails, lifts, height, rideMinutes}) => {
  const LEVEL = {green: 0, blue: 1, black: 2, 'double-black': 3};
  const SPEED = [4.5, 6, 4.5, 3.2]; // metres a second for an unhurried skier, by difficulty
  const BOARD = 90, SWITCH = 8; // seconds to load a lift with no line, and to change trails
  const JOIN = 26, REACH = 75, LIFT_REACH = 110, WALK = 170; // metres
  const nodes = [], grid = new Map(), CELL = 30;
  const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const node = o => {
    o.i = nodes.length; o.out = []; nodes.push(o);
    const k = (o.x / CELL | 0) + ',' + (o.z / CELL | 0);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(o);
    return o;
  };
  const around = (p, r) => {
    const out = [], n = Math.ceil(r / CELL), gx = p.x / CELL | 0, gz = p.z / CELL | 0;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++)
      for (const q of grid.get((gx + i) + ',' + (gz + j)) || []) if (q !== p && far(p, q) <= r) out.push(q);
    return out;
  };
  const link = (a, b, t, kind) => a.out.push({b, t, kind});

  // trails: one node per mapped point, joined downhill
  const parts = [];
  for (const t of trails) {
    let ls = t.l;
    if (t.r) { // an area: a straight line from its highest to its lowest point
      const q = ls.flat().sort((a, b) => height(...b) - height(...a)), a = q[0], b = q[q.length - 1], n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 12);
      ls = [Array.from({length: n + 1}, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n])];
    }
    for (const l0 of ls) {
      const l = height(...l0[0]) < height(...l0[l0.length - 1]) ? l0.slice().reverse() : l0, hs = l.map(p => height(...p));
      const part = l.map(([x, z], i) => {
        const near = hs.slice(Math.max(0, i - 2), i + 3);
        return node({x, z, h: near.reduce((a, b) => a + b) / near.length, trail: t, part: parts.length, level: LEVEL[t.d]});
      });
      parts.push(part);
      for (let i = 1; i < part.length; i++) {
        const a = part[i - 1], b = part[i], d = far(a, b), g = (a.h - b.h) / (d || 1);
        link(a, b, d / (g < -.02 ? 1 : g < .04 ? 2.5 : SPEED[a.level]), 'ski');
      }
    }
  }
  const ends = lifts.filter(l => !/private/i.test(l.n)).map(lift => {
    const [a, b] = [lift.l[0], lift.l[lift.l.length - 1]].map(([x, z], i) => node({x, z, h: height(x, z), lift, top: i === 1}));
    link(a, b, rideMinutes(lift) * 60 + BOARD, 'lift');
    return {lift, a, b};
  });

  // places where one trail or lift meets another
  const glide = (a, b) => far(a, b) / (b.h > a.h + .5 ? 1 : 2.5);
  const nearest = (p, list) => list.reduce((m, q) => !m || far(p, q) < far(p, m) ? q : m, null);
  const downhill = (a, b, slack = 2.5) => b.h <= a.h + slack;
  for (const p of nodes) if (p.trail) for (const q of around(p, JOIN)) if (q.trail && q.part !== p.part && downhill(p, q)) link(p, q, glide(p, q) + (q.trail === p.trail ? 0 : SWITCH), 'join');
  // trails placed by eye, areas and terrain parks are only used to start or finish on, never on the way
  const spare = t => t.a || t.r || t.t === 'terrain park' || (t.x && LEVEL[t.d] > 1);
  // the closest point on each of the three closest trails
  const few = (p, r, ok) => {
    const by = new Map();
    for (const q of around(p, r)) if (q.trail && q.trail !== p.trail && !spare(q.trail) && ok(q) && (!by.has(q.trail) || far(p, q) < far(p, by.get(q.trail)))) by.set(q.trail, q);
    return [...by.values()].sort((a, b) => far(p, a) - far(p, b)).slice(0, 3);
  };
  for (const part of parts) { // loose ends get a longer reach, more so where the trail itself is a guess
    const lo = part[part.length - 1], hi = part[0], r = lo.trail.a || lo.trail.r ? 130 : REACH, onward = q => downhill(lo, q);
    const down = few(lo, r, onward);
    if (!lo.out.some(e => e.kind === 'join' && !spare(e.b.trail))) for (const q of down.length ? down : few(lo, 130, onward)) link(lo, q, glide(lo, q) + SWITCH, 'join');
    if (!few(hi, JOIN, q => downhill(q, hi)).length) for (const q of few(hi, r, q => downhill(q, hi))) link(q, hi, glide(q, hi) + SWITCH, 'join');
  }
  // a point off the trails: where you can go from it, and how you can get to it
  const leave = (p, r) => around(p, r).filter(q => (q.trail || !q.top) && downhill(p, q, 4)).map(q => [q, glide(p, q) + SWITCH]);
  const reach = (p, r) => around(p, r).filter(q => (q.trail || q.top) && downhill(q, p, 4)).map(q => [q, glide(q, p) + SWITCH]);
  const strolls = (p, r) => around(p, r).filter(q => q.lift && Math.abs(q.h - p.h) < 12).map(q => [q, far(p, q)]);
  for (const {a, b} of ends) for (const p of [a, b]) {
    for (const [q, t] of leave(p, LIFT_REACH)) if (q.trail) link(p, q, t, 'join');
    for (const [q, t] of reach(p, LIFT_REACH)) if (q.trail) link(q, p, t, 'join');
    for (const [q, t] of strolls(p, WALK)) link(p, q, t, 'walk');
  }

  // a stop is {node} for a point on a trail or the end of a lift, or {x, z} for anywhere else
  const enter = (s, out) => {
    if (s.node) return [[s.node, 0, 'here']];
    const p = {x: s.x, z: s.z, h: height(s.x, s.z)};
    for (const r of [90, 180, 300]) {
      const got = [...(out ? leave(p, r) : reach(p, r)).map(e => [...e, 'join']), ...strolls(p, r).map(e => [...e, 'walk'])];
      if (got.length) return got;
    }
    return [];
  };

  const search = (from, to, {max, easy, closed, groomed}) => {
    const starts = enter(from, true), goals = new Map(), keep = new Set([from.node, to.node]);
    for (const [n, t, kind] of enter(to, false)) goals.set(n.i, {t, kind});
    const barred = n => !keep.has(n) && !!n.trail && (n.level > max || closed(n.trail) || (spare(n.trail) && n.trail !== from.node?.trail && n.trail !== to.node?.trail));
    const cost = (a, e) => {
      if (e.kind === 'ski') return e.t * (easy ? [1, 3, 12, 40][a.level] * (groomed(a.trail) ? 1 : 1.25) : 1);
      return e.t;
    };
    const best = new Float64Array(nodes.length + 1).fill(Infinity), back = new Array(nodes.length + 1), END = nodes.length, heap = [];
    const push = x => { let i = heap.push(x) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= x[0]) break; heap[i] = heap[p]; i = p; } heap[i] = x; };
    const pop = () => { const r = heap[0], x = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= x[0]) break; heap[i] = heap[c]; i = c; } heap[i] = x; } return r; };
    const relax = (i, c, from_, e) => { if (c < best[i]) { best[i] = c; back[i] = {from: from_, e}; push([c, i]); } };
    for (const [n, t, kind] of starts) if (!barred(n)) relax(n.i, t, null, {t, kind});
    while (heap.length) {
      const [c, i] = pop();
      if (c > best[i]) continue;
      if (i === END) break;
      const a = nodes[i], g = goals.get(i);
      if (g) relax(END, c + g.t, a, g);
      for (const e of a.out) if (!barred(e.b) && !(e.kind === 'lift' && closed(a.lift))) relax(e.b.i, c + cost(a, e), a, e);
    }
    if (best[END] === Infinity) return null;
    const path = [];
    for (let i = END; ;) { const {from: p, e} = back[i]; path.unshift({a: p, b: i === END ? null : nodes[i], e}); if (!p) break; i = p.i; }
    return path;
  };

  const FT = 3.28084, bearing = (p, q) => Math.atan2(q[0] - p[0], p[1] - q[1]);
  // walks a few points back or ahead, so one odd bend doesn't decide the turn
  const heading = (pts, end) => {
    const l = end ? pts.slice().reverse() : pts; let q = l[l.length - 1];
    for (const p of l) if (Math.hypot(p[0] - l[0][0], p[1] - l[0][1]) > 45) { q = p; break; }
    return end ? bearing(q, l[0]) : bearing(l[0], q);
  };
  const describe = (path, from, to) => {
    const legs = [], pt = n => [n.x, n.z];
    let last = null, bridge = from.node ? [] : [[from.x, from.z]], time = 0, extra = 0;
    const open = o => { last = {time: extra, dist: 0, up: 0, pts: [...bridge], ...o}; extra = 0; bridge = []; legs.push(last); };
    for (const {a, b, e} of path) {
      time += e.t;
      if (e.kind === 'ski') {
        if (last?.item !== a.trail) { open({kind: 'ski', item: a.trail, level: a.level, from: a.h}); last.pts.push(pt(a)); }
        else if (bridge.length) { last.pts.push(...bridge); bridge = []; }
        last.pts.push(pt(b)); last.dist += far(a, b); last.up += Math.max(0, b.h - a.h); last.time += e.t + extra; extra = 0; last.to = b.h;
      } else if (e.kind === 'lift') {
        open({kind: 'lift', item: a.lift, pts: a.lift.l.map(p => p.slice()), from: a.h, to: b.h}); last.time += e.t; last.dist = far(a, b);
      } else if (e.kind === 'walk' && b?.lift && !b.top && a) { // from one lift to the next on foot
        open({kind: 'walk', item: b.lift, from: a.h, to: b.h}); last.pts.push(pt(a), pt(b)); last.time += e.t; last.dist = far(a, b);
      } else {
        extra += e.t;
        if (a) bridge.push(pt(a));
        if (b) bridge.push(pt(b));
        else if (!to.node) bridge.push([to.x, to.z]);
      }
    }
    if (last) { last.pts.push(...bridge); last.time += extra; }
    // a few metres on a trail while crossing it isn't a step of its own
    for (let i = 0; i < legs.length; i++) {
      const l = legs[i], next = legs[i + 1];
      if (l.kind !== 'ski' || l.dist > 35 || legs.length === 1) continue;
      const into = next || legs[i - 1];
      if (into.kind !== 'ski' && next) { const p = legs[i - 1]; if (!p) { legs.splice(i--, 1); continue; } if (p.kind !== 'ski') continue; p.pts.push(...l.pts); p.time += l.time; p.to = l.to; }
      else if (next) { next.pts.unshift(...l.pts); next.time += l.time; }
      else { if (into.kind !== 'ski') continue; into.pts.push(...l.pts); into.time += l.time; into.to = l.to; }
      legs.splice(i--, 1);
    }
    for (let i = 1; i < legs.length; i++) if (legs[i].kind === 'ski' && legs[i - 1].kind === 'ski' && legs[i].item === legs[i - 1].item) {
      const [a, b] = [legs[i - 1], legs[i]]; a.pts.push(...b.pts); a.dist += b.dist; a.up += b.up; a.time += b.time; a.to = b.to; legs.splice(i--, 1);
    }
    legs.forEach((l, i) => {
      l.feet = Math.round(l.dist * FT); l.drop = Math.round((l.from - l.to) * FT); l.climb = Math.round(l.up * FT);
      const p = legs[i - 1];
      if (l.kind === 'ski' && p?.kind === 'ski') { let d = (heading(l.pts) - heading(p.pts, true)) * 180 / Math.PI; d = (d + 540) % 360 - 180; l.turn = Math.abs(d) < 28 ? 'on' : d > 0 ? 'right' : 'left'; }
    });
    const ski = legs.filter(l => l.kind === 'ski');
    return {legs, time, hardest: ski.length ? Math.max(...ski.map(l => l.level)) : -1, lifts: legs.filter(l => l.kind === 'lift').length,
      key: legs.map(l => l.kind + (l.item.n || l.item.i)).join('|')};
  };

  const none = () => false;
  // closed(item) and groomed(trail) come from the snow report. If only closed trails or lifts lead there, says which.
  const route = (from, to, {easy = false, closed = none, groomed = none, avoid = true} = {}) => {
    for (const shut of avoid ? [closed, none] : [none]) {
      for (let max = easy ? 0 : 3; max < 4; max++) {
        const path = search(from, to, {max, easy, closed: shut, groomed});
        if (path) { const r = describe(path, from, to); r.closed = [...new Set(r.legs.filter(l => l.kind !== 'walk').map(l => l.item))].filter(closed); return r; }
      }
    }
    return null;
  };
  return {
    route,
    lift: (lift, top) => ({node: ends.find(e => e.lift === lift)?.[top ? 'b' : 'a']}),
    // the top or bottom of a trail's longest part, or the mapped point nearest to x, z
    trail: (t, where) => {
      const ps = parts.filter(p => p[0].trail === t);
      if (Array.isArray(where)) return {node: nearest({x: where[0], z: where[1]}, ps.flat())};
      const ns = ps.map(p => where === 'top' ? p[0] : p[p.length - 1]).sort((a, b) => a.h - b.h);
      return {node: where === 'top' ? ns[ns.length - 1] : ns[0]};
    },
    nodes, parts,
  };
};
