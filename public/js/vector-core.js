/* Jexk Vector core — raster-to-vector tracing in the browser.
 * Port of the Obscura bot feature (vector.js + raster_to_vector.py):
 * k-means color grouping with similar colors merged, speck absorption,
 * then boundary tracing per color layer into smooth SVG paths.
 * No server/Python needed; the image never leaves the user's device. */
(function (global) {
  'use strict';

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const dist2 = (a, b) => {
    const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    // redmean approximation, closer to perceptual distance than plain RGB
    const rm = (a[0] + b[0]) / 2;
    return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
  };

  function kmeans(samples, k, rng) {
    // k-means++ seeding
    const centers = [samples[Math.floor(rng() * samples.length)].slice()];
    while (centers.length < k) {
      const d2 = samples.map(s => Math.min(...centers.map(c => dist2(s, c))));
      const total = d2.reduce((a, b) => a + b, 0);
      if (total <= 0) break;
      let r = rng() * total, i = 0;
      while (i < samples.length - 1 && (r -= d2[i]) > 0) i++;
      centers.push(samples[i].slice());
    }
    let labels = new Int32Array(samples.length);
    for (let iter = 0; iter < 40; iter++) {
      let changed = false;
      for (let i = 0; i < samples.length; i++) {
        let best = 0, bd = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const d = dist2(samples[i], centers[c]);
          if (d < bd) { bd = d; best = c; }
        }
        if (labels[i] !== best) { labels[i] = best; changed = true; }
      }
      const sums = centers.map(() => [0, 0, 0, 0]);
      samples.forEach((s, i) => {
        const t = sums[labels[i]];
        t[0] += s[0]; t[1] += s[1]; t[2] += s[2]; t[3]++;
      });
      sums.forEach((t, c) => {
        if (t[3]) centers[c] = [t[0] / t[3], t[1] / t[3], t[2] / t[3]];
      });
      if (!changed) break;
    }
    const weights = centers.map(() => 0);
    labels.forEach(l => weights[l]++);
    return centers.map((c, i) => ({ center: c, weight: weights[i] })).filter(g => g.weight > 0);
  }

  /* Group flat colors: over-cluster, then merge similar/tiny groups,
   * mirroring detect_colors() in the bot script. */
  function detectColors(rgba, w, h, maxColors) {
    const visibleIdx = [];
    for (let i = 0; i < w * h; i++) if (rgba[i * 4 + 3] > 127) visibleIdx.push(i);
    if (!visibleIdx.length) throw new Error('Gambar transparan seluruhnya');
    const rng = mulberry32(0);
    const step = Math.max(1, Math.floor(visibleIdx.length / 40000));
    const samples = [];
    for (let i = 0; i < visibleIdx.length; i += step) {
      const p = visibleIdx[i] * 4;
      samples.push([rgba[p], rgba[p + 1], rgba[p + 2]]);
    }
    let groups = kmeans(samples, Math.min(maxColors * 3, samples.length), rng);
    const MERGE_DIST2 = 2600; // ~ bot's delta-E 14 merge threshold, redmean scale
    while (groups.length > 2) {
      let bi = 0, bj = 1, bd = Infinity;
      for (let i = 0; i < groups.length; i++)
        for (let j = i + 1; j < groups.length; j++) {
          const d = dist2(groups[i].center, groups[j].center);
          if (d < bd) { bd = d; bi = i; bj = j; }
        }
      let smallest = 0;
      groups.forEach((g, i) => { if (g.weight < groups[smallest].weight) smallest = i; });
      if (groups[smallest].weight < samples.length * 0.002) {
        groups.splice(smallest, 1);
      } else if (bd < MERGE_DIST2 || groups.length > maxColors) {
        const a = groups[bi], b = groups[bj];
        // keep the dominant color instead of averaging into a muddy one
        groups[bi] = { center: a.weight >= b.weight ? a.center : b.center, weight: a.weight + b.weight };
        groups.splice(bj, 1);
      } else break;
    }
    return groups.map(g => g.center);
  }

  function segment(rgba, w, h, centers) {
    const labels = new Int16Array(w * h).fill(-1);
    for (let i = 0; i < w * h; i++) {
      if (rgba[i * 4 + 3] <= 127) continue;
      const px = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]];
      let best = 0, bd = Infinity;
      centers.forEach((c, ci) => {
        const d = dist2(px, c);
        if (d < bd) { bd = d; best = ci; }
      });
      labels[i] = best;
    }
    // majority vote 3x3 to smooth borders / absorb JPEG noise
    const src = Int16Array.from(labels);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (src[i] < 0) continue;
      const counts = new Map();
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const l = src[ny * w + nx];
        if (l >= 0) counts.set(l, (counts.get(l) || 0) + 1);
      }
      let best = src[i], bc = 0;
      counts.forEach((c, l) => { if (c > bc) { bc = c; best = l; } });
      if (bc >= 7) labels[i] = best;
    }
    absorbSpecks(labels, w, h);
    return labels;
  }

  /* Small connected components join their dominant neighbour. */
  function absorbSpecks(labels, w, h) {
    const minArea = Math.max(16, Math.floor(w * h * 0.00012));
    const seen = new Uint8Array(w * h);
    for (let start = 0; start < w * h; start++) {
      if (labels[start] < 0 || seen[start]) continue;
      const label = labels[start], stack = [start], comp = [];
      seen[start] = 1;
      while (stack.length) {
        const i = stack.pop(); comp.push(i);
        const x = i % w, y = (i / w) | 0;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
          const ni = ny * w + nx;
          if (!seen[ni] && labels[ni] === label) { seen[ni] = 1; stack.push(ni); }
        });
      }
      if (comp.length >= minArea) continue;
      const around = new Map();
      comp.forEach(i => {
        const x = i % w, y = (i / w) | 0;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
          const l = labels[ny * w + nx];
          if (l >= 0 && l !== label) around.set(l, (around.get(l) || 0) + 1);
        });
      });
      let best = -1, bc = 0;
      around.forEach((c, l) => { if (c > bc) { bc = c; best = l; } });
      if (best >= 0) comp.forEach(i => { labels[i] = best; });
    }
  }

  /* Boundary tracing: directed cell edges chained into closed loops. */
  function traceLoops(labels, w, h, idx) {
    const edges = new Map(); // "x,y" -> array of [x2,y2]
    const add = (x1, y1, x2, y2) => {
      const key = x1 + ',' + y1;
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key).push([x2, y2]);
    };
    const isIn = (x, y) => x >= 0 && y >= 0 && x < w && y < h && labels[y * w + x] === idx;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!isIn(x, y)) continue;
      if (!isIn(x, y - 1)) add(x, y, x + 1, y);
      if (!isIn(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!isIn(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!isIn(x - 1, y)) add(x, y + 1, x, y);
    }
    const loops = [];
    const dirOf = (a, b) => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
    edges.forEach((outs, key) => {
      while (outs.length) {
        const start = key.split(',').map(Number);
        const loop = [start];
        let cur = start, prevDir = null;
        while (true) {
          const cand = edges.get(cur[0] + ',' + cur[1]);
          if (!cand || !cand.length) break;
          let pick = 0;
          if (prevDir && cand.length > 1) {
            // at pinch points prefer the right turn so loops stay separate
            const score = c => {
              const d = dirOf(cur, c);
              const cross = prevDir[0] * d[1] - prevDir[1] * d[0];
              const dot = prevDir[0] * d[0] + prevDir[1] * d[1];
              return cross > 0 ? 0 : dot > 0 ? 1 : cross < 0 ? 2 : 3;
            };
            cand.forEach((c, i) => { if (score(c) < score(cand[pick])) pick = i; });
          }
          const next = cand.splice(pick, 1)[0];
          prevDir = dirOf(cur, next);
          cur = next;
          if (cur[0] === start[0] && cur[1] === start[1]) break;
          loop.push(cur);
        }
        if (loop.length >= 4) loops.push(loop);
      }
    });
    return loops;
  }

  function simplifyClosed(pts, eps) {
    // drop collinear points first
    let p = pts.filter((pt, i) => {
      const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
      return (pt[0] - a[0]) * (b[1] - pt[1]) !== (pt[1] - a[1]) * (b[0] - pt[0]);
    });
    if (p.length < 4) return p;
    // Douglas-Peucker on a closed ring: anchor at two farthest points
    let ai = 0, bi = 1, bd = -1;
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      const d = (p[i][0] - p[j][0]) ** 2 + (p[i][1] - p[j][1]) ** 2;
      if (d > bd) { bd = d; ai = i; bi = j; }
    }
    const arc = (from, to) => {
      const out = [];
      for (let i = from; ; i = (i + 1) % p.length) { out.push(p[i]); if (i === to) break; }
      return out;
    };
    const dp = line => {
      if (line.length <= 2) return line;
      const [x1, y1] = line[0], [x2, y2] = line[line.length - 1];
      const len = Math.hypot(x2 - x1, y2 - y1) || 1e-9;
      let mi = -1, md = 0;
      for (let i = 1; i < line.length - 1; i++) {
        const d = Math.abs((x2 - x1) * (line[i][1] - y1) - (y2 - y1) * (line[i][0] - x1)) / len;
        if (d > md) { md = d; mi = i; }
      }
      if (md <= eps) return [line[0], line[line.length - 1]];
      return dp(line.slice(0, mi + 1)).concat(dp(line.slice(mi)).slice(1));
    };
    const a1 = dp(arc(ai, bi)), a2 = dp(arc(bi, ai));
    return a1.concat(a2.slice(1, -1));
  }

  const f1 = n => Math.round(n * 10) / 10;

  /* Smooth closed path: quadratic curves through edge midpoints,
   * vertices as control points (straight edges stay straight). */
  function loopToPath(pts, ox, oy, cubic) {
    const n = pts.length;
    const mid = i => [(pts[i][0] + pts[(i + 1) % n][0]) / 2 - ox, (pts[i][1] + pts[(i + 1) % n][1]) / 2 - oy];
    let d = `M ${f1(mid(n - 1)[0])} ${f1(mid(n - 1)[1])}`;
    for (let i = 0; i < n; i++) {
      const c = [pts[i][0] - ox, pts[i][1] - oy], e = mid(i);
      if (cubic) {
        const s = i === 0 ? mid(n - 1) : mid(i - 1);
        const c1 = [s[0] + (2 / 3) * (c[0] - s[0]), s[1] + (2 / 3) * (c[1] - s[1])];
        const c2 = [e[0] + (2 / 3) * (c[0] - e[0]), e[1] + (2 / 3) * (c[1] - e[1])];
        d += ` C ${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(e[0])} ${f1(e[1])}`;
      } else {
        d += ` Q ${f1(c[0])} ${f1(c[1])} ${f1(e[0])} ${f1(e[1])}`;
      }
    }
    return d + ' Z';
  }

  const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

  function trace(rgba, w, h, maxColors) {
    maxColors = Math.max(2, Math.min(16, maxColors | 0 || 8));
    const centers = detectColors(rgba, w, h, maxColors);
    const labels = segment(rgba, w, h, centers);
    const counts = centers.map(() => 0);
    labels.forEach(l => { if (l >= 0) counts[l]++; });
    const order = centers.map((_, i) => i).filter(i => counts[i] > 0)
      .sort((a, b) => counts[b] - counts[a]); // largest region at the bottom
    const layers = order.map((ci, pos) => {
      const loops = traceLoops(labels, w, h, ci)
        .map(loop => simplifyClosed(loop, Math.max(0.45, Math.min(0.8, Math.max(w, h) / 1600))))
        .filter(loop => loop.length >= 3);
      const color = hex(centers[ci]);
      const name = 'layer-' + String(pos + 1).padStart(2, '0');
      const path = loops.map(loop => 'M ' + loop.map(pt => f1(pt[0]) + ' ' + f1(pt[1])).join(' L ') + ' Z').join(' ');
      return { name, color, center: centers[ci], index: ci, regions: loops.length, loops, path };
    }).filter(l => l.regions > 0);
    return { width: w, height: h, labels, layers };
  }

  function layerGroup(layer) {
    return `<g id="${layer.name}" data-color="${layer.color}" aria-label="Color region ${layer.name}">\n<path d="${layer.path}" fill="${layer.color}" fill-rule="evenodd"/>\n</g>`;
  }

  function masterSvg(result) {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${result.width}" height="${result.height}" viewBox="0 0 ${result.width} ${result.height}">\n${result.layers.map(layerGroup).join('\n')}\n</svg>`;
  }

  function layerSvg(result, layer) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${result.width}" height="${result.height}" viewBox="0 0 ${result.width} ${result.height}">\n${layerGroup(layer)}\n</svg>`;
  }

  /* Experimental Alight Motion scene XML, same shape as the bot output:
   * one native path layer per color, geometry scene-centered. */
  function alightMotionXml(result) {
    const { width: w, height: h } = result;
    const shapes = result.layers.map((layer, i) => {
      const d = layer.loops.map(loop => 'M ' + loop.map(pt => f1(pt[0] - w / 2) + ' ' + f1(pt[1] - h / 2)).join(' L ') + ' Z').join(' ');
      return `  <shape id="1800000000000${String(i + 1).padStart(2, '0')}" label="Vector ${String(i + 1).padStart(2, '0')} ${layer.color}" startTime="0" endTime="3000" fillType="color" mediaFillMode="fill">\n    <transform><location value="${(w / 2).toFixed(2)},${(h / 2).toFixed(2)},0.000000" /></transform>\n    <fillColor value="#ff${layer.color.slice(1)}" />\n    <path d="${d}" />\n  </shape>`;
    });
    return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generated by Vectora -->\n<scene title="Vectora" width="${w}" height="${h}" exportWidth="${w}" exportHeight="${h}" precompose="dynamicResolution" bgcolor="#00000000" totalTime="3000" fps="30" modifiedTime="0" amver="1028425" ffver="106" am="com.alightcreative.motion/5.0.273.1028425" amplatform="android" retime="off" retimeAdaptFPS="false">\n${shapes.join('\n')}\n</scene>`;
  }


  /* Alight Motion XML with one shape per separate area (like the bot):
   * a 5-color logo can become 100+ individually animatable layers. */
  function alightMotionXmlRegions(result) {
    const { width: w, height: h } = result;
    const area2 = loop => loop.reduce((a, pt, i) => {
      const q = loop[(i + 1) % loop.length];
      return a + pt[0] * q[1] - q[0] * pt[1];
    }, 0);
    const bbox = loop => loop.reduce((b, pt) => [
      Math.min(b[0], pt[0]), Math.min(b[1], pt[1]),
      Math.max(b[2], pt[0]), Math.max(b[3], pt[1])], [1e9, 1e9, -1e9, -1e9]);
    const shapes = [];
    let n = 0;
    result.layers.forEach(layer => {
      const items = layer.loops.map(loop => ({ loop, a: area2(loop), b: bbox(loop) }));
      const outers = items.filter(it => it.a > 0);
      const holes = items.filter(it => it.a <= 0);
      const groups = (outers.length ? outers : items).map(it => ({ outer: it, holes: [] }));
      holes.forEach(hole => {
        let best = null, bestArea = Infinity;
        groups.forEach(g => {
          const b = g.outer.b, hb = hole.b;
          if (hb[0] >= b[0] && hb[1] >= b[1] && hb[2] <= b[2] && hb[3] <= b[3]) {
            const ar = Math.abs(g.outer.a);
            if (ar < bestArea) { bestArea = ar; best = g; }
          }
        });
        if (best) best.holes.push(hole);
      });
      const minRegion = Math.max(30, w * h * 0.00005);
      groups.forEach(g => {
        if (Math.abs(g.outer.a) / 2 < minRegion) return;
        n++;
        const d = [g.outer].concat(g.holes).map(it => 'M ' + it.loop.map(pt => f1(pt[0] - w / 2) + ' ' + f1(pt[1] - h / 2)).join(' L ') + ' Z').join(' ');
        shapes.push(`  <shape id="1800000000000${String(n).padStart(2, '0')}" label="Vector ${n} ${layer.color}" startTime="0" endTime="3000" fillType="color" mediaFillMode="fill">\n    <transform><location value="${(w / 2).toFixed(2)},${(h / 2).toFixed(2)},0.000000" /></transform>\n    <fillColor value="#ff${layer.color.slice(1)}" />\n    <path d="${d}" />\n  </shape>`);
      });
    });
    return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generated by Vectora -->\n<scene title="Vectora" width="${w}" height="${h}" exportWidth="${w}" exportHeight="${h}" precompose="dynamicResolution" bgcolor="#00000000" totalTime="3000" fps="30" modifiedTime="0" amver="1028425" ffver="106" am="com.alightcreative.motion/5.0.273.1028425" amplatform="android" retime="off" retimeAdaptFPS="false">\n${shapes.join('\n')}\n</scene>`;
  }

  /* Transparent full-canvas RGBA for one layer (browser encodes to PNG). */
  function layerRgba(result, layer) {
    const { width: w, height: h, labels } = result;
    const out = new Uint8ClampedArray(w * h * 4);
    const [r, g, b] = layer.center.map(v => Math.round(v));
    for (let i = 0; i < w * h; i++) {
      if (labels[i] !== layer.index) continue;
      out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
    }
    return out;
  }

  const CRC_TABLE = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = -1;
    for (let i = 0; i < bytes.length; i++) c = (c >>> 8) ^ CRC_TABLE[(c ^ bytes[i]) & 0xFF];
    return (c ^ -1) >>> 0;
  }

  /* Minimal ZIP writer (store method; PNG entries are already compressed). */
  function zipStore(entries) {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let offset = 0;
    entries.forEach(({ name, data }) => {
      const nameBytes = enc.encode(name);
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(8, 0, true); // store
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, nameBytes.length, true);
      chunks.push(new Uint8Array(local.buffer), nameBytes, data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, data.length, true);
      cen.setUint32(24, data.length, true);
      cen.setUint16(28, nameBytes.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), nameBytes);
      offset += 30 + nameBytes.length + data.length;
    });
    const centralSize = central.reduce((a, c) => a + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    const all = chunks.concat(central, [new Uint8Array(end.buffer)]);
    const total = all.reduce((a, c) => a + c.length, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    all.forEach(c => { out.set(c, pos); pos += c.length; });
    return out;
  }

  const api = { trace, masterSvg, layerSvg, alightMotionXml, alightMotionXmlRegions, layerRgba, zipStore, crc32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JexkVector = api;
})(typeof window !== 'undefined' ? window : globalThis);
