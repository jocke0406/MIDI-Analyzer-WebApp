// ---------- Helpers ----------
const byId = (id) => document.getElementById(id);
const fmt2 = (n) => String(n).padStart(2, "0");
function fmtTime(sec) {
  const ms = Math.round((sec % 1) * 1000);
  const s = Math.floor(sec) % 60;
  const m = Math.floor(sec / 60) % 60;
  const h = Math.floor(sec / 3600);
  return (
    (h ? h + ":" : "") +
    fmt2(m) +
    ":" +
    fmt2(s) +
    "." +
    String(ms).padStart(3, "0")
  );
}
const noteName = (m) =>
  Midi.midiToNoteName ? Midi.midiToNoteName(m) : String(m);

// ---------- Éléments ----------
const input = byId("midiFile");
const exportAnalysis = byId("exportJson");
const exportMatrix = byId("exportMatrix");
const globalGrid = byId("global-grid");
const temposList = byId("tempos-list");
const timesigsList = byId("timesigs-list");
const keysigsList = byId("keysigs-list");
const tracksBody = byId("tracks-body");

// ---------- État courant (mono-fichier) ----------
let currentFileName = null;
let currentMidi = null; // instance Midi pour ce fichier
let lastAnalysis = null; // objet d’analyse (pour export .json)

// ---------- Sélection d’un fichier ----------
input.addEventListener("change", async (e) => {
  disable(exportAnalysis, true);
  disable(exportMatrix, true);
  lastAnalysis = null;
  currentMidi = null;
  currentFileName = null;

  const file = e.target.files?.[0];
  if (!file) return;

  if (typeof Midi === "undefined") {
    console.error("tonejs-midi.min.js non chargé.");
    alert(
      "Bibliothèque MIDI non chargée. Vérifie <script src='libs/tonejs-midi.min.js'>"
    );
    return;
  }

  try {
    const buf = await file.arrayBuffer();
    const midi = new Midi(buf);

    currentFileName = file.name;
    currentMidi = midi;

    // Construire l’analyse et rendre l’UI
    const analysis = buildSingleAnalysis(midi, file.name);
    renderFromAnalysis(analysis);
    lastAnalysis = analysis;

    // Activer les exports pour CE fichier
    disable(exportAnalysis, false);
    disable(exportMatrix, false);
  } catch (err) {
    console.error("Erreur lors du chargement/parsing du MIDI :", err);
    alert("Fichier MIDI invalide ou corrompu (voir console).");
  }
});

// ---------- Export : analyse (.json) ----------
exportAnalysis.addEventListener("click", () => {
  if (!lastAnalysis) return;
  downloadJSON(lastAnalysis, (lastAnalysis.file || "analysis") + ".json");
});

// ---------- Export : matrice (.matrix.json) pour CE fichier ----------
exportMatrix.addEventListener("click", () => {
  if (!currentMidi || !currentFileName) return;
  const json = buildMidiMatrixJSON(currentMidi, {
    mode: "seconds", // "seconds" ou "beats"
    stepSec: 0.02, // 20 ms si "seconds"
    stepBeats: 1 / 16, // si "beats"
  });
  const out = currentFileName.replace(/\.(mid|midi)$/i, "") + ".matrix.json";
  downloadJSON(json, out);
});

// ---------- Construction ANALYSE (mono-fichier) ----------
function buildSingleAnalysis(midi, fileName) {
  // Header
  const ppq = midi.header.ppq;
  const duration = midi.duration;
  const tempos = midi.header.tempos || [];
  const timeSigs = midi.header.timeSignatures || [];
  const keySigs = midi.header.keySignatures || [];

  // Pistes → stats
  const tracks = midi.tracks.map((t, idx) => {
    const notes = t.notes || [];
    const nCount = notes.length;

    // bornes temporelles
    let tStart = nCount ? notes[0].time : 0;
    let tEnd = nCount
      ? notes[notes.length - 1].time + notes[notes.length - 1].duration
      : 0;
    if (nCount) {
      for (const n of notes) {
        tStart = Math.min(tStart, n.time);
        tEnd = Math.max(tEnd, n.time + n.duration);
      }
    }
    const tDur = Math.max(0, tEnd - tStart);

    // pitch min/max
    let pMin = null,
      pMax = null;
    for (const n of notes) {
      pMin = pMin === null ? n.midi : Math.min(pMin, n.midi);
      pMax = pMax === null ? n.midi : Math.max(pMax, n.midi);
    }

    // vélocité moyenne
    let vSum = 0;
    for (const n of notes) vSum += n.velocity || 0;
    const vAvg127 = Math.round((nCount ? vSum / nCount : 0) * 127);

    // canal / instrument
    const channel = typeof t.channel === "number" ? t.channel : "—";
    const instrName = t.instrument?.name || "—";
    const program =
      typeof t.instrument?.number === "number" ? t.instrument.number : null;

    // CC / pitch bend / aftertouch
    const ccMap = t.controlChanges || {};
    const ccUsed = Object.keys(ccMap)
      .map(Number)
      .sort((a, b) => a - b);
    const pitchBends = (t.pitchBends || []).length;
    const aftertouch = (t.aftertouch || []).length;

    // densité
    const density = tDur > 0 ? nCount / tDur : 0;

    return {
      idx: idx,
      name: t.name || `Track ${idx + 1}`,
      channel,
      instrument: instrName,
      program,
      notes: nCount,
      pitchMin: pMin,
      pitchMax: pMax,
      timeStart: tStart,
      timeEnd: tEnd,
      timeDur: tDur,
      density,
      velAvg127: vAvg127,
      ccUsed,
      pitchBends,
      aftertouch,
    };
  });

  const totalNotes = tracks.reduce((a, t) => a + t.notes, 0);
  const nonEmptyTracks = tracks.filter((t) => t.notes > 0).length;
  const bpmNow = tempos.length ? Math.round(tempos[0].bpm) : "—";

  return {
    file: fileName,
    meta: {
      durationSec: duration,
      ppq,
      trackCount: midi.tracks.length,
      tempos: tempos.map((t) => ({ bpm: t.bpm, time: t.time })),
      timeSignatures: timeSigs.map((s) => ({
        time: s.time,
        num: s.numerator,
        den: s.denominator,
      })),
      keySignatures: keySigs.map((k) => ({
        time: k.time,
        key: k.key,
        scale: k.scale,
      })),
    },
    tracks,
    summary: { totalNotes, nonEmptyTracks },
  };
}

