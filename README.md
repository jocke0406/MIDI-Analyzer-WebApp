# 🎹 MIDI Analyzer WebApp

**Analyseur MIDI simple, complet et 100% offline**.  
Chargez un fichier `.mid`, visualisez ses métadonnées, ses pistes et ses caractéristiques, puis exportez le tout en **JSON lisible** (y compris une matrice temporelle exploitable avec Python, R ou autre).

👉 Démo utilisable directement dans votre navigateur (via GitHub Pages) ou en local avec un serveur statique (`http-server`, `live-server`…).

---

## ✨ Fonctionnalités

- **Chargement d’un fichier `.mid`** (un à la fois).
- **Aperçu global** du morceau :
  - durée totale
  - PPQ (ticks par noire)
  - nombre de pistes (vides / non vides)
  - total de notes
  - nombre de changements de tempo & BPM initial
- **Détails des tempos, signatures rythmiques et tonalités**.
- **Analyse piste par piste** :
  - nom & instrument
  - canal MIDI
  - nombre de notes
  - tessiture (pitch min–max)
  - durée de la piste
  - densité (notes/s)
  - vélocité moyenne (0–127)
  - contrôleurs MIDI utilisés (CC)
  - Pitch Bend et Aftertouch
- **Export JSON complet** contenant :
  - métadonnées globales (durée, tempo, signatures, tonalités…)
  - résumé global (nombre total de notes, pitch min–max, etc.)
  - infos détaillées pour chaque piste
  - **matrice temporelle** (timeline découpée en pas de temps avec notes actives et vélocités)
  - densité de notes par pas et par intervalles de temps (bins de 250 ms).

---

## 📦 Export JSON

L’export produit un `.json` structuré qui peut être facilement traité dans Python, R, MATLAB ou autre.

Exemple simplifié :

```json
{
  "file": "demo.mid",
  "meta": {
    "durationSec": 120.532,
    "ppq": 480,
    "tracks": 4,
    "tempos": [{ "bpm": 120, "time": 0 }],
    "timeSignatures": [{ "time": 0, "num": 4, "den": 4 }],
    "keySignatures": [{ "time": 0, "key": "C", "scale": "major" }]
  },
  "summary": {
    "totalNotes": 850,
    "nonEmptyTracks": 3,
    "pitchMin": 36,
    "pitchMax": 96
  },
  "tracks": [
    {
      "index": 0,
      "name": "Piano RH",
      "channel": 1,
      "instrument": { "name": "Acoustic Grand Piano", "program": 0 },
      "notes": [
        { "time": 0.0, "duration": 0.5, "midi": 60, "velocity": 90 },
        { "time": 0.5, "duration": 0.5, "midi": 62, "velocity": 85 }
      ],
      "ccUsed": [64],
      "pitchBends": 0,
      "aftertouch": 0
    }
  ],
  "grid": {
    "mode": "seconds",
    "stepSec": 0.02,
    "steps": 6026,
    "pitches": [36, 37, ..., 96]
  },
  "matrix": [
    [{ "p": 60, "v": 90 }],
    [{ "p": 62, "v": 85 }],
    []
  ],
  "densities": {
    "notesPerStep": [0, 1, 0, 2, ...],
    "notesPerSecondBin": {
      "binSec": 0.25,
      "values": [10, 12, 9, ...]
    }
  }
}
```

👉 **En clair** :

- tu as tout pour **visualiser, traiter ou réarranger** un fichier MIDI.
- la matrice temporelle est exploitable pour de la **data science musicale** (analyse statistique, machine learning, génération de partitions, etc.).

---

## 🚀 Installation & Usage

### 1. Clonez le dépôt

```bash
git clone https://github.com/jocke0406/MIDI-Analyzer-WebApp.git
cd MIDI-Analyzer-WebApp
```

### 2. Lancez un serveur local

Avec Node.js installé :

```bash
npm install -g http-server
http-server .
```

### 3. Ouvrez dans votre navigateur

Allez sur [http://localhost:8080](http://localhost:8080)  
➡️ Importez un fichier `.mid` et explorez les résultats.

---

## 🌐 Déploiement GitHub Pages

L’appli étant 100% statique, vous pouvez l’héberger directement avec **GitHub Pages** :

- Poussez le dépôt sur GitHub.
- Activez Pages (branche `main`, dossier `/`).
- L’outil sera disponible publiquement à une URL du type :
  ```
  https://ton-pseudo.github.io/MIDI-Analyzer-WebApp
  ```

---

## 🛠️ Stack technique

- **[Tone.js MIDI](https://github.com/Tonejs/Midi)** → parsing MIDI fiable côté navigateur.
- **Vanilla JS + DOM API** → pas de framework nécessaire.
- **HTML + CSS responsive** → interface simple et claire.

---

## 📜 Licence

Projet distribué sous licence **MIT**.  
Utilisable, modifiable et partageable librement.
