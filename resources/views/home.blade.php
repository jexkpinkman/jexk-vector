<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Vectora — Raster ke Vector</title>
<meta name="description" content="Vectora by JexkCode. Ubah gambar jadi SVG tajam di ukuran berapa pun, dengan layer terpisah per warna.">
<style>
*{box-sizing:border-box}body{margin:0;background:#050505;color:#f4f4f5;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
.wrap{max-width:880px;margin:0 auto;padding:28px 18px 60px}
a{color:#fff}.brand{display:flex;justify-content:space-between;align-items:center;margin-bottom:42px}
.logo{font-weight:900;letter-spacing:.28em}.logo span{opacity:.45}
.back{font-size:13px;color:#a1a1aa;text-decoration:none;border:1px solid #27272a;padding:9px 14px;border-radius:999px}
h1{font-size:clamp(38px,8vw,72px);line-height:.95;margin:0 0 14px;letter-spacing:-.04em}
.sub{color:#a1a1aa;max-width:560px;line-height:1.6;margin:0 0 28px}
.card{background:#0a0a0d;border:1px solid #1f1f23;border-radius:24px;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.06)}
.drop{border:1.5px dashed #3f3f46;border-radius:18px;padding:34px 18px;text-align:center;cursor:pointer;transition:border-color .2s,background .2s}
.drop:hover,.drop.over{border-color:#a1a1aa;background:#101013}
.drop b{display:block;font-size:17px;margin-bottom:6px}.drop span{color:#71717a;font-size:13px}
.goo{width:54px;height:54px;margin:0 auto 14px;background:radial-gradient(circle at 35% 30%,#26262c,#000 70%);border:1px solid rgba(255,255,255,.16);border-radius:58% 42% 55% 45%/48% 60% 40% 52%;animation:morph 2.6s ease-in-out infinite;box-shadow:inset 0 2px 6px rgba(255,255,255,.14)}
@keyframes morph{0%,100%{border-radius:58% 42% 55% 45%/48% 60% 40% 52%}50%{border-radius:45% 55% 48% 52%/58% 44% 56% 42%}}
.row{display:flex;align-items:center;gap:14px;margin-top:18px;flex-wrap:wrap}
.row label{font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#a1a1aa}
input[type=range]{flex:1;accent-color:#f4f4f5;min-width:140px}
.pill{background:#18181b;border:1px solid #27272a;border-radius:999px;padding:7px 14px;font-weight:800;font-size:14px}
.btn{margin-top:16px;width:100%;background:#f4f4f5;color:#050505;border:0;border-radius:999px;padding:16px;font-weight:800;font-size:15px;cursor:pointer}
.btn:active{transform:scale(.985)}.btn:disabled{opacity:.45;cursor:wait}
.btn.dark{background:#101013;color:#f4f4f5;border:1px solid #2a2a2e}
.err{color:#fca5a5;font-size:13px;margin-top:10px;min-height:16px}
.previews{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:22px}
@media(max-width:640px){.previews{grid-template-columns:1fr}}
.prev{background:#0a0a0d;border:1px solid #1f1f23;border-radius:20px;padding:14px}
.prev h3{margin:0 0 10px;font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#a1a1aa}
.stage{border-radius:14px;min-height:180px;display:flex;align-items:center;justify-content:center;background:repeating-conic-gradient(#17171a 0 25%,#101013 0 50%) 0 0/22px 22px;overflow:hidden}
.stage img,.stage svg{max-width:100%;max-height:420px;display:block}
.layers{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.chip{display:flex;align-items:center;gap:8px;background:#101013;border:1px solid #232328;border-radius:999px;padding:7px 13px 7px 8px;font-size:13px;color:#d4d4d8}
.sw{width:18px;height:18px;border-radius:50%;border:1px solid rgba(255,255,255,.25)}
.meta{color:#a1a1aa;font-size:13px;margin-top:14px;line-height:1.6}
.note{color:#71717a;font-size:12.5px;line-height:1.65;margin-top:22px}
.hidden{display:none}
footer{margin-top:44px;color:#52525b;font-size:12px;letter-spacing:.14em;text-transform:uppercase}
</style>
</head>
<body>
<div class="wrap">
  <div class="brand">
    <div class="logo">VECTOR<span>A</span></div>
    <a class="back" href="https://jexkcode.web.id">← Portfolio</a>
  </div>
  <h1>Raster jadi<br>vector.</h1>
  <p class="sub">Upload logo atau ilustrasi, hasilnya SVG tajam di ukuran berapa pun dengan layer terpisah per warna — siap diedit atau dianimasikan per layer.</p>

  <div class="card">
    <div class="drop" id="drop">
      <div class="goo"></div>
      <b>Tap atau jatuhkan gambar di sini</b>
      <span>PNG, JPG, atau WebP. Paling bagus untuk logo dan ilustrasi warna rata.</span>
    </div>
    <input type="file" id="file" accept="image/*" class="hidden">
    <div class="row">
      <label for="colors">Jumlah warna</label>
      <input type="range" id="colors" min="2" max="16" step="1" value="8" disabled>
      <div class="pill" id="colorsVal">Auto</div>
    </div>
    <button class="btn" id="run" disabled>Vector-kan</button>
    <div class="err" id="err"></div>
  </div>

  <div id="result" class="hidden">
    <div class="previews">
      <div class="prev"><h3>Asli</h3><div class="stage"><img id="origImg" alt="Gambar asli"></div></div>
      <div class="prev"><h3>Hasil Vector</h3><div class="stage" id="svgStage"></div></div>
    </div>
    <div class="layers" id="layers"></div>
    <p class="meta" id="meta"></p>
    <button class="btn" id="dlXmlRegions">Unduh XML Alight Motion — per area</button>
    <button class="btn dark" id="dlSvg">Unduh SVG Master</button>
    <button class="btn dark" id="dlZip">Unduh ZIP Layer (PNG transparan + SVG per warna)</button>
    <button class="btn dark" id="dlXml">Unduh XML Alight Motion — per warna</button>
    <p class="note">Layer PNG dan SVG di dalam ZIP sejajar dalam satu kanvas, tinggal ditumpuk lalu dianimasikan per warna. Warna yang mirip otomatis digabung dan bintik kecil dibersihkan supaya hasilnya rapi.</p>
  </div>

  <footer>Vectora · by JexkCode</footer>
</div>

<script src="/js/vector-core.js?v=5"></script>
<script>
(function () {
  var drop = document.getElementById('drop'), file = document.getElementById('file');
  var colors = document.getElementById('colors'), colorsVal = document.getElementById('colorsVal');
  var run = document.getElementById('run'), err = document.getElementById('err');
  var resultBox = document.getElementById('result');
  var bitmap = null, result = null, baseName = 'vector';

  var autoColors = true;
  colorsVal.style.cursor = 'pointer';
  colorsVal.title = 'Tap untuk ganti Auto / manual';
  colorsVal.addEventListener('click', function () {
    autoColors = !autoColors;
    colors.disabled = autoColors;
    colorsVal.textContent = autoColors ? 'Auto' : colors.value;
    if (bitmap) process();
  });
  colors.addEventListener('input', function () { if (!autoColors) colorsVal.textContent = colors.value; });
  drop.addEventListener('click', function () { file.click(); });
  ['dragover', 'dragenter'].forEach(function (e) {
    drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach(function (e) {
    drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.remove('over'); });
  });
  drop.addEventListener('drop', function (ev) {
    if (ev.dataTransfer.files.length) load(ev.dataTransfer.files[0]);
  });
  file.addEventListener('change', function () { if (file.files.length) load(file.files[0]); });

  function load(f) {
    err.textContent = '';
    if (!/^image\//.test(f.type)) { err.textContent = 'File itu bukan gambar.'; return; }
    if (f.size > 15 * 1024 * 1024) { err.textContent = 'Ukuran gambar maksimal 15 MB.'; return; }
    baseName = (f.name.replace(/\.[^.]+$/, '') || 'vector').replace(/[^\w-]+/g, '-');
    var url = URL.createObjectURL(f);
    var img = new Image();
    img.onload = function () {
      bitmap = img;
      document.getElementById('origImg').src = url;
      run.disabled = false;
      process();
    };
    img.onerror = function () { err.textContent = 'Gambar gagal dibaca, coba file lain.'; };
    img.src = url;
  }

  run.addEventListener('click', process);
  colors.addEventListener('change', function () { if (bitmap) process(); });

  function process() {
    if (!bitmap) return;
    run.disabled = true;
    run.textContent = 'Melacak…';
    err.textContent = '';
    setTimeout(function () {
      try {
        var scale = Math.min(1, 1080 / Math.max(bitmap.naturalWidth, bitmap.naturalHeight));
        var w = Math.max(1, Math.round(bitmap.naturalWidth * scale));
        var h = Math.max(1, Math.round(bitmap.naturalHeight * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bitmap, 0, 0, w, h);
        var data = ctx.getImageData(0, 0, w, h).data;
        var nColors = autoColors ? detectColors(data) : Number(colors.value);
        if (autoColors) colorsVal.textContent = 'Auto · ' + nColors;
        result = window.JexkVector.trace(data, w, h, nColors);
        document.getElementById('svgStage').innerHTML = window.JexkVector.masterSvg(result);
        var layers = document.getElementById('layers');
        layers.innerHTML = '';
        result.layers.forEach(function (l) {
          var chip = document.createElement('div');
          chip.className = 'chip';
          chip.innerHTML = '<span class="sw" style="background:' + l.color + '"></span>' +
            l.name + ' ' + l.color + ' · ' + l.regions + ' area';
          layers.appendChild(chip);
        });
        var regions = result.layers.reduce(function (a, l) { return a + l.regions; }, 0);
        document.getElementById('meta').textContent =
          result.layers.length + ' layer warna · ' + regions + ' area terdeteksi · kanvas ' + w + '×' + h + '.';
        document.getElementById('dlXmlRegions').textContent = 'Unduh XML Alight Motion — per area (' + regions + ' layer)';
        document.getElementById('dlXml').textContent = 'Unduh XML Alight Motion — per warna (' + result.layers.length + ' layer)';
        resultBox.classList.remove('hidden');
      } catch (e) {
        err.textContent = 'Gagal mem-vector gambar: ' + e.message;
      }
      run.disabled = false;
      run.textContent = 'Vector-kan';
    }, 30);
  }

  function detectColors(data) {
    var buckets = {}, total = 0;
    for (var i = 0; i < data.length; i += 16) {
      if (data[i + 3] < 128) continue;
      var key = (data[i] >> 4) + ',' + (data[i + 1] >> 4) + ',' + (data[i + 2] >> 4);
      buckets[key] = (buckets[key] || 0) + 1;
      total++;
    }
    if (!total) return 8;
    var counts = Object.keys(buckets).map(function (k) { return buckets[k]; }).sort(function (a, b) { return b - a; });
    var covered = 0, n = 0;
    while (n < counts.length && n < 16 && covered / total < 0.985 && counts[n] / total > 0.004) {
      covered += counts[n]; n++;
    }
    return Math.max(2, Math.min(16, n || 2));
  }

  function download(name, blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  var enc = new TextEncoder();
  document.getElementById('dlSvg').addEventListener('click', function () {
    if (result) download(baseName + '.svg', new Blob([window.JexkVector.masterSvg(result)], { type: 'image/svg+xml' }));
  });
  document.getElementById('dlXml').addEventListener('click', function () {
    if (result) download('alight-motion-project.xml', new Blob([window.JexkVector.alightMotionXml(result)], { type: 'application/xml' }));
  });
  document.getElementById('dlXmlRegions').addEventListener('click', function () {
    if (result) download('alight-motion-per-area.xml', new Blob([window.JexkVector.alightMotionXmlRegions(result)], { type: 'application/xml' }));
  });
  document.getElementById('dlZip').addEventListener('click', function () {
    if (!result) return;
    var entries = [
      { name: 'vector.svg', data: enc.encode(window.JexkVector.masterSvg(result)) },
      { name: 'alight-motion-project.xml', data: enc.encode(window.JexkVector.alightMotionXml(result)) },
      { name: 'README.txt', data: enc.encode('Vectora — layer per warna\n\n- vector.svg: hasil tracing lengkap, grup terpisah per warna.\n- layer-NN.svg: satu warna per file, bisa diedit.\n- layer-NN.png: PNG transparan sejajar satu kanvas untuk layer Alight Motion.\n- alight-motion-project.xml: scene XML untuk Alight Motion.\n') }
    ];
    var pending = result.layers.length;
    result.layers.forEach(function (layer) {
      entries.push({ name: layer.name + '.svg', data: enc.encode(window.JexkVector.layerSvg(result, layer)) });
      var canvas = document.createElement('canvas');
      canvas.width = result.width; canvas.height = result.height;
      var ctx = canvas.getContext('2d');
      ctx.putImageData(new ImageData(window.JexkVector.layerRgba(result, layer), result.width, result.height), 0, 0);
      canvas.toBlob(function (blob) {
        blob.arrayBuffer().then(function (buf) {
          entries.push({ name: layer.name + '.png', data: new Uint8Array(buf) });
          if (--pending === 0) {
            download(baseName + '-layers.zip',
              new Blob([window.JexkVector.zipStore(entries)], { type: 'application/zip' }));
          }
        });
      }, 'image/png');
    });
  });
})();
</script>
</body>
</html>
