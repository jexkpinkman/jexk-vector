<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Vectora — Raster to Vector</title>
<meta name="description" content="Vectora by JexkCode. Turn images into crisp SVG at any size, with a separate layer for every object.">
<style>
:root{--bg:#050505;--panel:#0a0a0d;--line:rgba(255,255,255,.1);--text:#f4f4f5;--muted:#a1a1aa;--dim:#71717a}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;min-height:100vh;overflow-x:hidden;-webkit-font-smoothing:antialiased}
body::before{content:'';position:fixed;inset:0;pointer-events:none;background:radial-gradient(70% 45% at 50% -5%,rgba(255,255,255,.09),transparent 70%),radial-gradient(45% 35% at 85% 30%,rgba(255,255,255,.035),transparent 70%),radial-gradient(40% 30% at 10% 75%,rgba(255,255,255,.025),transparent 70%)}
body::after{content:'';position:fixed;inset:0;pointer-events:none;background-image:linear-gradient(rgba(255,255,255,.022) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.022) 1px,transparent 1px);background-size:56px 56px;-webkit-mask-image:radial-gradient(75% 55% at 50% 0%,#000 30%,transparent 100%);mask-image:radial-gradient(75% 55% at 50% 0%,#000 30%,transparent 100%)}
.wrap{position:relative;z-index:1;max-width:880px;margin:0 auto;padding:28px 18px 60px}
a{color:#fff}
@keyframes fadeUp{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
.fade{animation:fadeUp .7s cubic-bezier(.32,.72,0,1) both}
.d1{animation-delay:.08s}.d2{animation-delay:.16s}.d3{animation-delay:.24s}
.brand{display:flex;justify-content:space-between;align-items:center;margin-bottom:52px}
.logo{font-weight:900;letter-spacing:.28em;font-size:15px}.logo span{opacity:.45}
.back{font-size:13px;color:var(--muted);text-decoration:none;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);padding:9px 15px;border-radius:999px;transition:.25s}
.back:hover{color:#fff;border-color:rgba(255,255,255,.35);background:rgba(255,255,255,.07);box-shadow:0 6px 22px rgba(255,255,255,.08)}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:11px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--muted);border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);border-radius:999px;padding:7px 14px;margin-bottom:20px}
.eyebrow i{width:6px;height:6px;border-radius:50%;background:#f4f4f5;box-shadow:0 0 10px rgba(255,255,255,.9);animation:pulse 2.4s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
h1{font-size:clamp(42px,8.5vw,76px);line-height:.95;margin:0 0 16px;letter-spacing:-.04em;font-weight:900}
h1 .grad{background:linear-gradient(180deg,#fff 30%,#8a8a93 115%);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{color:var(--muted);max-width:560px;line-height:1.65;margin:0 0 22px;font-size:15.5px}
.feats{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 30px}
.feat{font-size:12px;font-weight:600;color:#d4d4d8;border:1px solid rgba(255,255,255,.1);background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.015));border-radius:999px;padding:7px 13px;box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}
.card{position:relative;background:linear-gradient(180deg,#101014,#0a0a0d 55%);border:1px solid rgba(255,255,255,.1);border-radius:24px;padding:22px;box-shadow:0 30px 70px rgba(0,0,0,.6),0 0 0 1px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.09)}
.card::before{content:'';position:absolute;inset:-1px;border-radius:24px;padding:1px;background:linear-gradient(180deg,rgba(255,255,255,.22),transparent 35%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none}
.drop{border:1.5px dashed rgba(255,255,255,.22);border-radius:18px;padding:38px 18px;text-align:center;cursor:pointer;background:radial-gradient(60% 90% at 50% 0%,rgba(255,255,255,.045),transparent 70%);transition:border-color .25s,background .25s,box-shadow .25s,transform .25s}
.drop:hover,.drop.over{border-color:rgba(255,255,255,.55);background:radial-gradient(60% 90% at 50% 0%,rgba(255,255,255,.09),transparent 70%);box-shadow:0 0 0 4px rgba(255,255,255,.04),0 18px 44px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.08)}
.drop.over{transform:scale(1.008)}
.drop b{display:block;font-size:17px;margin-bottom:6px}.drop span{color:var(--dim);font-size:13px;line-height:1.55}
.goo{width:56px;height:56px;margin:0 auto 16px;background:radial-gradient(circle at 35% 28%,#3a3a42,#0a0a0c 72%);border:1px solid rgba(255,255,255,.2);border-radius:58% 42% 55% 45%/48% 60% 40% 52%;animation:morph 3.2s ease-in-out infinite;box-shadow:inset 0 3px 8px rgba(255,255,255,.22),inset 0 -8px 14px rgba(0,0,0,.75),0 14px 30px rgba(0,0,0,.65),0 0 26px rgba(255,255,255,.07)}
@keyframes morph{0%,100%{border-radius:58% 42% 55% 45%/48% 60% 40% 52%;transform:translateY(0)}50%{border-radius:45% 55% 48% 52%/58% 44% 56% 42%;transform:translateY(-3px)}}
.row{display:flex;align-items:center;gap:14px;margin-top:20px;flex-wrap:wrap}
.row label{font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:var(--muted);font-weight:600}
input[type=range]{flex:1;min-width:140px;-webkit-appearance:none;appearance:none;height:4px;border-radius:999px;background:linear-gradient(90deg,rgba(255,255,255,.55),rgba(255,255,255,.14));outline:none;cursor:pointer}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;border-radius:50%;background:#f4f4f5;border:1px solid rgba(0,0,0,.4);box-shadow:0 3px 12px rgba(0,0,0,.6),0 0 0 4px rgba(255,255,255,.06);transition:box-shadow .2s}
input[type=range]::-webkit-slider-thumb:hover{box-shadow:0 3px 12px rgba(0,0,0,.6),0 0 0 7px rgba(255,255,255,.1)}
input[type=range]::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:#f4f4f5;border:1px solid rgba(0,0,0,.4);box-shadow:0 3px 12px rgba(0,0,0,.6)}
input[type=range]:disabled{opacity:.4;cursor:default}
.pill{background:linear-gradient(180deg,#1c1c21,#141418);border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:7px 15px;font-weight:800;font-size:14px;box-shadow:inset 0 1px 0 rgba(255,255,255,.08);transition:.25s;user-select:none}
.pill:hover{border-color:rgba(255,255,255,.35)}
.btn{margin-top:16px;width:100%;background:linear-gradient(180deg,#fff,#e4e4e7);color:#050505;border:0;border-radius:999px;padding:16px;font-weight:800;font-size:15px;cursor:pointer;box-shadow:0 12px 32px rgba(255,255,255,.12),inset 0 1px 0 #fff;transition:transform .25s,box-shadow .25s,opacity .25s}
.btn:hover:not(:disabled){transform:translateY(-2px);box-shadow:0 16px 40px rgba(255,255,255,.2),inset 0 1px 0 #fff}
.btn:active:not(:disabled){transform:scale(.985)}.btn:disabled{opacity:.4;cursor:wait;box-shadow:none}
.btn.dark{background:rgba(255,255,255,.04);color:var(--text);border:1px solid rgba(255,255,255,.12);box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
.btn.dark:hover:not(:disabled){background:rgba(255,255,255,.09);border-color:rgba(255,255,255,.28);box-shadow:0 12px 30px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.1)}
.btn:focus-visible,.back:focus-visible,.drop:focus-visible{outline:2px solid rgba(255,255,255,.7);outline-offset:3px}
.err{color:#fca5a5;font-size:13px;margin-top:10px;min-height:16px}
#result{animation:fadeUp .6s cubic-bezier(.32,.72,0,1) both}
.previews{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:22px}
@media(max-width:640px){.previews{grid-template-columns:1fr}.brand{margin-bottom:40px}}
.prev{background:linear-gradient(180deg,#0e0e12,#0a0a0d);border:1px solid rgba(255,255,255,.09);border-radius:20px;padding:14px;box-shadow:0 22px 50px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.07)}
.prev h3{margin:0 0 10px;font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:var(--muted)}
.stage{border-radius:14px;min-height:180px;display:flex;align-items:center;justify-content:center;background:repeating-conic-gradient(#17171b 0 25%,#0f0f12 0 50%) 0 0/22px 22px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.05),inset 0 14px 30px rgba(0,0,0,.35)}
.stage img,.stage svg{max-width:100%;max-height:420px;display:block}
.layers{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.chip{display:flex;align-items:center;gap:8px;background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.015));border:1px solid rgba(255,255,255,.1);border-radius:999px;padding:7px 13px 7px 8px;font-size:13px;color:#d4d4d8;box-shadow:inset 0 1px 0 rgba(255,255,255,.06);transition:.25s}
.chip:hover{border-color:rgba(255,255,255,.3);transform:translateY(-1px)}
.sw{width:18px;height:18px;border-radius:50%;border:1px solid rgba(255,255,255,.25);box-shadow:inset 0 2px 4px rgba(255,255,255,.25),0 2px 6px rgba(0,0,0,.5)}
.meta{color:var(--muted);font-size:13px;margin-top:14px;line-height:1.6}
.note{color:var(--dim);font-size:12.5px;line-height:1.65;margin-top:22px}
.hidden{display:none}
footer{margin-top:48px;padding-top:20px;border-top:1px solid rgba(255,255,255,.07);color:#52525b;font-size:12px;letter-spacing:.14em;text-transform:uppercase;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
@media(prefers-reduced-motion:reduce){.fade,#result,.goo,.eyebrow i{animation:none}}
</style>
</head>
<body>
<div class="wrap">
  <div class="brand fade">
    <div class="logo">VECTOR<span>A</span></div>
    <a class="back" href="https://jexkcode.web.id">&larr; Portfolio</a>
  </div>
  <div class="eyebrow fade d1"><i></i>SVG &middot; Layer per object</div>
  <h1 class="fade d1">Raster to<br><span class="grad">vector.</span></h1>
  <p class="sub fade d2">Upload a logo or illustration and get a crisp SVG at any size, with every object on its own layer &mdash; ready to edit or animate layer by layer.</p>
  <div class="feats fade d2">
    <span class="feat">Per-object layers</span>
    <span class="feat">Alight Motion XML</span>
    <span class="feat">SVG + transparent PNG ZIP</span>
  </div>

  <div class="card fade d3">
    <div class="drop" id="drop" tabindex="0" role="button" aria-label="Upload an image">
      <div class="goo"></div>
      <b>Drop an image here, or tap to browse</b>
      <span>PNG, JPG, or WebP. Works best with logos and flat-color illustrations.</span>
    </div>
    <input type="file" id="file" accept="image/*" class="hidden">
    <div class="row">
      <label for="colors">Colors</label>
      <input type="range" id="colors" min="2" max="16" step="1" value="8" disabled>
      <div class="pill" id="colorsVal">Auto</div>
    </div>
    <button class="btn" id="run" disabled>Vectorize</button>
    <div class="err" id="err"></div>
  </div>

  <div id="result" class="hidden">
    <div class="previews">
      <div class="prev"><h3>Original</h3><div class="stage"><img id="origImg" alt="Original image"></div></div>
      <div class="prev"><h3>Vector result</h3><div class="stage" id="svgStage"></div></div>
    </div>
    <div class="layers" id="layers"></div>
    <p class="meta" id="meta"></p>
    <button class="btn" id="dlXmlRegions">Download Alight Motion XML &mdash; per object</button>
    <button class="btn dark" id="dlSvg">Download master SVG</button>
    <button class="btn dark" id="dlZip">Download layer ZIP (transparent PNG + SVG per object)</button>
    <p class="note">Every object becomes its own layer. The PNG and SVG layers inside the ZIP share one aligned canvas, so you can stack them and animate each object separately. Similar colors are merged automatically and small specks are cleaned up for a tidy result.</p>
  </div>

  <footer><span>Vectora &middot; by JexkCode</span><span>Raster to vector</span></footer>
</div>

<script src="/js/vector-core.js?v=7"></script>
<script>
(function () {
  var drop = document.getElementById('drop'), file = document.getElementById('file');
  var colors = document.getElementById('colors'), colorsVal = document.getElementById('colorsVal');
  var run = document.getElementById('run'), err = document.getElementById('err');
  var resultBox = document.getElementById('result');
  var bitmap = null, result = null, baseName = 'vector';

  var autoColors = true;
  colorsVal.style.cursor = 'pointer';
  colorsVal.title = 'Tap to switch Auto / manual';
  colorsVal.addEventListener('click', function () {
    autoColors = !autoColors;
    colors.disabled = autoColors;
    colorsVal.textContent = autoColors ? 'Auto' : colors.value;
    if (bitmap) process();
  });
  colors.addEventListener('input', function () { if (!autoColors) colorsVal.textContent = colors.value; });
  drop.addEventListener('click', function () { file.click(); });
  drop.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); file.click(); } });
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
    if (!/^image\//.test(f.type)) { err.textContent = 'That file is not an image.'; return; }
    if (f.size > 15 * 1024 * 1024) { err.textContent = 'Maximum image size is 15 MB.'; return; }
    baseName = (f.name.replace(/\.[^.]+$/, '') || 'vector').replace(/[^\w-]+/g, '-');
    var url = URL.createObjectURL(f);
    var img = new Image();
    img.onload = function () {
      bitmap = img;
      document.getElementById('origImg').src = url;
      run.disabled = false;
      process();
    };
    img.onerror = function () { err.textContent = 'Could not read that image. Try another file.'; };
    img.src = url;
  }

  run.addEventListener('click', process);
  colors.addEventListener('change', function () { if (bitmap) process(); });

  function process() {
    if (!bitmap) return;
    run.disabled = true;
    run.textContent = 'Tracing\u2026';
    err.textContent = '';
    setTimeout(function () {
      try {
        var scale = Math.min(4, 1600 / Math.max(bitmap.naturalWidth, bitmap.naturalHeight));
        var w = Math.max(1, Math.round(bitmap.naturalWidth * scale));
        var h = Math.max(1, Math.round(bitmap.naturalHeight * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bitmap, 0, 0, w, h);
        var data = ctx.getImageData(0, 0, w, h).data;
        var nColors = autoColors ? 8 : Number(colors.value);
        result = window.JexkVector.trace(data, w, h, nColors);
        if (autoColors) colorsVal.textContent = 'Auto · ' + result.palette.length;
        document.getElementById('svgStage').innerHTML = window.JexkVector.masterSvg(result);
        var layers = document.getElementById('layers');
        layers.innerHTML = '';
        result.palette.forEach(function (p) {
          var chip = document.createElement('div');
          chip.className = 'chip';
          chip.innerHTML = '<span class="sw" style="background:' + p.color + '"></span>' +
            p.color + ' \u00b7 ' + p.objects + (p.objects === 1 ? ' object' : ' objects');
          layers.appendChild(chip);
        });
        document.getElementById('meta').textContent =
          result.palette.length + ' colors \u00b7 ' + result.layers.length + ' object layers \u00b7 canvas ' + w + '\u00d7' + h + '.';
        document.getElementById('dlXmlRegions').textContent = 'Download Alight Motion XML \u2014 per object (' + result.layers.length + ' layers)';
        resultBox.classList.remove('hidden');
      } catch (e) {
        err.textContent = 'Vectorizing failed: ' + e.message;
      }
      run.disabled = false;
      run.textContent = 'Vectorize';
    }, 30);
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
  document.getElementById('dlXmlRegions').addEventListener('click', function () {
    if (result) download('alight-motion-project.xml', new Blob([window.JexkVector.alightMotionXml(result)], { type: 'application/xml' }));
  });
  document.getElementById('dlZip').addEventListener('click', function () {
    if (!result) return;
    var entries = [
      { name: 'vector.svg', data: enc.encode(window.JexkVector.masterSvg(result)) },
      { name: 'alight-motion-project.xml', data: enc.encode(window.JexkVector.alightMotionXml(result)) },
      { name: 'README.txt', data: enc.encode('Vectora \u2014 one layer per object\n\n- vector.svg: full trace, grouped per object.\n- layer-NN.svg: one editable object per file.\n- layer-NN.png: transparent PNG aligned on one canvas for Alight Motion layers.\n- alight-motion-project.xml: Alight Motion scene XML, one layer per object.\n') }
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