// ---------- Rendu UI ----------
function renderFromAnalysis(a) {
  renderGlobal({
    fileName: a.file,
    duration: a.meta.durationSec,
    ppq: a.meta.ppq,
    trackCount: a.meta.trackCount,
    nonEmptyTracks: a.summary.nonEmptyTracks,
    totalNotes: a.summary.totalNotes,
    tempoCount: a.meta.tempos.length,
    bpmNow: a.meta.tempos.length ? Math.round(a.meta.tempos[0].bpm) : "—",
  });
  renderTempos(a.meta.tempos);
  renderSignatures(
    a.meta.timeSignatures.map((s) => ({
      time: s.time,
      numerator: s.num,
      denominator: s.den,
    })),
    a.meta.keySignatures.map((k) => ({
      time: k.time,
      key: k.key,
      scale: k.scale,
    }))
  );
  renderTracks(a.tracks);
}

function renderGlobal(g) {
  globalGrid.innerHTML = "";
  const items = [
    kv("Fichier", g.fileName),
    kv("Durée totale", fmtTime(g.duration)),
    kv("PPQ (ticks/negra)", g.ppq),
    kv("Pistes (non vides / total)", `${g.nonEmptyTracks} / ${g.trackCount}`),
    kv("Total notes", g.totalNotes),
    kv("Tempos (# / bpm initial)", `${g.tempoCount} / ${g.bpmNow}`),
  ];
  items.forEach((el) => globalGrid.appendChild(el));
}
function kv(k, v) {
  const div = document.createElement("div");
  div.className = "kv";
  div.innerHTML = `<div class="k">${k}</div><div class="v">${v}</div>`;
  return div;
}
function renderTempos(tempos) {
  temposList.innerHTML = "";
  if (!tempos.length) {
    temposList.innerHTML = `<div class="item">— Aucun tempo défini (par défaut 120 bpm)</div>`;
    return;
  }
  tempos.forEach((t, i) => {
    const el = document.createElement("div");
    el.className = "item";
    el.textContent = `#${i + 1} — ${Math.round(t.bpm)} bpm @ ${fmtTime(
      t.time
    )}`;
    temposList.appendChild(el);
  });
}
function renderSignatures(ts, ks) {
  timesigsList.innerHTML = "";
  keysigsList.innerHTML = "";
  if (!ts.length)
    timesigsList.innerHTML = `<div class="item">— Aucune mesure</div>`;
  if (!ks.length)
    keysigsList.innerHTML = `<div class="item">— Aucune tonalité</div>`;
  ts.forEach((s, i) => {
    const el = document.createElement("div");
    el.className = "item";
    el.textContent = `#${i + 1} — ${s.numerator}/${s.denominator} @ ${fmtTime(
      s.time
    )}`;
    timesigsList.appendChild(el);
  });
  ks.forEach((k, i) => {
    const el = document.createElement("div");
    el.className = "item";
    el.textContent = `#${i + 1} — ${k.key} ${k.scale} @ ${fmtTime(k.time)}`;
    keysigsList.appendChild(el);
  });
}
function renderTracks(rows) {
  tracksBody.innerHTML = "";
  rows.forEach((r) => {
    const tr = document.createElement("tr");
    const pitchRange =
      r.pitchMin == null
        ? "—"
        : `${noteName(r.pitchMin)}–${noteName(r.pitchMax)}`;
    const ccText = r.ccUsed.length
      ? r.ccUsed.map((n) => `CC${n}`).join(", ")
      : "—";
    tr.innerHTML = `
      <td>${r.idx + 1}</td>
      <td>${escapeHtml(r.name)}</td>
      <td>${escapeHtml(r.instrument)}${
      r.program != null
        ? ` <span style="opacity:.7">(prog ${r.program})</span>`
        : ""
    }</td>
      <td>${r.channel}</td>
      <td>${r.notes}</td>
      <td>${pitchRange}</td>
      <td>${fmtTime(r.timeDur)}</td>
      <td>${r.density.toFixed(3)}</td>
      <td>${r.velAvg127}</td>
      <td><code>${ccText}</code></td>
      <td>${r.pitchBends}</td>
      <td>${r.aftertouch}</td>
    `;
    tracksBody.appendChild(tr);
  });
}
function escapeHtml(s) {
  return String(s).replace(
    /[&<>"']/g,
    (m) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[
        m
      ])
  );
}

