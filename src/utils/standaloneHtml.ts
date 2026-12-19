/**
 * Generates a complete, self-contained single-file index.html version of CueCraft
 * with embedded CSS, JavaScript, Google Fonts, Transformers.js Whisper ESM CDN import,
 * three-step AudioContext -> HTML5 <video> PCM -> FFmpeg WASM repair fallback extractor
 * with detailed error logging, 5 preset templates, live Canvas overlay, SRT/VTT/ASS
 * export, MediaRecorder burn-in video export, and Sample Demo mode.
 */
export function buildStandaloneHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CueCraft — Standalone Local Subtitle Studio</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Inter:wght@400;600;700;800&family=JetBrains+Mono:wght@400;500&family=Montserrat:wght@400;700;800&family=Oswald:wght@400;700&family=Playfair+Display:wght@400;700&family=Poppins:wght@400;700;800&family=Roboto+Mono:wght@400;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    html, body { height: 100%; margin: 0; background: #0B0D10; color: #E6EAF0; font-family: 'DM Sans', system-ui, sans-serif; }
    .mono { font-family: 'JetBrains Mono', ui-monospace, monospace; font-variant-numeric: tabular-nums; }
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-thumb { background: #262C37; border-radius: 99px; }
    input[type=range] { accent-color: #E5A00D; }
  </style>
</head>
<body class="flex flex-col h-screen overflow-hidden">
  <!-- Header -->
  <header class="h-14 shrink-0 px-4 border-b border-[#20252E] bg-[#101318] flex items-center justify-between gap-3">
    <div class="flex items-center gap-3">
      <span class="font-bold tracking-tight text-lg text-white">CueCraft</span>
      <span class="text-xs text-[#7D8799] hidden sm:inline">100% Local Browser Subtitle Studio</span>
    </div>
    <div class="flex items-center gap-2">
      <label class="px-3 py-1.5 text-xs font-medium bg-[#181C24] hover:bg-[#222834] border border-[#282F3B] rounded-lg cursor-pointer transition">
        Upload Video
        <input id="videoInput" type="file" accept="video/mp4,video/webm,video/quicktime,video/*,audio/*" class="hidden" />
      </label>
      <select id="modelSelect" class="px-2.5 py-1.5 text-xs bg-[#181C24] border border-[#282F3B] rounded-lg text-[#E6EAF0]">
        <option value="Xenova/whisper-tiny.en">whisper-tiny (Fast)</option>
        <option value="Xenova/whisper-base">whisper-base (Accurate)</option>
      </select>
      <button id="transcribeBtn" class="px-3 py-1.5 text-xs font-semibold bg-[#E5A00D] text-[#0B0D10] rounded-lg hover:bg-[#F2B126] transition disabled:opacity-40" disabled>
        Transcribe
      </button>
      <button id="exportSrtBtn" class="px-2.5 py-1.5 text-xs bg-[#181C24] hover:bg-[#222834] border border-[#282F3B] rounded-lg">.SRT</button>
      <button id="exportVttBtn" class="px-2.5 py-1.5 text-xs bg-[#181C24] hover:bg-[#222834] border border-[#282F3B] rounded-lg">.VTT</button>
      <button id="exportAssBtn" class="px-2.5 py-1.5 text-xs bg-[#181C24] hover:bg-[#222834] border border-[#282F3B] rounded-lg">.ASS</button>
      <button id="exportVideoBtn" class="px-3 py-1.5 text-xs font-medium bg-[#222834] hover:bg-[#2B3342] border border-[#343E50] rounded-lg">Burn Video</button>
    </div>
  </header>

  <!-- Progress / Error Banner -->
  <div id="progressBarWrap" class="hidden px-4 py-2 bg-[#161A22] border-b border-[#252B36] flex items-center gap-3 text-xs">
    <span id="progressLabel" class="text-[#E5A00D] font-medium truncate">Processing...</span>
    <div id="progressTrack" class="flex-1 max-w-sm h-1.5 bg-[#232832] rounded-full overflow-hidden ml-auto">
      <div id="progressFill" class="h-full bg-[#E5A00D] transition-all" style="width: 0%"></div>
    </div>
    <span id="progressPct" class="mono text-[#94A0B2] shrink-0">0%</span>
    <button id="cancelBtn" class="hidden px-2 py-0.5 text-[11px] bg-[#242A35] hover:bg-[#313A4A] text-[#E6EAF0] rounded shrink-0">Cancel</button>
  </div>

  <!-- Detailed Error Box (shown when extraction or transcription fails) -->
  <div id="errorDetailBox" class="hidden px-4 py-2 bg-[#211517] border-b border-[#4B2327] text-xs text-[#FCA5A5] flex items-start justify-between gap-3">
    <div class="space-y-0.5 min-w-0">
      <div class="font-semibold text-[#FECACA]">Audio Extraction / Transcription Error</div>
      <div id="errorDetailMsg" class="mono text-[11px] break-words whitespace-pre-wrap text-[#FCA5A5]/90"></div>
    </div>
    <button id="dismissErrorBtn" class="px-2 py-1 text-[11px] bg-[#361D21] hover:bg-[#4A262B] rounded shrink-0">Dismiss</button>
  </div>

  <!-- Main Workspace -->
  <main class="flex-1 min-h-0 flex overflow-hidden">
    <!-- Left: Caption Editor -->
    <aside class="w-80 shrink-0 border-r border-[#20252E] bg-[#12151A] flex flex-col">
      <div class="px-3 py-2.5 border-b border-[#20252E] flex items-center justify-between gap-2">
        <span class="text-xs font-semibold text-[#C9D1DF]">Captions (<span id="capCount">0</span>)</span>
        <div class="flex items-center gap-1">
          <button id="split5Btn" class="px-2 py-1 text-[11px] bg-[#181C24] hover:bg-[#222834] border border-[#282F3B] rounded-md" title="Split lengthy lines into 5-word cues">5w Split</button>
          <button id="addCapBtn" class="px-2 py-1 text-xs bg-[#181C24] hover:bg-[#222834] border border-[#282F3B] rounded-md">+ Add</button>
        </div>
      </div>
      <div id="captionList" class="flex-1 overflow-y-auto p-2.5 space-y-2"></div>
    </aside>

    <!-- Center: Video Preview -->
    <section class="flex-1 min-w-0 flex flex-col bg-[#0B0D10] p-4">
      <div class="flex items-center justify-between pb-2 shrink-0 text-xs text-[#7D8799]">
        <span id="stageLabel">9:16 Vertical Stage</span>
        <div class="inline-flex rounded-lg bg-[#141820] border border-[#252B36] p-0.5">
          <button id="ratio916Btn" class="px-2 py-0.5 rounded-md mono text-[11px] font-medium bg-[#E5A00D] text-[#0B0D10]">9:16</button>
          <button id="ratio169Btn" class="px-2 py-0.5 rounded-md mono text-[11px] font-medium text-[#8E99AD]">16:9</button>
        </div>
      </div>
      <div class="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
        <div id="stageBox" class="relative aspect-[9/16] h-full max-h-full max-w-full bg-[#050608] rounded-xl overflow-hidden border border-[#20252E]">
          <video id="videoEl" class="w-full h-full object-contain hidden" playsinline></video>
          <canvas id="overlayCanvas" width="720" height="1280" class="absolute inset-0 w-full h-full pointer-events-none"></canvas>
          <div id="emptyState" class="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-6">
            <p class="text-sm font-semibold text-white">Drop or upload a video to begin</p>
            <p class="text-xs text-[#7D8799] max-w-sm">MP4, WebM, MOV, MKV, and audio files supported. Auto-splits into crisp 5-word vertical captions.</p>
            <button id="demoBtn" class="mt-1 px-4 py-2 text-xs font-semibold bg-[#E5A00D] text-[#0B0D10] rounded-lg hover:bg-[#F2B126]">Load Sample Demo</button>
          </div>
        </div>
      </div>
      <div class="mt-3 px-3 py-2.5 rounded-xl bg-[#12151A] border border-[#20252E] flex items-center gap-3">
        <button id="playBtn" class="px-3 py-1.5 text-xs font-semibold bg-[#E5A00D] text-[#0B0D10] rounded-lg">Play</button>
        <span id="timeReadout" class="mono text-xs text-[#C9D1DF] w-28">00:00.0 / 00:00.0</span>
        <input id="scrubber" type="range" min="0" max="100" step="0.05" value="0" class="flex-1" />
        <button id="muteBtn" class="px-2 py-1 text-xs bg-[#181C24] border border-[#282F3B] rounded-md">Mute</button>
      </div>
    </section>

    <!-- Right: Styling & Templates -->
    <aside class="w-76 shrink-0 border-l border-[#20252E] bg-[#12151A] overflow-y-auto p-3 space-y-4">
      <div>
        <h2 class="text-xs font-semibold text-[#C9D1DF] mb-2">Templates</h2>
        <div id="templateGrid" class="grid grid-cols-1 gap-1.5"></div>
      </div>
      <div class="border-t border-[#20252E] pt-3 space-y-2.5">
        <h2 class="text-xs font-semibold text-[#C9D1DF]">Typography</h2>
        <label class="block text-xs text-[#94A0B2]">Font Family
          <select id="fontFamily" class="mt-1 w-full px-2 py-1.5 text-xs bg-[#181C24] border border-[#282F3B] rounded-lg text-white">
            <option value="Inter">Inter</option>
            <option value="Montserrat">Montserrat</option>
            <option value="Oswald">Oswald</option>
            <option value="Playfair Display">Playfair Display</option>
            <option value="Roboto Mono">Roboto Mono</option>
            <option value="Poppins">Poppins</option>
          </select>
        </label>
        <label class="block text-xs text-[#94A0B2]">Font Size (<span id="fontSizeVal">34</span>px)
          <input id="fontSize" type="range" min="16" max="72" value="34" class="w-full" />
        </label>
        <div class="grid grid-cols-2 gap-2">
          <label class="text-xs text-[#94A0B2]">Weight
            <select id="fontWeight" class="mt-1 w-full px-2 py-1 text-xs bg-[#181C24] border border-[#282F3B] rounded-md text-white">
              <option value="400">Regular</option>
              <option value="700">Bold</option>
              <option value="800">Extra Bold</option>
            </select>
          </label>
          <label class="text-xs text-[#94A0B2]">Transform
            <select id="textTransform" class="mt-1 w-full px-2 py-1 text-xs bg-[#181C24] border border-[#282F3B] rounded-md text-white">
              <option value="none">None</option>
              <option value="uppercase">UPPERCASE</option>
              <option value="lowercase">lowercase</option>
            </select>
          </label>
        </div>
      </div>
      <div class="border-t border-[#20252E] pt-3 space-y-2.5">
        <h2 class="text-xs font-semibold text-[#C9D1DF]">Spacing & Position</h2>
        <label class="block text-xs text-[#94A0B2]">Letter Spacing (<span id="letterSpacingVal">0.3</span>px)
          <input id="letterSpacing" type="range" min="-2" max="10" step="0.1" value="0.3" class="w-full" />
        </label>
        <label class="block text-xs text-[#94A0B2]">Line Height (<span id="lineHeightVal">1.3</span>)
          <input id="lineHeight" type="range" min="1.0" max="1.8" step="0.05" value="1.32" class="w-full" />
        </label>
        <label class="block text-xs text-[#94A0B2]">Vertical Position (<span id="verticalPosVal">86</span>%)
          <input id="verticalPos" type="range" min="8" max="92" value="86" class="w-full" />
        </label>
        <label class="block text-xs text-[#94A0B2]">Max Width (<span id="maxWidthVal">82</span>%)
          <input id="maxWidth" type="range" min="40" max="95" value="82" class="w-full" />
        </label>
      </div>
      <div class="border-t border-[#20252E] pt-3 space-y-2.5">
        <h2 class="text-xs font-semibold text-[#C9D1DF]">Colors & Effects</h2>
        <div class="grid grid-cols-3 gap-2 text-xs text-[#94A0B2]">
          <label>Text<input id="textColor" type="color" value="#ffffff" class="mt-1 w-full h-7 rounded bg-transparent border border-[#282F3B]" /></label>
          <label>Stroke<input id="strokeColor" type="color" value="#000000" class="mt-1 w-full h-7 rounded bg-transparent border border-[#282F3B]" /></label>
          <label>Box<input id="bgColor" type="color" value="#000000" class="mt-1 w-full h-7 rounded bg-transparent border border-[#282F3B]" /></label>
        </div>
        <label class="block text-xs text-[#94A0B2]">Stroke Thickness (<span id="strokeWidthVal">0</span>px)
          <input id="strokeWidth" type="range" min="0" max="12" step="0.5" value="0" class="w-full" />
        </label>
        <label class="block text-xs text-[#94A0B2]">Box Opacity (<span id="bgOpacityVal">0</span>%)
          <input id="bgOpacity" type="range" min="0" max="1" step="0.02" value="0" class="w-full" />
        </label>
        <label class="flex items-center gap-2 text-xs text-[#C9D1DF]">
          <input id="dropShadow" type="checkbox" checked />
          Enable Drop Shadow
        </label>
      </div>
    </aside>
  </main>

  <script type="module">
    const TEMPLATES = [
      { id: 'classic', name: 'Classic Cinema', fontFamily: 'Inter', fontSize: 34, fontWeight: 400, textTransform: 'none', letterSpacing: 0.3, lineHeight: 1.32, verticalPos: 86, maxWidth: 82, textColor: '#ffffff', strokeColor: '#000000', strokeWidth: 0, bgColor: '#000000', bgOpacity: 0, dropShadow: true, wordHighlight: false },
      { id: 'youtube', name: 'YouTube Creator', fontFamily: 'Montserrat', fontSize: 42, fontWeight: 800, textTransform: 'none', letterSpacing: 0.5, lineHeight: 1.2, verticalPos: 82, maxWidth: 84, textColor: '#ffe135', strokeColor: '#050505', strokeWidth: 7, bgColor: '#000000', bgOpacity: 0, dropShadow: true, wordHighlight: false },
      { id: 'boxed', name: 'Modern Boxed', fontFamily: 'Poppins', fontSize: 32, fontWeight: 700, textTransform: 'none', letterSpacing: 0.2, lineHeight: 1.35, verticalPos: 85, maxWidth: 78, textColor: '#ffffff', strokeColor: '#000000', strokeWidth: 0, bgColor: '#0a0d12', bgOpacity: 0.78, dropShadow: false, wordHighlight: false },
      { id: 'pop', name: 'Social Media Pop', fontFamily: 'Oswald', fontSize: 50, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 1.2, lineHeight: 1.12, verticalPos: 78, maxWidth: 80, textColor: '#ffffff', strokeColor: '#000000', strokeWidth: 8, bgColor: '#000000', bgOpacity: 0, dropShadow: true, wordHighlight: true },
      { id: 'editorial', name: 'Minimalist Editorial', fontFamily: 'Playfair Display', fontSize: 34, fontWeight: 400, textTransform: 'none', letterSpacing: 2.2, lineHeight: 1.4, verticalPos: 85, maxWidth: 78, textColor: '#f5f2ea', strokeColor: '#000000', strokeWidth: 0, bgColor: '#0f1115', bgOpacity: 0.42, dropShadow: true, wordHighlight: false }
    ];

    const state = {
      captions: [],
      style: { ...TEMPLATES[0] },
      file: null,
      isDemo: false,
      playing: false,
      currentTime: 0,
      duration: 0,
      aspectRatio: '9:16',
      abortController: null,
    };

    const videoEl = document.getElementById('videoEl');
    const canvas = document.getElementById('overlayCanvas');
    const ctx = canvas.getContext('2d');
    const $ = (id) => document.getElementById(id);

    const fmtErr = (err) => {
      if (err instanceof DOMException) return \`\${err.name}: \${err.message || 'DOMException'}\`;
      if (err instanceof Error) return err.name && err.name !== 'Error' ? \`\${err.name}: \${err.message}\` : err.message;
      return String(err);
    };

    const showError = (msg) => {
      console.error('[CueCraft]', msg);
      $('errorDetailMsg').textContent = msg;
      $('errorDetailBox').classList.remove('hidden');
    };
    const clearError = () => {
      $('errorDetailBox').classList.add('hidden');
      $('errorDetailMsg').textContent = '';
    };
    $('dismissErrorBtn').onclick = clearError;

    const fmtDisplay = (s) => {
      const totalTenths = Math.round(Math.max(0, s || 0) * 10);
      return String(Math.floor(totalTenths / 600)).padStart(2, '0') + ':' + String(Math.floor((totalTenths % 600) / 10)).padStart(2, '0') + '.' + (totalTenths % 10);
    };
    const fmtSRT = (s) => {
      const ms = Math.round(Math.max(0, s) * 1000);
      return [Math.floor(ms/3600000), Math.floor((ms%3600000)/60000), Math.floor((ms%60000)/1000)].map(n=>String(n).padStart(2,'0')).join(':') + ',' + String(ms%1000).padStart(3,'0');
    };
    const fmtASS = (s) => {
      const cs = Math.round(Math.max(0, s) * 100);
      return Math.floor(cs/360000) + ':' + String(Math.floor((cs%360000)/6000)).padStart(2,'0') + ':' + String(Math.floor((cs%6000)/100)).padStart(2,'0') + '.' + String(cs%100).padStart(2,'0');
    };
    const hexToASS = (hex, a = 1) => {
      const c = hex.replace('#','').padEnd(6,'0');
      const alpha = Math.round((1-a)*255).toString(16).padStart(2,'0').toUpperCase();
      return '&H' + alpha + c.slice(4,6).toUpperCase() + c.slice(2,4).toUpperCase() + c.slice(0,2).toUpperCase();
    };
    const hexRgba = (hex, a) => {
      const c = hex.replace('#','');
      return \`rgba(\${parseInt(c.slice(0,2),16)},\${parseInt(c.slice(2,4),16)},\${parseInt(c.slice(4,6),16)},\${a})\`;
    };
    const transformText = (t) => state.style.textTransform === 'uppercase' ? t.toUpperCase() : state.style.textTransform === 'lowercase' ? t.toLowerCase() : t;

    function setProgress(show, label = '', pct = 0, allowCancel = false) {
      $('progressBarWrap').classList.toggle('hidden', !show);
      $('progressLabel').textContent = label;
      $('progressFill').style.width = Math.max(0, Math.min(100, pct)) + '%';
      $('progressPct').textContent = Math.round(pct) + '%';
      $('cancelBtn').classList.toggle('hidden', !allowCancel);
    }

    $('cancelBtn').onclick = () => {
      if (state.abortController) {
        state.abortController.abort();
        state.abortController = null;
      }
      setProgress(false);
      console.info('[CueCraft] Transcription cancelled by user.');
    };

    function downloadText(content, name, mime) {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function syncControls() {
      const s = state.style;
      $('fontFamily').value = s.fontFamily;
      $('fontSize').value = s.fontSize; $('fontSizeVal').textContent = s.fontSize;
      $('fontWeight').value = String(s.fontWeight);
      $('textTransform').value = s.textTransform;
      $('letterSpacing').value = s.letterSpacing; $('letterSpacingVal').textContent = s.letterSpacing;
      $('lineHeight').value = s.lineHeight; $('lineHeightVal').textContent = s.lineHeight;
      $('verticalPos').value = s.verticalPos; $('verticalPosVal').textContent = s.verticalPos;
      $('maxWidth').value = s.maxWidth; $('maxWidthVal').textContent = s.maxWidth;
      $('textColor').value = s.textColor;
      $('strokeColor').value = s.strokeColor;
      $('bgColor').value = s.bgColor;
      $('strokeWidth').value = s.strokeWidth; $('strokeWidthVal').textContent = s.strokeWidth;
      $('bgOpacity').value = s.bgOpacity; $('bgOpacityVal').textContent = Math.round(s.bgOpacity * 100);
      $('dropShadow').checked = s.dropShadow;
    }

    function renderTemplates() {
      $('templateGrid').innerHTML = '';
      TEMPLATES.forEach((t) => {
        const btn = document.createElement('button');
        btn.className = 'w-full text-left px-3 py-2 rounded-lg border border-[#282F3B] bg-[#181C24] hover:border-[#E5A00D] text-xs font-medium text-white transition';
        btn.textContent = t.name;
        btn.onclick = () => { state.style = { ...t }; syncControls(); drawOverlay(); };
        $('templateGrid').appendChild(btn);
      });
    }

    function renderCaptions() {
      $('capCount').textContent = state.captions.length;
      const list = $('captionList');
      list.innerHTML = '';
      state.captions.forEach((c, idx) => {
        const card = document.createElement('div');
        card.className = 'p-2.5 rounded-lg border border-[#232934] bg-[#171B22] space-y-1.5';
        card.innerHTML = \`
          <div class="flex items-center justify-between gap-1 text-[11px] mono text-[#94A0B2]">
            <div class="flex items-center gap-1">
              <input data-start="\${idx}" value="\${c.start.toFixed(1)}" class="w-14 px-1 py-0.5 bg-[#0E1116] border border-[#282F3B] rounded text-center text-[#E6EAF0]" />
              <span>→</span>
              <input data-end="\${idx}" value="\${c.end.toFixed(1)}" class="w-14 px-1 py-0.5 bg-[#0E1116] border border-[#282F3B] rounded text-center text-[#E6EAF0]" />
            </div>
            <div class="flex items-center gap-1">
              <button data-split="\${idx}" class="px-1.5 py-0.5 bg-[#222834] rounded hover:bg-[#2F3747]">Split</button>
              <button data-merge="\${idx}" class="px-1.5 py-0.5 bg-[#222834] rounded hover:bg-[#2F3747]">Merge</button>
              <button data-del="\${idx}" class="px-1.5 py-0.5 bg-[#2A1A1D] text-red-300 rounded hover:bg-[#3A2227]">×</button>
            </div>
          </div>
          <textarea data-text="\${idx}" rows="2" class="w-full px-2 py-1 text-xs bg-[#0E1116] border border-[#282F3B] rounded text-white resize-none"></textarea>
        \`;
        card.querySelector('textarea').value = c.text;
        card.onclick = (e) => {
          if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
          state.currentTime = c.start;
          if (!state.isDemo) videoEl.currentTime = c.start;
          drawOverlay();
        };
        card.querySelector('textarea').oninput = (e) => { c.text = e.target.value; drawOverlay(); };
        card.querySelector('[data-start]').onchange = (e) => { c.start = Math.max(0, parseFloat(e.target.value) || 0); };
        card.querySelector('[data-end]').onchange = (e) => { c.end = Math.max(c.start + 0.2, parseFloat(e.target.value) || c.start + 1); };
        card.querySelector('[data-split]').onclick = () => {
          const mid = Number(((c.start + c.end) / 2).toFixed(2));
          const words = c.text.trim().split(/\\s+/);
          const half = Math.ceil(words.length / 2);
          state.captions.splice(idx, 1,
            { start: c.start, end: mid, text: words.slice(0, half).join(' ') },
            { start: mid, end: c.end, text: words.slice(half).join(' ') || c.text }
          );
          renderCaptions(); drawOverlay();
        };
        card.querySelector('[data-merge]').onclick = () => {
          if (idx >= state.captions.length - 1) return;
          const n = state.captions[idx + 1];
          state.captions.splice(idx, 2, { start: c.start, end: n.end, text: (c.text + ' ' + n.text).trim() });
          renderCaptions(); drawOverlay();
        };
        card.querySelector('[data-del]').onclick = () => {
          state.captions.splice(idx, 1); renderCaptions(); drawOverlay();
        };
        list.appendChild(card);
      });
    }

    function applyAspectRatio(mode) {
      state.aspectRatio = mode;
      const isP = mode === '9:16';
      canvas.width = isP ? 720 : 1280;
      canvas.height = isP ? 1280 : 720;
      $('stageBox').className = isP
        ? 'relative aspect-[9/16] h-full max-h-full max-w-full bg-[#050608] rounded-xl overflow-hidden border border-[#20252E]'
        : 'relative aspect-video w-full max-w-4xl max-h-full bg-[#050608] rounded-xl overflow-hidden border border-[#20252E]';
      $('stageLabel').textContent = isP ? '9:16 Vertical Stage' : '16:9 Landscape Stage';
      $('ratio916Btn').className = 'px-2 py-0.5 rounded-md mono text-[11px] font-medium ' + (isP ? 'bg-[#E5A00D] text-[#0B0D10]' : 'text-[#8E99AD]');
      $('ratio169Btn').className = 'px-2 py-0.5 rounded-md mono text-[11px] font-medium ' + (!isP ? 'bg-[#E5A00D] text-[#0B0D10]' : 'text-[#8E99AD]');
      drawOverlay();
    }
    $('ratio916Btn').onclick = () => applyAspectRatio('9:16');
    $('ratio169Btn').onclick = () => applyAspectRatio('16:9');

    function splitIntoBalancedCues(text, maxWords = 5) {
      const clean = (text || '').replace(/\\s+/g, ' ').trim();
      if (!clean) return [];
      const clauses = clean.split(/(?<=[.!?,;:\\u2014])\\s+/).map((s) => s.trim()).filter(Boolean);
      const merged = [];
      for (const c of clauses) {
        const prev = merged[merged.length - 1];
        if (prev && !/[.!?]$/.test(prev) && prev.split(/\\s+/).length + c.split(/\\s+/).length <= maxWords) {
          merged[merged.length - 1] = prev + ' ' + c;
        } else {
          merged.push(c);
        }
      }
      const cues = [];
      for (const cl of merged) {
        const words = cl.split(/\\s+/).filter(Boolean);
        if (words.length <= maxWords) { cues.push(words.join(' ')); continue; }
        const n = Math.ceil(words.length / maxWords);
        const base = Math.floor(words.length / n);
        const extra = words.length % n;
        let idx = 0;
        for (let i = 0; i < n; i++) {
          const sz = base + (i < extra ? 1 : 0);
          cues.push(words.slice(idx, idx + sz).join(' '));
          idx += sz;
        }
      }
      return cues;
    }

    function distributeCues(cues, start, end) {
      if (!cues.length) return [];
      const span = Math.max(0.4, end - start);
      const weights = cues.map((c) => Math.max(2, c.replace(/[^a-zA-Z0-9]/g, '').length));
      const total = Math.max(1, weights.reduce((a, b) => a + b, 0));
      let cur = Math.max(0, start);
      return cues.map((line, i) => {
        const s = Number(cur.toFixed(2));
        const e = Number((i === cues.length - 1 ? Math.max(s + 0.18, end) : Math.min(end, Math.max(s + 0.18, cur + (weights[i] / total) * span))).toFixed(2));
        cur = e;
        return { start: s, end: e, text: line };
      });
    }

    function rechunkAllCaptions(maxWords = 5) {
      const next = [];
      for (const cap of state.captions) {
        const cues = splitIntoBalancedCues(cap.text, maxWords);
        if (cues.length <= 1) next.push(cap);
        else next.push(...distributeCues(cues, cap.start, cap.end));
      }
      state.captions = next;
      renderCaptions();
      drawOverlay();
    }

    function wrapLines(targetCtx, text, maxW) {
      const words = text.split(/\\s+/).filter(Boolean);
      const lines = [];
      let line = '';
      for (const word of words) {
        const test = line ? line + ' ' + word : word;
        if (line && targetCtx.measureText(test).width > maxW) { lines.push(line); line = word; }
        else line = test;
      }
      if (line) lines.push(line);
      return lines;
    }

    function drawOverlay(targetCtx = ctx, w = canvas.width, h = canvas.height) {
      if (targetCtx === ctx) {
        targetCtx.clearRect(0, 0, w, h);
        if (state.isDemo) {
          const grad = targetCtx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(0, '#101622');
          grad.addColorStop(1, '#1A130D');
          targetCtx.fillStyle = grad;
          targetCtx.fillRect(0, 0, w, h);
        }
      }
      const cap = state.captions.find((c) => state.currentTime >= c.start && state.currentTime <= c.end);
      if (!cap || !cap.text.trim()) return;
      const s = state.style;
      const isPortrait = h > w;
      const scale = Math.min(w, h) / 720;
      let fontSize = Math.max(12, s.fontSize * scale);
      let strokeW = s.strokeWidth * scale;
      let padX = 18 * scale;
      const padY = 10 * scale;
      const sideSafe = w * (isPortrait ? 0.06 : 0.04);
      const maxSafeW = Math.max(80, w - sideSafe * 2);
      const maxBoxW = Math.min(maxSafeW, (w * s.maxWidth) / 100);
      const text = transformText(cap.text.trim());

      targetCtx.save();
      targetCtx.font = \`\${s.fontWeight} \${fontSize}px "\${s.fontFamily}", sans-serif\`;
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      targetCtx.lineJoin = 'round';
      const innerMax = () => Math.max(40, maxBoxW - padX * 2 - strokeW * 1.2);
      let lines = wrapLines(targetCtx, text, innerMax());
      const widest = lines.length ? Math.max(...lines.map((l) => targetCtx.measureText(l).width)) : 0;
      if (widest > innerMax() && widest > 0) {
        const shrink = Math.max(0.45, innerMax() / widest);
        fontSize = Math.max(12, fontSize * shrink);
        strokeW *= shrink;
        padX = Math.max(4 * scale, padX * shrink);
        targetCtx.font = \`\${s.fontWeight} \${fontSize}px "\${s.fontFamily}", sans-serif\`;
        lines = wrapLines(targetCtx, text, innerMax());
      }
      const lh = fontSize * s.lineHeight;
      const boxW = Math.min(maxSafeW, Math.max(...lines.map((l) => targetCtx.measureText(l).width)) + padX * 2 + strokeW * 0.6);
      const boxH = lines.length * lh + padY * 2;
      const vertSafe = (isPortrait ? 24 : 12) * scale;
      const cy = Math.max(boxH / 2 + vertSafe, Math.min(h - boxH / 2 - vertSafe, (h * s.verticalPos) / 100));
      if (s.bgOpacity > 0.01) {
        targetCtx.fillStyle = hexRgba(s.bgColor, s.bgOpacity);
        targetCtx.beginPath();
        targetCtx.roundRect((w - boxW) / 2, cy - boxH / 2, boxW, boxH, 12 * scale);
        targetCtx.fill();
      }
      lines.forEach((l, i) => {
        const y = cy - (lines.length * lh) / 2 + i * lh + lh / 2;
        if (s.dropShadow) {
          targetCtx.shadowColor = 'rgba(0,0,0,0.8)';
          targetCtx.shadowBlur = 10 * scale;
          targetCtx.shadowOffsetY = 3 * scale;
        }
        if (strokeW > 0.2) {
          targetCtx.strokeStyle = s.strokeColor;
          targetCtx.lineWidth = strokeW;
          targetCtx.strokeText(l, w / 2, y);
          targetCtx.shadowColor = 'transparent';
        }
        targetCtx.fillStyle = s.textColor;
        targetCtx.fillText(l, w / 2, y);
      });
      targetCtx.restore();
    }

    function resampleLinear(input, fromRate, toRate) {
      if (fromRate === toRate) return input;
      const ratio = fromRate / toRate;
      const outLen = Math.max(1, Math.round(input.length / ratio));
      const out = new Float32Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const pos = i * ratio;
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const s0 = input[idx] || 0;
        const s1 = input[Math.min(idx + 1, input.length - 1)] || s0;
        out[i] = s0 + (s1 - s0) * frac;
      }
      return out;
    }

    function isSilentAudio(samples) {
      let peak = 0;
      const step = Math.max(1, Math.floor(samples.length / 10000));
      for (let i = 0; i < samples.length; i += step) {
        const a = Math.abs(samples[i]);
        if (a > peak) peak = a;
      }
      return peak < 0.002;
    }

    /**
     * Three-step client-side audio extractor -> 16kHz mono Float32Array:
     *   Step 1: AudioContext.decodeAudioData(arrayBuffer)
     *   Step 2: HTML5 <video> + createMediaElementSource + ScriptProcessorNode
     *   Step 3: Single-threaded FFmpeg WASM repair decoder in a same-origin Blob Worker
     *           (handles corrupt AAC priming packets, MediaError code 3/4, AC-3, ALAC, etc.)
     */
    const FFMPEG_CORE_JS = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.js';
    const FFMPEG_CORE_WASM = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.wasm';

    function sanitizeExt(filename) {
      const dot = filename.lastIndexOf('.');
      if (dot < 0 || dot === filename.length - 1) return 'mp4';
      const ext = filename.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
      return ext && ext.length <= 8 ? ext : 'mp4';
    }

    function pcmF32ToFloat32(bytes) {
      const len = bytes.byteLength - (bytes.byteLength % 4);
      if (len <= 0) return new Float32Array(0);
      const copy = new Uint8Array(len);
      copy.set(bytes.subarray(0, len));
      return new Float32Array(copy.buffer);
    }

    async function extractViaFfmpegWasm(file, signal) {
      const ext = sanitizeExt(file.name);
      const inputName = 'input.' + ext;
      const outputName = 'output.pcm';
      const args = ['-nostdin', '-y', '-err_detect', 'ignore_err', '-fflags', '+genpts+discardcorrupt', '-i', inputName, '-vn', '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-acodec', 'pcm_f32le', outputName];
      const inputBuffer = await file.arrayBuffer();
      if (signal.aborted) throw new Error('Cancelled.');

      const workerCode = [
        'self.onmessage = async (event) => {',
        '  const { coreURL, wasmURL, inputName, outputName, inputBuffer, args } = event.data;',
        '  const logs = [];',
        '  try {',
        '    self.postMessage({ type: "status", message: "Loading FFmpeg repair decoder (WASM)...", pct: 12 });',
        '    const mod = await import(coreURL);',
        '    const createFFmpegCore = mod.default || mod;',
        '    const hashPayload = btoa(JSON.stringify({ wasmURL }));',
        '    const ffmpeg = await createFFmpegCore({',
        '      mainScriptUrlOrBlob: coreURL + "#" + hashPayload,',
        '      locateFile: (p) => (p.endsWith(".wasm") ? wasmURL : p),',
        '    });',
        '    ffmpeg.setLogger(({ message }) => { if (message) { logs.push(message); if (logs.length > 40) logs.shift(); } });',
        '    ffmpeg.setProgress(({ progress }) => { if (Number.isFinite(progress)) self.postMessage({ type: "status", message: "Repairing & decoding audio (" + Math.round(progress * 100) + "%)...", pct: 14 + Math.min(12, Math.round(progress * 12)) }); });',
        '    ffmpeg.FS.writeFile(inputName, new Uint8Array(inputBuffer));',
        '    ffmpeg.exec(...args);',
        '    const ret = ffmpeg.ret;',
        '    ffmpeg.reset();',
        '    if (ret !== 0) {',
        '      const tail = logs.slice(-6).join(" | ");',
        '      self.postMessage({ type: "error", message: (/matches no streams|does not contain any stream/i.test(logs.join(" ")) ? "NO_AUDIO_TRACK: " : "FFmpeg exited with code " + ret + ": ") + tail });',
        '      return;',
        '    }',
        '    const outBytes = ffmpeg.FS.readFile(outputName);',
        '    const copy = new Uint8Array(outBytes.byteLength);',
        '    copy.set(outBytes);',
        '    self.postMessage({ type: "done", pcmBuffer: copy.buffer }, [copy.buffer]);',
        '  } catch (err) {',
        '    self.postMessage({ type: "error", message: err && err.message ? err.message : String(err) });',
        '  }',
        '};'
      ].join('\\n');

      const blobUrl = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }));
      const worker = new Worker(blobUrl, { type: 'module' });
      try {
        const pcmBuffer = await new Promise((resolve, reject) => {
          const onAbort = () => { worker.terminate(); reject(new Error('Cancelled.')); };
          signal.addEventListener('abort', onAbort, { once: true });
          worker.onmessage = (ev) => {
            if (ev.data.type === 'status') {
              setProgress(true, ev.data.message, ev.data.pct, true);
            } else if (ev.data.type === 'done') {
              signal.removeEventListener('abort', onAbort);
              resolve(ev.data.pcmBuffer);
            } else if (ev.data.type === 'error') {
              signal.removeEventListener('abort', onAbort);
              reject(new Error(ev.data.message));
            }
          };
          worker.onerror = (ev) => {
            signal.removeEventListener('abort', onAbort);
            reject(new Error(ev.message || 'FFmpeg worker failed to start.'));
          };
          worker.postMessage({ coreURL: FFMPEG_CORE_JS, wasmURL: FFMPEG_CORE_WASM, inputName, outputName, inputBuffer, args }, [inputBuffer]);
        });
        const samples = pcmF32ToFloat32(new Uint8Array(pcmBuffer));
        if (!samples.length) throw new Error('NO_AUDIO_TRACK: FFmpeg produced empty PCM.');
        return { samples, duration: samples.length / 16000 };
      } finally {
        worker.terminate();
        URL.revokeObjectURL(blobUrl);
      }
    }

    async function extractAudioThreeStep(file, signal) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }

      const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
      console.info(\`[CueCraft Audio] Extracting "\${file.name}" (\${sizeMB} MB, \${file.type || 'unknown MIME'})\`);

      // --- Step 1: decodeAudioData() ---
      let step1Error = '';
      try {
        console.info('[CueCraft Audio] Step 1: Trying AudioContext.decodeAudioData()...');
        setProgress(true, 'Decoding audio track locally...', 6, true);
        const arrayBuf = await file.arrayBuffer();
        const actx = new AudioCtx();
        try {
          const decoded = await actx.decodeAudioData(arrayBuf.slice(0));
          if (!decoded.numberOfChannels || decoded.duration <= 0) {
            throw new Error('Decoded buffer has 0 audio channels.');
          }
          const targetLen = Math.max(1, Math.ceil(decoded.duration * 16000));
          const off = new OfflineAudioContext(1, targetLen, 16000);
          const src = off.createBufferSource();
          src.buffer = decoded;
          src.connect(off.destination);
          src.start(0);
          const resampled = (await off.startRendering()).getChannelData(0);
          console.info(\`[CueCraft Audio] Step 1 succeeded (\${decoded.duration.toFixed(2)}s, \${resampled.length} samples @ 16kHz)\`);
          return { samples: resampled, duration: decoded.duration };
        } finally {
          await actx.close().catch(() => {});
        }
      } catch (err) {
        if (signal.aborted) throw new Error('Cancelled.');
        step1Error = fmtErr(err);
        console.warn(\`[CueCraft Audio] Step 1 decodeAudioData() failed: \${step1Error}\`);
      }

      // --- Step 2: HTML5 <video> element + MediaElementSource/ScriptProcessorNode ---
      let step2Error = '';
      console.info('[CueCraft Audio] Step 2: Falling back to HTML5 <video> audio capture...');
      setProgress(true, \`Direct decode failed (\${step1Error}). Capturing audio via video player...\`, 10, true);

      const tmpUrl = URL.createObjectURL(file);
      const tv = document.createElement('video');
      tv.preload = 'auto';
      tv.playsInline = true;
      tv.src = tmpUrl;

      let actx = null;
      let sNode = null;
      let proc = null;
      let gain = null;

      try {
        await new Promise((res, rej) => {
          const cleanupLoad = () => {
            tv.removeEventListener('loadeddata', onReady);
            tv.removeEventListener('error', onLoadErr);
            signal.removeEventListener('abort', onAbort);
          };
          const onReady = () => { cleanupLoad(); res(); };
          const onLoadErr = () => {
            cleanupLoad();
            const mediaErr = tv.error ? \`MediaError code \${tv.error.code}: \${tv.error.message || 'unsupported format'}\` : 'Unknown video load error';
            rej(new Error(mediaErr));
          };
          const onAbort = () => { cleanupLoad(); rej(new Error('Cancelled.')); };
          if (signal.aborted) { onAbort(); return; }
          tv.addEventListener('loadeddata', onReady, { once: true });
          tv.addEventListener('error', onLoadErr, { once: true });
          signal.addEventListener('abort', onAbort, { once: true });
          tv.load();
        });

        if (signal.aborted) throw new Error('Cancelled.');
        const duration = Number.isFinite(tv.duration) && tv.duration > 0 ? tv.duration : 0;

        const capFn = tv.captureStream || tv.mozCaptureStream;
        if (capFn) {
          try {
            const tracks = capFn.call(tv).getAudioTracks();
            console.info(\`[CueCraft Audio] Video audio tracks detected: \${tracks.length}\`);
            if (tracks.length === 0) {
              throw new Error('Video element reports 0 audio tracks.');
            }
          } catch (trackErr) {
            if (trackErr.message.includes('0 audio tracks')) throw trackErr;
          }
        }

        actx = new AudioCtx();
        if (actx.state === 'suspended') await actx.resume().catch(() => {});

        sNode = actx.createMediaElementSource(tv);
        proc = actx.createScriptProcessor(4096, 1, 1);
        gain = actx.createGain();
        gain.gain.value = 0;

        const chunks = [];
        proc.onaudioprocess = (ev) => {
          if (signal.aborted) return;
          chunks.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
        };

        sNode.connect(proc);
        proc.connect(gain);
        gain.connect(actx.destination);

        await new Promise((res, rej) => {
          const cleanupPlay = () => {
            tv.removeEventListener('ended', onEnd);
            tv.removeEventListener('error', onErr);
            tv.removeEventListener('timeupdate', onTick);
            signal.removeEventListener('abort', onAbort);
          };
          const onEnd = () => { cleanupPlay(); res(); };
          const onErr = () => {
            cleanupPlay();
            const msg = tv.error ? \`MediaError code \${tv.error.code}: \${tv.error.message}\` : 'Video playback error during capture';
            rej(new Error(msg));
          };
          const onTick = () => {
            if (duration > 0) {
              const pct = Math.min(99, Math.round((tv.currentTime / duration) * 100));
              setProgress(true, \`Reading video audio track (\${pct}% · \${tv.currentTime.toFixed(0)}s/\${Math.ceil(duration)}s)...\`, 10 + pct * 0.08, true);
            }
          };
          const onAbort = () => { cleanupPlay(); rej(new Error('Cancelled.')); };

          tv.addEventListener('ended', onEnd, { once: true });
          tv.addEventListener('error', onErr, { once: true });
          tv.addEventListener('timeupdate', onTick);
          signal.addEventListener('abort', onAbort, { once: true });

          tv.currentTime = 0;
          tv.playbackRate = 1;
          tv.muted = false;
          tv.play().catch((playErr) => {
            cleanupPlay();
            rej(new Error(\`Video playback blocked: \${fmtErr(playErr)}\`));
          });
        });

        let total = 0;
        for (const ch of chunks) total += ch.length;
        if (total === 0) throw new Error('No PCM audio samples captured from video element.');

        const merged = new Float32Array(total);
        let offset = 0;
        for (const ch of chunks) { merged.set(ch, offset); offset += ch.length; }

        const resampled = resampleLinear(merged, actx.sampleRate, 16000);
        console.info(\`[CueCraft Audio] Step 2 succeeded (\${resampled.length} samples @ 16kHz from \${actx.sampleRate}Hz)\`);
        return { samples: resampled, duration: duration || resampled.length / 16000 };
      } catch (step2Err) {
        if (signal.aborted) throw new Error('Cancelled.');
        step2Error = fmtErr(step2Err);
        if (step2Error === 'Cancelled.') throw step2Err;
        console.warn(\`[CueCraft Audio] Step 2 video capture failed: \${step2Error}. Trying Step 3 FFmpeg WASM...\`);
      } finally {
        tv.pause();
        tv.removeAttribute('src');
        tv.load();
        try { proc?.disconnect(); sNode?.disconnect(); gain?.disconnect(); } catch {}
        if (actx) await actx.close().catch(() => {});
        URL.revokeObjectURL(tmpUrl);
      }

      // --- Step 3: Single-threaded FFmpeg WASM repair decoder ---
      try {
        console.info('[CueCraft Audio] Step 3: Falling back to FFmpeg WASM repair decoder...');
        setProgress(true, 'Browser decoder rejected packet — running FFmpeg WASM repair...', 12, true);
        const repaired = await extractViaFfmpegWasm(file, signal);
        console.info(\`[CueCraft Audio] Step 3 succeeded (\${repaired.duration.toFixed(2)}s, \${repaired.samples.length} samples @ 16kHz)\`);
        return repaired;
      } catch (step3Err) {
        if (signal.aborted) throw new Error('Cancelled.');
        const msg3 = fmtErr(step3Err);
        if (msg3 === 'Cancelled.') throw step3Err;
        console.warn(\`[CueCraft Audio] Step 3 FFmpeg WASM failed: \${msg3}\`);
        throw new Error(
          \`Step 1 (decodeAudioData): \${step1Error}\\nStep 2 (HTML5 video capture): \${step2Error}\\nStep 3 (FFmpeg WASM): \${msg3}\`
        );
      }
    }

    async function runLocalTranscription() {
      if (!state.file) return;
      if (state.abortController) state.abortController.abort();
      const controller = new AbortController();
      state.abortController = controller;
      clearError();

      try {
        const { samples, duration } = await extractAudioThreeStep(state.file, controller.signal);
        if (controller.signal.aborted) return;

        if (isSilentAudio(samples)) {
          setProgress(false);
          showError('The extracted audio track appears completely silent (peak amplitude < 0.002). Check that your video has audible speech.');
          return;
        }

        const hasGpu = navigator.gpu ? Boolean(await navigator.gpu.requestAdapter().catch(() => null)) : false;
        let device = hasGpu ? 'webgpu' : 'wasm';
        const model = $('modelSelect').value;
        console.info(\`[CueCraft Whisper] Loading \${model} via \${device.toUpperCase()}...\`);
        setProgress(true, \`Loading \${model} (\${device.toUpperCase()})...\`, 28, true);

        const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/dist/transformers.min.js');
        env.allowLocalModels = false;
        env.useBrowserCache = true;

        const makePipe = (dev) => pipeline('automatic-speech-recognition', model, {
          device: dev,
          dtype: dev === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
          progress_callback: (p) => {
            if (p.status === 'progress' && !controller.signal.aborted) {
              setProgress(true, \`Downloading \${p.file || 'model weights'} (\${Math.round(p.progress)}%)...\`, 28 + p.progress * 0.56, true);
            }
          }
        });

        let out;
        try {
          const pipe = await makePipe(device);
          if (controller.signal.aborted) return;
          setProgress(true, \`Transcribing speech locally (\${device.toUpperCase()})...\`, 88, true);
          out = await pipe(samples, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true });
        } catch (gpuErr) {
          if (controller.signal.aborted) return;
          if (device === 'webgpu') {
            console.warn('[CueCraft Whisper] WebGPU failed, falling back to WASM:', gpuErr);
            device = 'wasm';
            setProgress(true, 'WebGPU unavailable — falling back to WASM...', 35, true);
            const pipe = await makePipe('wasm');
            if (controller.signal.aborted) return;
            setProgress(true, 'Transcribing speech locally (WASM)...', 88, true);
            out = await pipe(samples, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true });
          } else {
            throw gpuErr;
          }
        }

        if (controller.signal.aborted) return;
        const normalized = [];
        for (let i = 0; i < (out.chunks || []).length; i++) {
          const ch = out.chunks[i];
          const text = (ch.text || '').trim();
          if (!text) continue;
          const prevEnd = normalized.length ? normalized[normalized.length - 1].end : 0;
          const start = typeof ch.timestamp?.[0] === 'number' ? ch.timestamp[0] : prevEnd;
          const end = typeof ch.timestamp?.[1] === 'number' ? Math.max(start + 0.5, ch.timestamp[1]) : Math.max(start + 1.5, duration);
          normalized.push(...distributeCues(splitIntoBalancedCues(text, 5), start, end));
        }
        state.captions = normalized;
        if (state.captions.length === 0 && out.text && out.text.trim()) {
          state.captions = distributeCues(splitIntoBalancedCues(out.text.trim(), 5), 0, Math.max(2, duration));
        }

        renderCaptions();
        if (state.captions.length === 0) {
          setProgress(false);
          showError('Whisper completed, but no speech was detected in the audio.');
        } else {
          setProgress(true, \`Auto-generated \${state.captions.length} timed captions (\${device.toUpperCase()}).\`, 100, false);
          setTimeout(() => setProgress(false), 2400);
        }
      } catch (err) {
        if (controller.signal.aborted || fmtErr(err) === 'Cancelled.') {
          setProgress(false);
          return;
        }
        setProgress(false);
        showError(fmtErr(err));
      } finally {
        if (state.abortController === controller) state.abortController = null;
      }
    }

    let lastFrame = performance.now();
    function tick(now) {
      const dt = (now - lastFrame) / 1000;
      lastFrame = now;
      if (state.isDemo && state.playing) {
        state.currentTime += dt;
        if (state.currentTime >= state.duration) state.currentTime = 0;
      } else if (!state.isDemo && videoEl.src) {
        state.currentTime = videoEl.currentTime;
      }
      $('scrubber').max = state.duration || 1;
      $('scrubber').value = state.currentTime;
      $('timeReadout').textContent = fmtDisplay(state.currentTime) + ' / ' + fmtDisplay(state.duration);
      drawOverlay();
      requestAnimationFrame(tick);
    }

    $('videoInput').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      state.file = file;
      state.isDemo = false;
      clearError();
      videoEl.src = URL.createObjectURL(file);
      videoEl.classList.remove('hidden');
      $('emptyState').classList.add('hidden');
      $('transcribeBtn').disabled = false;
      videoEl.onloadedmetadata = () => {
        state.duration = videoEl.duration;
        if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
          applyAspectRatio(videoEl.videoHeight >= videoEl.videoWidth ? '9:16' : '16:9');
        }
      };
      runLocalTranscription();
    };

    $('transcribeBtn').onclick = runLocalTranscription;
    $('split5Btn').onclick = () => rechunkAllCaptions(5);

    $('demoBtn').onclick = () => {
      state.isDemo = true;
      state.duration = 20;
      state.currentTime = 0.5;
      state.playing = true;
      clearError();
      $('emptyState').classList.add('hidden');
      videoEl.classList.add('hidden');
      state.captions = [
        { start: 0.4, end: 2.3, text: 'Every great story deserves' },
        { start: 2.3, end: 4.5, text: 'captions built for vertical.' },
        { start: 4.8, end: 6.9, text: 'Whisper AI runs locally' },
        { start: 6.9, end: 9.2, text: 'right inside your browser.' },
        { start: 9.5, end: 11.9, text: 'Switch templates, tweak fonts,' },
        { start: 11.9, end: 14.5, text: 'and stay inside 9:16 safely.' },
        { start: 14.8, end: 17.1, text: 'Export clean SRT, VTT, ASS,' },
        { start: 17.1, end: 19.6, text: 'or burned-in vertical video.' }
      ];
      renderCaptions();
    };

    $('playBtn').onclick = () => {
      state.playing = !state.playing;
      $('playBtn').textContent = state.playing ? 'Pause' : 'Play';
      if (!state.isDemo && videoEl.src) state.playing ? videoEl.play() : videoEl.pause();
    };
    $('muteBtn').onclick = () => {
      videoEl.muted = !videoEl.muted;
      $('muteBtn').textContent = videoEl.muted ? 'Unmute' : 'Mute';
    };
    $('scrubber').oninput = (e) => {
      state.currentTime = Number(e.target.value);
      if (!state.isDemo && videoEl.src) videoEl.currentTime = state.currentTime;
    };
    $('addCapBtn').onclick = () => {
      state.captions.push({ start: state.currentTime, end: state.currentTime + 3, text: 'New caption text' });
      renderCaptions();
    };

    $('exportSrtBtn').onclick = () => {
      const srt = state.captions.map((c, i) => \`\${i+1}\\n\${fmtSRT(c.start)} --> \${fmtSRT(c.end)}\\n\${transformText(c.text)}\`).join('\\n\\n');
      downloadText(srt + '\\n', 'captions.srt', 'text/plain');
    };
    $('exportVttBtn').onclick = () => {
      const vtt = 'WEBVTT\\n\\n' + state.captions.map((c, i) => \`\${i+1}\\n\${fmtSRT(c.start).replace(',','.')} --> \${fmtSRT(c.end).replace(',','.')}\\n\${transformText(c.text)}\`).join('\\n\\n');
      downloadText(vtt + '\\n', 'captions.vtt', 'text/vtt');
    };
    $('exportAssBtn').onclick = () => {
      const s = state.style;
      const box = s.bgOpacity > 0.05;
      const header = \`[Script Info]\\nTitle: CueCraft\\nScriptType: v4.00+\\nPlayResX: 1280\\nPlayResY: 720\\n\\n[V4+ Styles]\\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\\nStyle: Default,\${s.fontFamily},\${s.fontSize},\${hexToASS(s.textColor,1)},\${hexToASS(s.textColor,1)},\${box?hexToASS(s.bgColor,s.bgOpacity):hexToASS(s.strokeColor,1)},\${hexToASS(s.bgColor,box?s.bgOpacity:0.6)},\${s.fontWeight>=700?-1:0},0,0,0,100,100,\${s.letterSpacing},0,\${box?3:1},\${box?8:s.strokeWidth},\${s.dropShadow&&!box?2:0},2,60,60,\${Math.round((100-s.verticalPos)*7.2)},1\\n\\n[Events]\\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\\n\`;
      const ev = state.captions.map((c) => \`Dialogue: 0,\${fmtASS(c.start)},\${fmtASS(c.end)},Default,,0,0,0,,\${transformText(c.text)}\`).join('\\n');
      downloadText(header + ev + '\\n', 'captions.ass', 'text/plain');
    };
    $('exportVideoBtn').onclick = async () => {
      if (!state.duration) { setProgress(true, 'Upload a video or load the sample demo first.', 0, false); setTimeout(() => setProgress(false), 2400); return; }
      const ew = state.aspectRatio === '9:16' ? 720 : 1280;
      const eh = state.aspectRatio === '9:16' ? 1280 : 720;
      const exp = document.createElement('canvas'); exp.width = ew; exp.height = eh;
      const ectx = exp.getContext('2d');
      const stream = exp.captureStream(30);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType: mime });
      const chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'cuecraft-burned.webm'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setProgress(false);
      };
      const t0 = performance.now();
      if (!state.isDemo) { videoEl.currentTime = 0; videoEl.muted = true; await videoEl.play(); }
      rec.start(200);
      setProgress(true, 'Recording burned-in video...', 0, false);
      const loop = () => {
        const t = state.isDemo ? (performance.now() - t0) / 1000 : videoEl.currentTime;
        state.currentTime = t;
        if (state.isDemo) {
          const grad = ectx.createLinearGradient(0, 0, ew, eh);
          grad.addColorStop(0, '#101622'); grad.addColorStop(1, '#1A130D');
          ectx.fillStyle = grad; ectx.fillRect(0, 0, ew, eh);
        } else {
          ectx.fillStyle = '#050608'; ectx.fillRect(0, 0, ew, eh);
          const vw = videoEl.videoWidth || ew; const vh = videoEl.videoHeight || eh;
          const sc = Math.min(ew / vw, eh / vh);
          ectx.drawImage(videoEl, (ew - vw * sc) / 2, (eh - vh * sc) / 2, vw * sc, vh * sc);
        }
        drawOverlay(ectx, ew, eh);
        setProgress(true, 'Recording burned-in video...', Math.min(99, (t / state.duration) * 100), false);
        if (t >= state.duration || (!state.isDemo && videoEl.ended)) { rec.stop(); if (!state.isDemo) videoEl.pause(); return; }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    };

    const bind = (id, key, parse = (v) => v, valId = null, mult = 1) => {
      $(id).oninput = (e) => {
        state.style[key] = parse(e.target.type === 'checkbox' ? e.target.checked : e.target.value);
        if (valId) $(valId).textContent = Math.round(state.style[key] * mult * 10) / 10;
        drawOverlay();
      };
    };
    bind('fontFamily', 'fontFamily');
    bind('fontSize', 'fontSize', Number, 'fontSizeVal');
    bind('fontWeight', 'fontWeight', Number);
    bind('textTransform', 'textTransform');
    bind('letterSpacing', 'letterSpacing', Number, 'letterSpacingVal');
    bind('lineHeight', 'lineHeight', Number, 'lineHeightVal');
    bind('verticalPos', 'verticalPos', Number, 'verticalPosVal');
    bind('maxWidth', 'maxWidth', Number, 'maxWidthVal');
    bind('textColor', 'textColor');
    bind('strokeColor', 'strokeColor');
    bind('bgColor', 'bgColor');
    bind('strokeWidth', 'strokeWidth', Number, 'strokeWidthVal');
    bind('bgOpacity', 'bgOpacity', Number, 'bgOpacityVal', 100);
    bind('dropShadow', 'dropShadow', Boolean);

    renderTemplates();
    syncControls();
    renderCaptions();
    requestAnimationFrame(tick);
  </script>
</body>
</html>`;
}
