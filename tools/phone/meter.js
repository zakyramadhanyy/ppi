// Measures the page on a real phone. Added by tools/phone/serve.py only; never part of the site.
(() => {
  const SCENES = [["Pembuka", 0], ["Dial", 4.8], ["Case", 12], ["Mesin", 19.6], ["Di tangan", 29.3], ["Penutup", 36]];
  const SECONDS = 52;
  const QUESTIONS = [
    "Gerak terasa halus saat digulir dengan jari",
    "Bentuk jam tidak gepeng atau memanjang",
    "Gambar tidak melompat saat bilah alamat muncul atau hilang",
    "Garis dan label tepat menempel pada bagian jam",
    "Semua teks terbaca, tidak terpotong atau bertumpuk",
    "Jarum menunjukkan jam yang sama dengan HP",
    "Di adegan akhir: geser ke samping memutar jam, geser ke atas tetap menggulir",
    "Pindah aplikasi 10 detik lalu kembali: jam masih tampil",
    "HP diputar mendatar lalu tegak: tampilan tetap rapi",
    "Kilau bergerak saat HP dimiringkan (iPhone: tekan Tilt for light dulu)",
    "HP tidak terasa panas",
  ];
  const log = { errors: [], cls: 0, lcp: null, resizes: 0, contextLost: 0, ratios: [], tilt: 0 };
  const note = (m) => log.errors.length < 40 && log.errors.push(String(m).slice(0, 300));
  addEventListener("error", (e) => note(e.message || `gagal memuat ${e.target?.src || e.target?.href}`), true);
  addEventListener("unhandledrejection", (e) => note(e.reason));
  for (const kind of ["error", "warn"]) {
    const plain = console[kind];
    console[kind] = (...a) => { note(`${kind}: ${a.join(" ")}`); plain.apply(console, a); };
  }
  const watchFor = (type, use) => {
    if (PerformanceObserver.supportedEntryTypes?.includes(type)) new PerformanceObserver((l) => l.getEntries().forEach(use)).observe({ type, buffered: true });
    else return false;
    return true;
  };
  const hasCls = watchFor("layout-shift", (e) => { if (!e.hadRecentInput) log.cls += e.value; });
  watchFor("largest-contentful-paint", (e) => { log.lcp = Math.round(e.startTime); });
  addEventListener("resize", () => log.resizes++);
  addEventListener("deviceorientation", (e) => { if (e.beta !== null) log.tilt++; });
  addEventListener("webglcontextlost", () => log.contextLost++, true);

  const frames = { auto: SCENES.map(() => []), hand: SCENES.map(() => []) };
  let mode = null, last = 0, t = 0, moving = 0, began = 0, stretch = 0, readyAt = null, shown = 0, recent = [];
  const sceneAt = (s) => SCENES.findLastIndex(([, start]) => s >= start - 0.3);
  const length = () => document.documentElement.scrollHeight - innerHeight;

  addEventListener("DOMContentLoaded", () => {
    const host = document.body.appendChild(document.createElement("div"));
    host.style.cssText = "position:fixed;z-index:99;top:0;left:0;right:0;height:0";
    const ui = host.attachShadow({ mode: "open" });
    ui.innerHTML = `<style>
      *{box-sizing:border-box;font:15px/1.4 system-ui,sans-serif}
      .pill{position:absolute;top:calc(env(safe-area-inset-top) + 56px);left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;white-space:nowrap;background:#000d;color:#fff;border-radius:99px;padding:6px 6px 6px 14px;font-variant-numeric:tabular-nums}
      button{border:0;border-radius:99px;padding:10px 16px;background:#e9bba6;color:#241417;font-weight:600}
      .sheet{position:fixed;inset:0;height:100%;overflow:auto;overscroll-behavior:contain;background:#160709;color:#fff;padding:24px 18px 120px}
      h2{font-size:20px;margin:0 0 8px} p{margin:0 0 14px;color:#dcc}
      .q{border-top:1px solid #fff3;padding:12px 0} .q div{display:flex;gap:8px;margin-top:8px}
      .q button{background:#fff2;color:#fff} .q button.on{background:#e9bba6;color:#241417}
      pre{white-space:pre-wrap;font:13px/1.5 ui-monospace,monospace} [hidden]{display:none!important}
      .small{top:calc(env(safe-area-inset-top) + 8px);padding:0;background:none} .small span{display:none} .small button{padding:7px 14px;font-size:13px}
    </style><div class="pill"><span>memuat…</span><button hidden></button></div><div class="sheet" data-lenis-prevent hidden></div>`;
    const text = ui.querySelector("span"), button = ui.querySelector(".pill button"), sheet = ui.querySelector(".sheet"), pill = ui.querySelector(".pill");
    const answers = {};

    const check = () => {
      const c = document.querySelector("canvas.stage"), b = c.getBoundingClientRect();
      if (b.height && c.height) stretch = Math.max(stretch, Math.abs(b.width / b.height / (c.width / c.height) - 1));
      const ratio = +(c.width / b.width).toFixed(2);
      if (log.ratios.at(-1)?.[1] !== ratio) log.ratios.push([+t.toFixed(1), ratio]);
    };
    let settled = 0;
    const loop = (now) => {
      requestAnimationFrame(loop);
      const d = now - last;
      last = now;
      const s = window.__showcase?.scroll;
      if (!s) return;
      t = s.value * 39;
      if (Math.abs(s.target - s.value) > 1e-5) moving = now;
      if (mode === "auto") {
        const k = Math.min(1, (now - began) / (SECONDS * 1000));
        scrollTo(0, k * length());
        if (k === 1 && now - moving > 200) finishAuto();
      }
      if (document.hidden || d <= 0 || d > 1000) return;
      if (mode && now - moving < 200) frames[mode][sceneAt(t)].push(d);
      recent.push(d);
      if (now - shown > 500) {
        shown = now;
        const mean = recent.reduce((a, x) => a + x, 0) / recent.length;
        recent = [];
        text.textContent = `${Math.round(1000 / mean)} fps · ${SCENES[sceneAt(t)][0]}`;
        if (++settled % 2) check();
      }
    };
    requestAnimationFrame(loop);

    const wait = setInterval(() => {
      const failed = !document.documentElement.classList.contains("live");
      if (!failed && !document.documentElement.dataset.ready) return;
      clearInterval(wait);
      if (failed) {
        text.textContent = "Mode gambar diam";
        button.textContent = "Kirim hasil";
        button.onclick = ask;
      } else {
        readyAt = Math.round(performance.now());
        button.textContent = "Mulai uji";
        button.onclick = () => { scrollTo(0, 0); button.hidden = true; setTimeout(() => { began = performance.now(); mode = "auto"; }, 1500); };
      }
      button.hidden = false;
    }, 200);

    const finishAuto = () => {
      const text = JSON.stringify(collect(false));
      keep(text);
      post(text);
      mode = "hand";
      button.hidden = false;
      button.textContent = "Lanjut";
      button.onclick = ask;
      sheet.hidden = false;
      pill.hidden = true;
      sheet.innerHTML = `<h2>Uji otomatis selesai</h2><p>Sekarang gulir sendiri dengan jari: pelan, cepat, lalu mundur. Coba juga putar jam di adegan akhir, putar HP, dan pindah aplikasi sebentar.</p><p>Setelah itu tekan <b>Lanjut</b> di bagian atas layar.</p><button>Mengerti</button>`;
      pill.classList.add("small"); // out of the way of the words being judged
      sheet.querySelector("button").onclick = () => { sheet.hidden = true; pill.hidden = false; };
    };

    const ask = () => {
      mode = null;
      sheet.hidden = false;
      pill.hidden = true;
      sheet.innerHTML = `<h2>Apa yang Anda lihat?</h2>${QUESTIONS.map((q, i) => `<div class="q" data-i="${i}">${q}<div><button>Ya</button><button>Tidak</button><button>Belum dicoba</button></div></div>`).join("")}<p></p><button class="send">Kirim hasil</button>`;
      sheet.scrollTop = 0;
      sheet.onclick = (e) => {
        const q = e.target.closest(".q");
        if (!q || e.target.tagName !== "BUTTON") return;
        answers[QUESTIONS[q.dataset.i]] = e.target.textContent;
        for (const b of q.querySelectorAll("button")) b.classList.toggle("on", b === e.target);
      };
      sheet.querySelector(".send").onclick = send;
    };

    const stats = (list) => {
      if (list.length < 10) return null;
      const s = [...list].sort((a, b) => a - b), sum = s.reduce((a, x) => a + x, 0);
      return { fps: +(1000 * s.length / sum).toFixed(1), p95: +s[Math.floor(s.length * 0.95)].toFixed(1), worst: Math.round(s.at(-1)), over50ms: s.filter((x) => x > 50).length, frames: s.length };
    };
    const summary = (set) => ({ all: stats(set.flat()), scenes: Object.fromEntries(SCENES.map(([n], i) => [n, stats(set[i])])) });

    // A report goes out by itself after the automatic run and again with the answers; the later one replaces
    // the first. Until the laptop has confirmed it, it stays on the phone and is sent again on the next visit.
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const keep = (text) => { try { text ? localStorage.setItem("uji", text) : localStorage.removeItem("uji"); } catch {} };
    const kept = () => { try { return localStorage.getItem("uji"); } catch { return null; } };
    const post = async (text) => {
      for (const pause of [0, 1500, 4000]) {
        await new Promise((r) => setTimeout(r, pause));
        try { if ((await fetch("/__report", { method: "POST", body: text })).ok) { if (kept() === text) keep(null); return true; } } catch {}
      }
      return false;
    };
    if (kept()) post(kept());

    const collect = (complete) => {
      let gpu = null;
      const show = window.__showcase;
      try {
        const gl = show.stage.renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
        gpu = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      } catch {}
      return {
        id, complete, when: new Date().toString(), agent: navigator.userAgent, gpu, screen: [screen.width, screen.height, devicePixelRatio], view: [innerWidth, innerHeight],
        animated: document.documentElement.classList.contains("live"), readyMs: readyAt, lcpMs: log.lcp, cls: hasCls ? +log.cls.toFixed(4) : null,
        stretch: +stretch.toFixed(4), pixelRatio: log.ratios, resizes: log.resizes, contextLost: log.contextLost, tilt: { secure: isSecureContext, asks: !!window.DeviceOrientationEvent?.requestPermission, readings: log.tilt }, errors: log.errors,
        auto: summary(frames.auto), hand: summary(frames.hand), answers,
      };
    };
    const send = async (e) => {
      const button = e.target;
      button.disabled = true;
      button.textContent = "Mengirim...";
      const report = collect(true), text = JSON.stringify(report);
      keep(text);
      const sent = await post(text);
      const a = report.auto.all;
      const row = (n, v) => `${n.padEnd(10)} ${v ? `${v.fps} fps, terburuk ${v.worst} ms` : "-"}`;
      sheet.onclick = null;
      sheet.innerHTML = `<h2></h2><pre></pre><button>Tutup</button>`;
      sheet.querySelector("h2").textContent = sent ? "Terkirim ke laptop" : "Gagal terkirim. Ambil tangkapan layar ini, lalu buka lagi alamat uji untuk mengirim ulang.";
      sheet.querySelector("pre").textContent = [
        a ? `${a.fps >= 30 ? "LOLOS" : "BELUM LOLOS"}: rata-rata ${a.fps} fps (minimal 30)` : "Uji otomatis belum dijalankan",
        ...SCENES.map(([n]) => row(n, report.auto.scenes[n])), "",
        `Siap dalam ${readyAt ?? "-"} ms`, `Bentuk jam: ${stretch < 0.01 ? "benar" : `meleset ${(stretch * 100).toFixed(1)}%`}`,
        `Kesalahan: ${log.errors.length}`, ...log.errors.slice(0, 5), "", navigator.userAgent,
      ].join("\n");
      sheet.querySelector("button").onclick = () => { sheet.hidden = true; pill.hidden = false; };
      sheet.scrollTop = 0;
    };
  });
})();
