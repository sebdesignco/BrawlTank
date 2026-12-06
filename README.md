# BrawlTank: Multiplayer

Rundenbasiertes Artillerie-Spiel für 2–6 Kommandanten an einem Gerät (Mensch und/oder KI) –
zerstörbares Gelände, Wind, Sold und Depot zwischen den Runden. Entwickelt für iPhone im Querformat.

## Inhalt

| Pfad | Zweck |
| --- | --- |
| `Game/` | Das komplette Spiel (Canvas + JavaScript). Sprites, Panoramen und Texturen in `Game/assets/` wurden mit Magnific erzeugt; Effekte und Sounds entstehen im Code |
| `tools/process_assets.py` | Bereitet die Magnific-Rohbilder auf (freistellen, Rohr vom Turm trennen, Texturen kachelbar machen, `Game/js/sprites.js` schreiben) |
| `ios/` | Xcode-Projekt: SwiftUI-App mit `WKWebView`, Querformat, Haptik-Bridge, App-Icon |

## Starten

- **iPhone / Simulator:** `ios/BrawlTank.xcodeproj` in Xcode öffnen, unter *Signing & Capabilities* das eigene Team wählen, auf ein iPhone 15 Pro ausführen.
- **Browser:** `Game/index.html` öffnen (Pfeiltasten = Winkel/Ladung, A/D = fahren, Leertaste = Feuer, Mausrad = Zoom).

## Spielinhalte

- Panzer: Leopard 2, M1 Abrams, T-34/85, Tiger I, M4 Sherman, Challenger 2, T-72, Panther
- Munition: Sprenggranate 7,5 cm, 8,8-cm-Granate, Rollmine, Bunkerbrecher, Katjuscha-Salve, Napalm, Streubombe, V2-Rakete, Luftschlag, Zar-Bombe, Erdwall
- Ausrüstung: Feldreparatur, Reaktivpanzerung, Fallschirm, Treibstoff
- Schauplätze: Steppe, Winter, Wüste, Nachtgefecht, Trümmerstadt
- KI in drei Stufen: Rekrut, Veteran, Elite
