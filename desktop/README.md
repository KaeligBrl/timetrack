# TimeTrack Desktop

Application bureau Tauri pour macOS (menu bar) et Windows (widget flottant).

## Structure

```
desktop/
├── ui/
│   ├── index.html    — Fenêtre principale (dashboard complet)
│   └── popup.html    — Popup tray/widget (timer + projets)
└── src-tauri/
    ├── Cargo.toml
    ├── tauri.conf.json
    └── src/
        ├── main.rs
        └── lib.rs
```

## Design

Le design suit les maquettes du canvas "TimeTrack — Mockups UI" :

- **macOS** : icône dans la menu bar, clic → popup 280×420 ancré sous l'icône
- **Windows** : widget flottant 280×420, déplaçable sur le bureau

Palette : Teal `#0D9488` / Slate `#0F172A` — Inter + Space Grotesk

## Prérequis

- [Rust](https://rustup.rs/) — `rustup update`
- [Node.js](https://nodejs.org/) ≥ 18
- macOS : Xcode Command Line Tools
- Windows : Visual Studio Build Tools

## Lancer en développement

```bash
cd desktop
npm install
npm run dev
```

## Build

```bash
npm run build
# → macOS : .app + .dmg dans src-tauri/target/release/bundle/
# → Windows : .exe + .msi dans src-tauri/target/release/bundle/
```

## Branches

- `feature/tauri-design` — UI / design (cette branche)
- `feature/tauri-timer`  — Intégration Supabase + timer fonctionnel