// ---------- Matrice (sparse) ----------
function buildMidiMatrixJSON(midi, { mode, stepSec, stepBeats }) {
  const duration = midi.duration;
  const ppq = midi.header.ppq;

  const tempos =
    midi.header.tempos && midi.header.tempos.length
      ? midi.header.tempos.map((t) => ({ bpm: t.bpm, time: t.time }))
      : [{ bpm: 120, time: 0 }];
  const timeSignatures = (midi.header.timeSignatures || []).map((s) => ({
    time: s.time,
    num: s.numerator,
    den: s.denominator,
  }));
  const keySignatures = (midi.header.keySignatures || []).map((k) => ({
    time: k.time,
    key: k.key,
    scale: k.scale,
  }));

  // Notes à plat
  const allNotes = [];
  let pitchMin = Infinity,
    pitchMax = -Infinity;
  const trackSummaries = midi.tracks.map((t, ti) => {
    const notes = t.notes || [];
    for (const n of notes) {
      allNotes.push({
        trackIndex: ti,
        time: n.time,
        duration: n.duration,
        midi: n.midi,
        velocity: n.velocity || 0,
      });
      pitchMin = Math.min(pitchMin, n.midi);
      pitchMax = Math.max(pitchMax, n.midi);
    }
    const ccMap = t.controlChanges || {};
    const ccUsed = Object.keys(ccMap)
      .map(Number)
      .sort((a, b) => a - b);
    const pb = (t.pitchBends || []).length;
    const at = (t.aftertouch || []).length;
    const channel = typeof t.channel === "number" ? t.channel : 0;
    const program =
      typeof t.instrument?.number === "number" ? t.instrument.number : null;
    return {
      index: ti,
      name: t.name || `Track ${ti + 1}`,
      channel,
      instrument: { name: t.instrument?.name || "—", program },
      notes: notes.map((n) => ({
        time: n.time,
        duration: n.duration,
        midi: n.midi,
        velocity: +(n.velocity || 0).toFixed(3),
      })),
      ccUsed,
      pitchBends: pb,
      aftertouch: at,
    };
  });

  if (!isFinite(pitchMin)) {
    pitchMin = 60;
    pitchMax = 60;
  }
  const pitches = [];
  for (let p = pitchMin; p <= pitchMax; p++) pitches.push(p);

  // Grille (seconds par défaut)
  let stepDurSec;
  if (mode === "beats") {
    const bpm0 = tempos[0].bpm || 120;
    stepDurSec = (60 / bpm0) * stepBeats; // approx si tempo variable
  } else {
    stepDurSec = stepSec;
  }
  const steps = Math.ceil(duration / stepDurSec);

  // Matrice sparse + densités
  const data = new Array(steps).fill(0).map(() => []);
  const notesPerStep = new Array(steps).fill(0);

  for (const n of allNotes) {
    const start = Math.max(0, Math.floor(n.time / stepDurSec));
    const endTime = n.time + n.duration;
    const end = Math.min(steps - 1, Math.ceil(endTime / stepDurSec));
    const v127 = Math.round((n.velocity || 0) * 127);
    for (let s = start; s <= end; s++) data[s].push({ p: n.midi, v: v127 });
    if (start >= 0 && start < steps) notesPerStep[start] += 1;
  }

  const binSec = 0.25;
  const bins = Math.max(1, Math.ceil(duration / binSec));
  const notesPerSecondBin = new Array(bins).fill(0);
  for (const n of allNotes) {
    const b = Math.min(bins - 1, Math.floor(n.time / binSec));
    notesPerSecondBin[b] += 1;
  }

  return {
    file: currentFileName || midi.name || "untitled",
    meta: {
      durationSec: +duration.toFixed(3),
      ppq,
      tracks: midi.tracks.length,
      tempos,
      timeSignatures,
      keySignatures,
    },
    summary: {
      totalNotes: allNotes.length,
      nonEmptyTracks: trackSummaries.filter((t) => t.notes.length > 0).length,
      pitchMin,
      pitchMax,
    },
    tracks: trackSummaries,
    grid: {
      mode,
      stepSec: mode === "seconds" ? stepDurSec : null,
      stepBeats: mode === "beats" ? stepBeats : null,
      steps,
      pitches,
    },
    matrix: data,
    densities: {
      notesPerStep,
      notesPerSecondBin: { binSec, values: notesPerSecondBin },
    },
  };
}

// ---------- utils ----------
function downloadJSON(obj, fileName) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
function disable(btn, flag) {
  if (btn) btn.disabled = !!flag;
}
