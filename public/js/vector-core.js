/* Vectora core — raster-to-vector tracing in the browser.
 * Faithful JS port of the Obscura bot script raster_to_vector.py:
 * bilateral smoothing, flat-color detection in Lab space, Gaussian-vote
 * segmentation, blend absorption, one layer per connected object, and
 * contours fitted with lines + Schneider cubic Beziers keeping corners.
 * No server/Python needed; the image never leaves the user's device. */
(function (global) {
  'use strict';

  const MERGE_DELTA_E = 14.0;   // colors closer than this become one
  const MIN_SHARE = 0.002;      // colors below this share are dropped

  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---- sRGB <-> CIE Lab (D65), OpenCV float scale: L 0..100, a/b ~-127..127 ---- */
  function rgbToLab(r, g, b, out, o) {
    let R = r / 255, G = g / 255, B = b / 255;
    R = R > 0.04045 ? Math.pow((R + 0.055) / 1.055, 2.4) : R / 12.92;
    G = G > 0.04045 ? Math.pow((G + 0.055) / 1.055, 2.4) : G / 12.92;
    B = B > 0.04045 ? Math.pow((B + 0.055) / 1.055, 2.4) : B / 12.92;
    let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
    let y = (R * 0.2126 + G * 0.7152 + B * 0.0722) / 1.00000;
    let z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
    const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    x = f(x); y = f(y); z = f(z);
    out[o] = 116 * y - 16;
    out[o + 1] = 500 * (x - y);
    out[o + 2] = 200 * (y - z);
  }

  function labToRgb(L, a, b) {
    const y = (L + 16) / 116, x = a / 500 + y, z = y - b / 200;
    const inv = t => {
      const t3 = t * t * t;
      return t3 > 0.008856 ? t3 : (t - 16 / 116) / 7.787;
    };
    let R = inv(x) * 0.95047, G = inv(y), B = inv(z) * 1.08883;
    let r = R * 3.2406 + G * -1.5372 + B * -0.4986;
    let g = R * -0.9689 + G * 1.8758 + B * 0.0415;
    let bl = R * 0.0557 + G * -0.2040 + B * 1.0570;
    const enc = t => {
      t = t > 0.0031308 ? 1.055 * Math.pow(t, 1 / 2.4) - 0.055 : 12.92 * t;
      return Math.max(0, Math.min(255, Math.round(t * 255)));
    };
    return [enc(r), enc(g), enc(bl)];
  }

  /* ---- bilateral-ish edge-preserving smoothing ----
   * cv2.bilateralFilter(rgb, 9, 40, 5): full 9x9 kernel, sigmaSpace 5,
   * sigmaColor 40, range weights via lookup table. */
  function bilateral(rgba, w, h) {
    const n = w * h;
    let src = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      src[i * 3] = rgba[i * 4]; src[i * 3 + 1] = rgba[i * 4 + 1]; src[i * 3 + 2] = rgba[i * 4 + 2];
    }
    return bilateralPasses(src, w, h);
  }

  function bilateralPasses(src, w, h) {
    // Full 9x9 kernel like cv2.bilateralFilter(rgb, 9, 40, 5).
    const spatial = new Float32Array(81);
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        spatial[(dy + 4) * 9 + dx + 4] = Math.exp(-(dx * dx + dy * dy) / (2 * 25));
      }
    }
    const rangeLut = new Float32Array(3 * 255 * 255 + 1);
    for (let i = 0; i < rangeLut.length; i++) rangeLut[i] = Math.exp(-i / (2 * 40 * 40));
    const dst = new Float32Array(src.length);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - 4), y1 = Math.min(h - 1, y + 4);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - 4), x1 = Math.min(w - 1, x + 4);
        const o = (y * w + x) * 3;
        const cr = src[o], cg = src[o + 1], cb = src[o + 2];
        let sr = 0, sg = 0, sb = 0, sw = 0;
        for (let ny = y0; ny <= y1; ny++) {
          const srow = (ny - y + 4) * 9 - x + 4;
          let q = (ny * w + x0) * 3;
          for (let nx = x0; nx <= x1; nx++, q += 3) {
            const dr = src[q] - cr, dg = src[q + 1] - cg, db = src[q + 2] - cb;
            const dist2 = Math.min(rangeLut.length - 1, (dr * dr + dg * dg + db * db) | 0);
            const weight = spatial[srow + nx] * rangeLut[dist2];
            sr += src[q] * weight; sg += src[q + 1] * weight; sb += src[q + 2] * weight; sw += weight;
          }
        }
        dst[o] = sr / sw; dst[o + 1] = sg / sw; dst[o + 2] = sb / sw;
      }
    }
    return dst;
  }

  /* ---- connected components (8-connectivity) over same-label pixels ---- */
  function components(labels, w, h) {
    const n = w * h;
    const compId = new Int32Array(n).fill(-1);
    const order = new Int32Array(n);
    const stack = new Int32Array(n);
    const comps = [];
    let orderLen = 0;
    for (let start = 0; start < n; start++) {
      if (labels[start] < 0 || compId[start] >= 0) continue;
      const label = labels[start];
      const id = comps.length;
      let sp = 0, area = 0;
      let minX = w, minY = h, maxX = 0, maxY = 0;
      const begin = orderLen;
      stack[sp++] = start; compId[start] = id;
      while (sp > 0) {
        const i = stack[--sp];
        order[orderLen++] = i; area++;
        const x = i % w, y = (i / w) | 0;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = ny * w + nx;
            if (compId[ni] < 0 && labels[ni] === label) {
              compId[ni] = id; stack[sp++] = ni;
            }
          }
        }
      }
      comps.push({ id, label, area, begin, end: orderLen, minX, minY, maxX, maxY });
    }
    return { compId, order, comps };
  }

  /* Refill dropped pixels from the nearest solid label (multi-source BFS,
   * approximating cv2.distanceTransformWithLabels). */
  function refill(labels, w, h, visible, drop) {
    const n = w * h;
    const queue = new Int32Array(n);
    const seen = new Uint8Array(n);
    let head = 0, tail = 0, anySolid = false, anyDrop = false;
    for (let i = 0; i < n; i++) {
      if (visible[i] && !drop[i]) { seen[i] = 1; queue[tail++] = i; anySolid = true; }
      else if (drop[i]) anyDrop = true;
    }
    if (!anySolid || !anyDrop) return;
    while (head < tail) {
      const i = queue[head++];
      const x = i % w, y = (i / w) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const ni = ny * w + nx;
          if (!seen[ni] && drop[ni]) {
            seen[ni] = 1;
            labels[ni] = labels[i];
            queue[tail++] = ni;
          }
        }
      }
    }
  }

  /* ---- k-means (k-means++ seeding, like cv2.KMEANS_PP_CENTERS) ---- */
  function kmeans(samples, count, k, rng) {
    let best = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const centers = new Float32Array(k * 3);
      const first = Math.floor(rng() * count) * 3;
      centers[0] = samples[first]; centers[1] = samples[first + 1]; centers[2] = samples[first + 2];
      const d2 = new Float64Array(count).fill(Infinity);
      for (let c = 1; c < k; c++) {
        let total = 0;
        const co = (c - 1) * 3;
        for (let i = 0; i < count; i++) {
          const o = i * 3;
          const dr = samples[o] - centers[co], dg = samples[o + 1] - centers[co + 1], db = samples[o + 2] - centers[co + 2];
          const d = dr * dr + dg * dg + db * db;
          if (d < d2[i]) d2[i] = d;
          total += d2[i];
        }
        let pick = count - 1;
        if (total > 0) {
          let r = rng() * total;
          for (let i = 0; i < count; i++) { r -= d2[i]; if (r <= 0) { pick = i; break; } }
        }
        centers[c * 3] = samples[pick * 3];
        centers[c * 3 + 1] = samples[pick * 3 + 1];
        centers[c * 3 + 2] = samples[pick * 3 + 2];
      }
      const labels = new Int32Array(count);
      for (let iter = 0; iter < 30; iter++) {
        for (let i = 0; i < count; i++) {
          const o = i * 3;
          let bi = 0, bd = Infinity;
          for (let c = 0; c < k; c++) {
            const co = c * 3;
            const dr = samples[o] - centers[co], dg = samples[o + 1] - centers[co + 1], db = samples[o + 2] - centers[co + 2];
            const d = dr * dr + dg * dg + db * db;
            if (d < bd) { bd = d; bi = c; }
          }
          labels[i] = bi;
        }
        const sums = new Float64Array(k * 4);
        for (let i = 0; i < count; i++) {
          const o = i * 3, so = labels[i] * 4;
          sums[so] += samples[o]; sums[so + 1] += samples[o + 1]; sums[so + 2] += samples[o + 2]; sums[so + 3]++;
        }
        let shift = 0;
        for (let c = 0; c < k; c++) {
          const so = c * 4, co = c * 3;
          if (!sums[so + 3]) continue;
          const nl = sums[so] / sums[so + 3], na = sums[so + 1] / sums[so + 3], nb = sums[so + 2] / sums[so + 3];
          shift = Math.max(shift, Math.hypot(nl - centers[co], na - centers[co + 1], nb - centers[co + 2]));
          centers[co] = nl; centers[co + 1] = na; centers[co + 2] = nb;
        }
        if (shift < 0.2) break;
      }
      let inertia = 0;
      const weights = new Float64Array(k);
      for (let i = 0; i < count; i++) {
        const o = i * 3, co = labels[i] * 3;
        const dr = samples[o] - centers[co], dg = samples[o + 1] - centers[co + 1], db = samples[o + 2] - centers[co + 2];
        inertia += dr * dr + dg * dg + db * db;
        weights[labels[i]]++;
      }
      if (!best || inertia < best.inertia) best = { centers, weights, inertia };
    }
    const groups = [];
    for (let c = 0; c < k; c++) {
      if (best.weights[c] > 0) {
        groups.push({
          center: [best.centers[c * 3], best.centers[c * 3 + 1], best.centers[c * 3 + 2]],
          weight: best.weights[c]
        });
      }
    }
    return groups;
  }

  /* Pick flat colors in Lab space, ignoring anti-aliased edge pixels.
   * Port of detect_colors(). Returns { lab, centers } with Lab centers. */
  function detectColors(rgb, w, h, visible, maxColors) {
    const n = w * h;
    const lab = new Float32Array(n * 3);
    const gray = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      rgbToLab(rgb[o], rgb[o + 1], rgb[o + 2], lab, o);
      gray[i] = 0.299 * rgb[o] + 0.587 * rgb[o + 1] + 0.114 * rgb[o + 2];
    }
    // morphological gradient 5x5 = dilate - erode (separable min/max, radius 2)
    const tmpMin = new Float32Array(n), tmpMax = new Float32Array(n);
    const grad = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let mn = Infinity, mx = -Infinity;
      for (let d = -2; d <= 2; d++) {
        const v = gray[y * w + Math.max(0, Math.min(w - 1, x + d))];
        if (v < mn) mn = v; if (v > mx) mx = v;
      }
      tmpMin[y * w + x] = mn; tmpMax[y * w + x] = mx;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let mn = Infinity, mx = -Infinity;
      for (let d = -2; d <= 2; d++) {
        const yy = Math.max(0, Math.min(h - 1, y + d)) * w + x;
        if (tmpMin[yy] < mn) mn = tmpMin[yy];
        if (tmpMax[yy] > mx) mx = tmpMax[yy];
      }
      grad[y * w + x] = mx - mn;
    }
    let visibleCount = 0, flatCount = 0;
    const flatIdx = [];
    for (let i = 0; i < n; i++) {
      if (!visible[i]) continue;
      visibleCount++;
      if (grad[i] < 24) { flatIdx.push(i); flatCount++; }
    }
    let pool = flatIdx;
    if (flatCount < visibleCount * 0.1) {
      pool = [];
      for (let i = 0; i < n; i++) if (visible[i]) pool.push(i);
    }
    const rng = mulberry32(0);
    let chosen = pool;
    if (pool.length > 40000) {
      chosen = pool.slice();
      for (let i = 0; i < 40000; i++) {
        const j = i + Math.floor(rng() * (chosen.length - i));
        const t = chosen[i]; chosen[i] = chosen[j]; chosen[j] = t;
      }
      chosen.length = 40000;
    }
    const samples = new Float32Array(chosen.length * 3);
    chosen.forEach((px, i) => {
      samples[i * 3] = lab[px * 3]; samples[i * 3 + 1] = lab[px * 3 + 1]; samples[i * 3 + 2] = lab[px * 3 + 2];
    });
    const k = Math.min(maxColors * 3, chosen.length);
    const groups = kmeans(samples, chosen.length, k, rng);
    // Merge the closest pair until all remaining colors are clearly different.
    while (groups.length > 2) {
      let bi = 0, bj = 1, bd = Infinity;
      for (let i = 0; i < groups.length; i++) {
        for (let j = i + 1; j < groups.length; j++) {
          const a = groups[i].center, b = groups[j].center;
          const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
          if (d < bd) { bd = d; bi = i; bj = j; }
        }
      }
      let smallest = 0;
      groups.forEach((g, i) => { if (g.weight < groups[smallest].weight) smallest = i; });
      if (groups[smallest].weight < chosen.length * MIN_SHARE) {
        groups.splice(smallest, 1);
      } else if (bd < MERGE_DELTA_E || groups.length > maxColors) {
        const a = groups[bi], b = groups[bj];
        // Keep the dominant color instead of averaging into a muddy one.
        groups[bi] = { center: a.weight >= b.weight ? a.center : b.center, weight: a.weight + b.weight };
        groups.splice(bj, 1);
      } else break;
    }
    return { lab, centers: groups.map(g => g.center) };
  }

  /* Label pixels, smooth region borders (Gaussian vote), absorb specks.
   * Port of segment(). */
  function segment(lab, centers, visible, w, h) {
    const n = w * h;
    const labels = new Int16Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      if (!visible[i]) continue;
      const o = i * 3;
      let bi = 0, bd = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const dr = lab[o] - centers[c][0], dg = lab[o + 1] - centers[c][1], db = lab[o + 2] - centers[c][2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bd) { bd = d; bi = c; }
      }
      labels[i] = bi;
    }
    // Gaussian vote: blurred one-hot score per label, argmax wins.
    // Only boundary pixels can change, so score those exactly.
    const sigma = Math.max(0.8, Math.max(w, h) / 2000);
    const radius = Math.max(2, Math.ceil(3 * sigma));
    const kernel = [];
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        kernel.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma))]);
      }
    }
    const src = Int16Array.from(labels);
    const scores = new Float64Array(centers.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!visible[i]) continue;
        let boundary = false;
        for (let dy = -radius; dy <= radius && !boundary; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -radius; dx <= radius; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = ny * w + nx;
            if (visible[ni] && src[ni] !== src[i]) { boundary = true; break; }
          }
        }
        if (!boundary) continue;
        scores.fill(0);
        for (const [dx, dy, weight] of kernel) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const ni = ny * w + nx;
          if (visible[ni]) scores[src[ni]] += weight;
        }
        let bi = src[i], bs = 0;
        for (let c = 0; c < centers.length; c++) {
          if (scores[c] > bs) { bs = scores[c]; bi = c; }
        }
        labels[i] = bi;
      }
    }
    // Orphan specks join the nearest valid label.
    const minArea = Math.max(12, Math.floor(w * h * 0.00002));
    const { order, comps } = components(labels, w, h);
    const orphan = new Uint8Array(n);
    let anyOrphan = false;
    for (const comp of comps) {
      if (comp.area >= minArea) continue;
      anyOrphan = true;
      for (let t = comp.begin; t < comp.end; t++) orphan[order[t]] = 1;
    }
    if (anyOrphan) refill(labels, w, h, visible, orphan);
    for (let i = 0; i < n; i++) if (!visible[i]) labels[i] = -1;
    return labels;
  }

  /* Chamfer distance transform of a boolean mask (approx cv2 DIST_L2). */
  function distanceTransform(mask, w, h) {
    const dist = new Float32Array(w * h);
    const INF = 1e9, D = Math.SQRT2;
    for (let i = 0; i < w * h; i++) dist[i] = mask[i] ? INF : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!dist[i]) continue;
      let m = dist[i];
      if (x > 0) m = Math.min(m, dist[i - 1] + 1);
      if (y > 0) {
        m = Math.min(m, dist[i - w] + 1);
        if (x > 0) m = Math.min(m, dist[i - w - 1] + D);
        if (x < w - 1) m = Math.min(m, dist[i - w + 1] + D);
      }
      dist[i] = m;
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!dist[i]) continue;
      let m = dist[i];
      if (x < w - 1) m = Math.min(m, dist[i + 1] + 1);
      if (y < h - 1) {
        m = Math.min(m, dist[i + w] + 1);
        if (x < w - 1) m = Math.min(m, dist[i + w + 1] + D);
        if (x > 0) m = Math.min(m, dist[i + w - 1] + D);
      }
      dist[i] = m;
    }
    return dist;
  }

  /* Thin/faint components whose color is just a blend of their neighbours
   * (anti-aliasing halos) are dropped and refilled. Port of absorb_blends(). */
  function absorbBlends(labels, visible, centers, w, h) {
    const n = w * h;
    const half = Math.max(w, h) / 400;
    const r = Math.round(half);
    const { compId, order, comps } = components(labels, w, h);
    const drop = new Uint8Array(n);
    const stamp = new Int32Array(n);
    let stampValue = 0;
    const counts = new Float64Array(centers.length);
    for (let i = 0; i < centers.length; i++) {
      const mask = new Uint8Array(n);
      let total = 0;
      for (let p = 0; p < n; p++) if (labels[p] === i) { mask[p] = 1; total++; }
      if (!total) continue;
      const depth = distanceTransform(mask, w, h);
      let eroded = 0;
      for (let p = 0; p < n; p++) if (mask[p] && depth[p] > r) eroded++;
      const faint = total < n * 0.03 && eroded < total * 0.12;
      for (const comp of comps) {
        if (comp.label !== i) continue;
        let deepest = 0;
        for (let t = comp.begin; t < comp.end; t++) {
          if (depth[order[t]] > deepest) deepest = depth[order[t]];
        }
        if (!faint && deepest > half) continue;
        // Neighbour ring: dilate(piece, 5x5) minus piece, visible, other labels.
        stampValue++;
        counts.fill(0);
        let aroundTotal = 0;
        for (let t = comp.begin; t < comp.end; t++) {
          const p = order[t], x = p % w, y = (p / w) | 0;
          for (let dy = -2; dy <= 2; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= h) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx;
              if (nx < 0 || nx >= w) continue;
              const ni = ny * w + nx;
              if (stamp[ni] === stampValue || compId[ni] === comp.id) continue;
              stamp[ni] = stampValue;
              if (visible[ni] && labels[ni] >= 0 && labels[ni] !== i) {
                counts[labels[ni]]++; aroundTotal++;
              }
            }
          }
        }
        if (!aroundTotal) continue;
        const near = [];
        for (let j = 0; j < centers.length; j++) {
          if (counts[j] / aroundTotal > 0.1) near.push(centers[j]);
        }
        // Only a mix of its neighbors counts as edge blur. A real detail has its own color.
        const ci = centers[i];
        let blend = near.some(a => Math.hypot(ci[0] - a[0], ci[1] - a[1], ci[2] - a[2]) < 22);
        for (const a of near) {
          for (const b of near) {
            const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
            const denom = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
            if (denom <= 0) continue;
            let t = ((ci[0] - a[0]) * ab[0] + (ci[1] - a[1]) * ab[1] + (ci[2] - a[2]) * ab[2]) / denom;
            t = Math.max(0, Math.min(1, t));
            const d = Math.hypot(a[0] + t * ab[0] - ci[0], a[1] + t * ab[1] - ci[1], a[2] + t * ab[2] - ci[2]);
            if (d < 12) blend = true;
          }
        }
        if (blend) {
          for (let t = comp.begin; t < comp.end; t++) drop[order[t]] = 1;
        }
      }
    }
    refill(labels, w, h, visible, drop);
    return labels;
  }

  /* ---- contour extraction: directed cell edges chained into closed loops
   * (outer boundaries and holes, even-odd fill). Points are cell corners,
   * ~0.5px outside cv2's pixel-center chains. ---- */
  function traceLoopsMask(mask, lw, lh, ox, oy) {
    const edges = new Map();
    const stride = lw + 1;
    const add = (x1, y1, x2, y2) => {
      const key = y1 * stride + x1;
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key).push(y2 * stride + x2);
    };
    const isIn = (x, y) => x >= 0 && y >= 0 && x < lw && y < lh && mask[y * lw + x];
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      if (!isIn(x, y)) continue;
      if (!isIn(x, y - 1)) add(x, y, x + 1, y);
      if (!isIn(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!isIn(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!isIn(x - 1, y)) add(x, y + 1, x, y);
    }
    const loops = [];
    edges.forEach((outs, key) => {
      while (outs.length) {
        const start = key;
        const loop = [[(start % stride) + ox, ((start / stride) | 0) + oy]];
        let cur = start, prevDir = null;
        while (true) {
          const cand = edges.get(cur);
          if (!cand || !cand.length) break;
          const cx = cur % stride, cy = (cur / stride) | 0;
          let pick = 0;
          if (prevDir && cand.length > 1) {
            // at pinch points prefer the right turn so loops stay separate
            const score = c => {
              const dx = Math.sign((c % stride) - cx), dy = Math.sign(((c / stride) | 0) - cy);
              const cross = prevDir[0] * dy - prevDir[1] * dx;
              const dot = prevDir[0] * dx + prevDir[1] * dy;
              return cross > 0 ? 0 : dot > 0 ? 1 : cross < 0 ? 2 : 3;
            };
            cand.forEach((c, i) => { if (score(c) < score(cand[pick])) pick = i; });
          }
          const next = cand.splice(pick, 1)[0];
          prevDir = [Math.sign((next % stride) - cx), Math.sign(((next / stride) | 0) - cy)];
          cur = next;
          if (cur === start) break;
          loop.push([(cur % stride) + ox, ((cur / stride) | 0) + oy]);
        }
        if (loop.length >= 4) loops.push(loop);
      }
    });
    const area2 = loop => loop.reduce((acc, pt, i) => {
      const q = loop[(i + 1) % loop.length];
      return acc + pt[0] * q[1] - q[0] * pt[1];
    }, 0);
    loops.sort((a, b) => Math.abs(area2(b)) - Math.abs(area2(a)));
    return loops;
  }

  /* ---- Schneider curve fitting (port of fit_cubic) ---- */
  function fitCubic(pts, t1, t2, tolerance, out, depth) {
    const a = pts[0], d = pts[pts.length - 1];
    const chord = Math.hypot(d[0] - a[0], d[1] - a[1]);
    if (pts.length < 4 || depth > 24) {
      out.push([a, [a[0] + t1[0] * chord / 3, a[1] + t1[1] * chord / 3],
        [d[0] + t2[0] * chord / 3, d[1] + t2[1] * chord / 3], d]);
      return;
    }
    const u = new Float64Array(pts.length);
    for (let i = 1; i < pts.length; i++) {
      u[i] = u[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    const length = u[u.length - 1] || 1e-9;
    for (let i = 0; i < u.length; i++) u[i] /= length;
    let error = new Float64Array(pts.length);
    for (let iter = 0; iter < 4; iter++) {
      // Least-squares control-point distances along the end tangents.
      let m00 = 0, m01 = 0, m11 = 0, rhs0 = 0, rhs1 = 0;
      const c1s = new Array(pts.length), c2s = new Array(pts.length), rests = new Array(pts.length);
      for (let i = 0; i < pts.length; i++) {
        const t = u[i], v = 1 - t;
        const c1 = [3 * v * v * t * t1[0], 3 * v * v * t * t1[1]];
        const c2 = [3 * v * t * t * t2[0], 3 * v * t * t * t2[1]];
        const rest = [
          pts[i][0] - (v * v * v + 3 * v * v * t) * a[0] - (t * t * t + 3 * v * t * t) * d[0],
          pts[i][1] - (v * v * v + 3 * v * v * t) * a[1] - (t * t * t + 3 * v * t * t) * d[1]
        ];
        c1s[i] = c1; c2s[i] = c2; rests[i] = rest;
        m00 += c1[0] * c1[0] + c1[1] * c1[1];
        m01 += c1[0] * c2[0] + c1[1] * c2[1];
        m11 += c2[0] * c2[0] + c2[1] * c2[1];
        rhs0 += c1[0] * rest[0] + c1[1] * rest[1];
        rhs1 += c2[0] * rest[0] + c2[1] * rest[1];
      }
      const det = m00 * m11 - m01 * m01;
      let x0, x1;
      if (Math.abs(det) > 1e-9) {
        x0 = (rhs0 * m11 - rhs1 * m01) / det;
        x1 = (m00 * rhs1 - m01 * rhs0) / det;
      } else { x0 = chord / 3; x1 = chord / 3; }
      if (Math.min(x0, x1) <= 0 || Math.max(x0, x1) > Math.min(length, chord * 1.5 + 1)) {
        x0 = chord / 3; x1 = chord / 3;
      }
      const b = [a[0] + t1[0] * x0, a[1] + t1[1] * x0];
      const c = [d[0] + t2[0] * x1, d[1] + t2[1] * x1];
      let maxError = 0;
      for (let i = 0; i < pts.length; i++) {
        const t = u[i], v = 1 - t;
        const px = v * v * v * a[0] + 3 * v * v * t * b[0] + 3 * v * t * t * c[0] + t * t * t * d[0];
        const py = v * v * v * a[1] + 3 * v * v * t * b[1] + 3 * v * t * t * c[1] + t * t * t * d[1];
        error[i] = Math.hypot(px - pts[i][0], py - pts[i][1]);
        if (error[i] > maxError) maxError = error[i];
      }
      if (maxError <= tolerance) {
        out.push([a, b, c, d]);
        return;
      }
      // Move each sample's parameter closer to its nearest point on the curve.
      for (let i = 0; i < pts.length; i++) {
        const t = u[i], v = 1 - t;
        const px = v * v * v * a[0] + 3 * v * v * t * b[0] + 3 * v * t * t * c[0] + t * t * t * d[0];
        const py = v * v * v * a[1] + 3 * v * v * t * b[1] + 3 * v * t * t * c[1] + t * t * t * d[1];
        const first = [
          3 * v * v * (b[0] - a[0]) + 6 * v * t * (c[0] - b[0]) + 3 * t * t * (d[0] - c[0]),
          3 * v * v * (b[1] - a[1]) + 6 * v * t * (c[1] - b[1]) + 3 * t * t * (d[1] - c[1])
        ];
        const second = [
          6 * v * (c[0] - 2 * b[0] + a[0]) + 6 * t * (d[0] - 2 * c[0] + b[0]),
          6 * v * (c[1] - 2 * b[1] + a[1]) + 6 * t * (d[1] - 2 * c[1] + b[1])
        ];
        const diff = [px - pts[i][0], py - pts[i][1]];
        const top = diff[0] * first[0] + diff[1] * first[1];
        const bottom = first[0] * first[0] + first[1] * first[1] + diff[0] * second[0] + diff[1] * second[1];
        const step = Math.abs(bottom) > 1e-9 ? top / bottom : 0;
        u[i] = Math.max(0, Math.min(1, t - step));
      }
    }
    let split = 2, maxError = -1;
    for (let i = 0; i < error.length; i++) {
      if (error[i] > maxError) { maxError = error[i]; split = i; }
    }
    split = Math.max(2, Math.min(split, pts.length - 3));
    const pA = pts[Math.max(split - 3, 0)], pB = pts[Math.min(split + 3, pts.length - 1)];
    let mid = [pA[0] - pB[0], pA[1] - pB[1]];
    const midLen = Math.hypot(mid[0], mid[1]) + 1e-9;
    mid = [mid[0] / midLen, mid[1] / midLen];
    fitCubic(pts.slice(0, split + 1), t1, mid, tolerance, out, depth + 1);
    fitCubic(pts.slice(split), [-mid[0], -mid[1]], t2, tolerance, out, depth + 1);
  }

  /* Direction change (degrees) at every point, arms of k points. */
  function turning(pts, k) {
    const n = pts.length;
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - k + n * 2) % n], next = pts[(i + k) % n];
      const bx = pts[i][0] - prev[0], by = pts[i][1] - prev[1];
      const ax = next[0] - pts[i][0], ay = next[1] - pts[i][1];
      const denom = Math.hypot(bx, by) * Math.hypot(ax, ay) + 1e-9;
      const cosine = Math.max(-1, Math.min(1, (bx * ax + by * ay) / denom));
      out[i] = Math.acos(cosine) * 180 / Math.PI;
    }
    return out;
  }

  /* Fit a pixel contour with lines and cubic Beziers, keeping real corners
   * sharp. Port of smooth_contour(). Returns list of [a,b,c,d] curves. */
  function smoothContour(contour, tolerance) {
    tolerance = tolerance || 1.3;
    const n = contour.length;
    if (n < 8) return [];
    const kernel = [];
    let kernelSum = 0;
    for (let d = -3; d <= 3; d++) {
      const v = Math.exp(-0.5 * Math.pow(d / 1.2, 2));
      kernel.push(v); kernelSum += v;
    }
    const soft = new Array(n);
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0;
      for (let d = -3; d <= 3; d++) {
        const p = contour[(i + d + n) % n];
        const weight = kernel[d + 3] / kernelSum;
        x += p[0] * weight; y += p[1] * weight;
      }
      soft[i] = [x, y];
    }
    // A corner keeps about the same angle when measured wider; an arc keeps growing.
    const k = Math.max(2, Math.min(7, Math.floor(n / 16)));
    const near = turning(soft, k), far = turning(soft, k * 3);
    const byNear = Array.from({ length: n }, (_, i) => i).sort((a, b) => near[b] - near[a]);
    const corners = [];
    for (const i of byNear) {
      if (near[i] > 38 && near[i] > far[i] * 0.6 &&
          corners.every(j => Math.min(Math.abs(i - j), n - Math.abs(i - j)) > k)) {
        corners.push(i);
      }
    }
    const sharp = new Set(corners);
    // Smoothing must not shave the corner tips off.
    for (const i of sharp) {
      for (let o = -3; o <= 3; o++) {
        const j = (i + o + n) % n;
        const weight = 1 - Math.abs(o) / 4;
        soft[j] = [
          soft[j][0] * (1 - weight) + contour[j][0] * weight,
          soft[j][1] * (1 - weight) + contour[j][1] * weight
        ];
      }
    }
    const pts = soft;
    let cuts = Array.from(sharp).sort((a, b) => a - b);
    if (cuts.length < 2) {
      const start = cuts.length ? cuts[0] : 0;
      const set = new Set(cuts);
      for (let q = 0; q < 3; q++) set.add((start + Math.floor(n * q / 3)) % n);
      cuts = Array.from(set).sort((a, b) => a - b);
    }
    const tangent = (i, direction) => {
      let v;
      if (sharp.has(i)) {
        const p1 = pts[(i + direction * Math.max(3, k) + n * 2) % n];
        const p2 = pts[(i + direction + n) % n];
        v = [p1[0] - p2[0], p1[1] - p2[1]];
      } else {
        const p1 = pts[(i + 3) % n], p2 = pts[(i - 3 + n) % n];
        v = [(p1[0] - p2[0]) * direction, (p1[1] - p2[1]) * direction];
      }
      const len = Math.hypot(v[0], v[1]) + 1e-9;
      return [v[0] / len, v[1] / len];
    };
    const curves = [];
    for (let index = 0; index < cuts.length; index++) {
      const start = cuts[index];
      const end = cuts[(index + 1) % cuts.length];
      const span = [];
      const total = (end - start + n) % n;
      for (let t = 0; t <= total; t++) span.push(pts[(start + t) % n]);
      const a = span[0], d = span[span.length - 1];
      const chord = [d[0] - a[0], d[1] - a[1]];
      const length = Math.hypot(chord[0], chord[1]);
      let offMax = 0;
      for (const p of span) {
        const off = Math.abs(chord[0] * (p[1] - a[1]) - chord[1] * (p[0] - a[0])) / (length + 1e-9);
        if (off > offMax) offMax = off;
      }
      if (length > 6 && offMax <= tolerance * 1.2) { // straight edge stays straight
        curves.push([a, [a[0] + chord[0] / 3, a[1] + chord[1] / 3],
          [d[0] - chord[0] / 3, d[1] - chord[1] / 3], d]);
      } else {
        fitCubic(span, tangent(start, 1), tangent(end, -1), tolerance, curves, 0);
      }
    }
    return curves;
  }

  const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

  function curvesToPath(shapes, ox, oy, decimals) {
    const f = v => v.toFixed(decimals);
    return shapes.map(curves => {
      const parts = ['M' + f(curves[0][0][0] - ox) + ' ' + f(curves[0][0][1] - oy)];
      for (const [, b, c, d] of curves) {
        parts.push('C' + f(b[0] - ox) + ' ' + f(b[1] - oy) + ' ' +
          f(c[0] - ox) + ' ' + f(c[1] - oy) + ' ' + f(d[0] - ox) + ' ' + f(d[1] - oy));
      }
      parts.push('Z');
      return parts.join(' ');
    }).join(' ');
  }

  /* Main entry: trace(rgba, w, h, maxColors).
   * layers = one per connected object, largest color first (bottom of stack),
   * exactly like the bot. palette = per-color summary for UI chips. */
  function trace(rgba, w, h, maxColors) {
    maxColors = Math.max(2, Math.min(16, maxColors | 0 || 8));
    const n = w * h;
    const visible = new Uint8Array(n);
    let anyVisible = false;
    for (let i = 0; i < n; i++) {
      if (rgba[i * 4 + 3] > 127) { visible[i] = 1; anyVisible = true; }
    }
    if (!anyVisible) throw new Error('Gambar transparan seluruhnya');
    // Bilateral filtering removes JPEG noise and texture but keeps edges crisp.
    const rgb = bilateral(rgba, w, h);
    const { lab, centers } = detectColors(rgb, w, h, visible, maxColors);
    const labels = absorbBlends(segment(lab, centers, visible, w, h), visible, centers, w, h);
    const paletteRgb = centers.map(c => labToRgb(c[0], c[1], c[2]));

    const counts = centers.map(() => 0);
    for (let i = 0; i < n; i++) if (labels[i] >= 0) counts[labels[i]]++;
    // Largest region goes to the bottom of the stack.
    const order = centers.map((_, i) => i).filter(i => counts[i] > 0)
      .sort((a, b) => counts[b] - counts[a]);
    const positionOf = new Int16Array(centers.length).fill(-1);
    order.forEach((ci, pos) => { positionOf[ci] = pos; });

    const { compId, order: pixelOrder, comps } = components(labels, w, h);
    const layers = [];
    const objectsPerColor = centers.map(() => 0);
    for (const paletteIndex of order) {
      const position = positionOf[paletteIndex];
      for (const comp of comps) {
        if (comp.label !== paletteIndex) continue;
        // Tuck each layer slightly under the ones above it to hide hairline gaps:
        // mask = base | (dilate(base, 5x5) & colors above), in a local window.
        const x0 = Math.max(0, comp.minX - 3), y0 = Math.max(0, comp.minY - 3);
        const x1 = Math.min(w - 1, comp.maxX + 3), y1 = Math.min(h - 1, comp.maxY + 3);
        const lw = x1 - x0 + 1, lh = y1 - y0 + 1;
        const mask = new Uint8Array(lw * lh);
        for (let t = comp.begin; t < comp.end; t++) {
          const p = pixelOrder[t], x = p % w, y = (p / w) | 0;
          mask[(y - y0) * lw + (x - x0)] = 1;
          for (let dy = -2; dy <= 2; dy++) {
            const ny = y + dy;
            if (ny < y0 || ny > y1) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = x + dx;
              if (nx < x0 || nx > x1) continue;
              const ni = ny * w + nx;
              if (visible[ni] && labels[ni] >= 0 && positionOf[labels[ni]] > position) {
                mask[(ny - y0) * lw + (nx - x0)] = 1;
              }
            }
          }
        }
        const loopsAll = traceLoopsMask(mask, lw, lh, x0, y0);
        const loops = [], shapes = [];
        for (const loop of loopsAll) {
          const curves = smoothContour(loop);
          if (curves.length) { loops.push(loop); shapes.push(curves); }
        }
        if (!shapes.length) continue;
        const maskPixels = [];
        for (let ly = 0; ly < lh; ly++) {
          for (let lx = 0; lx < lw; lx++) {
            if (mask[ly * lw + lx]) maskPixels.push((ly + y0) * w + (lx + x0));
          }
        }
        const center = paletteRgb[paletteIndex];
        const color = hex(center);
        const layerNum = layers.length + 1;
        layers.push({
          name: 'layer-' + String(layerNum).padStart(2, '0'),
          color,
          center,
          index: paletteIndex,
          regions: shapes.length,
          loops,
          curves: shapes,
          path: curvesToPath(shapes, 0, 0, 1),
          maskPixels: Int32Array.from(maskPixels),
          area: comp.area
        });
        objectsPerColor[paletteIndex]++;
      }
    }
    const palette = order.map(ci => ({
      color: hex(paletteRgb[ci]),
      center: paletteRgb[ci],
      index: ci,
      count: counts[ci],
      objects: objectsPerColor[ci]
    }));
    return { width: w, height: h, labels, layers, palette };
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

  /* Alight Motion scene XML, same shape as the bot output: one native path
   * layer per object, geometry scene-centered, real cubic curves. */
  function alightMotionXml(result) {
    const { width: w, height: h } = result;
    const shapes = result.layers.map((layer, i) => {
      const layerNum = i + 1;
      const d = curvesToPath(layer.curves, w / 2, h / 2, 2);
      return `  <shape id="1800000000000${String(layerNum).padStart(2, '0')}" label="Vector ${String(layerNum).padStart(2, '0')} ${layer.color}" startTime="0" endTime="3000" fillType="color" mediaFillMode="fill">\n    <transform><location value="${(w / 2).toFixed(2)},${(h / 2).toFixed(2)},0.000000" /></transform>\n    <fillColor value="#ff${layer.color.slice(1)}" />\n    <path d="${d}" />\n  </shape>`;
    });
    return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generated by Vectora -->\n<scene title="Vectora" width="${w}" height="${h}" exportWidth="${w}" exportHeight="${h}" precompose="dynamicResolution" bgcolor="#00000000" totalTime="3000" fps="30" modifiedTime="0" amver="1028425" ffver="106" am="com.alightcreative.motion/5.0.273.1028425" amplatform="android" retime="off" retimeAdaptFPS="false">\n${shapes.join('\n')}\n</scene>`;
  }

  /* Transparent full-canvas RGBA for one object layer (browser encodes PNG). */
  function layerRgba(result, layer) {
    const { width: w, height: h, labels } = result;
    const out = new Uint8ClampedArray(w * h * 4);
    const [r, g, b] = layer.center.map(v => Math.round(v));
    if (layer.maskPixels) {
      for (const i of layer.maskPixels) {
        out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
      }
    } else {
      for (let i = 0; i < w * h; i++) {
        if (labels[i] !== layer.index) continue;
        out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
      }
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

  const api = {
    trace, masterSvg, layerSvg, alightMotionXml,
    alightMotionXmlRegions: alightMotionXml,
    layerRgba, zipStore, crc32
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.JexkVector = api;
})(typeof window !== 'undefined' ? window : globalThis);
