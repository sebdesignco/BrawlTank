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
- **iPhone-Safari über GitHub Pages:** im Repo unter *Settings → Pages* „Deploy from a branch“, Standard-Branch, Ordner `/ (root)` wählen. Danach läuft das Spiel unter `https://sebdesignco.github.io/BrawlTank/`; über *Teilen → Zum Home-Bildschirm* startet es im Vollbild.
- **Browser:** `Game/index.html` öffnen (Pfeiltasten = Winkel/Ladung, A/D = fahren, Leertaste = Feuer, Mausrad = Zoom).

## Spielinhalte

- Panzer: Leopard 2, M1 Abrams, T-34/85, Tiger I, M4 Sherman, Challenger 2, T-72, Panther
- Munition: Sprenggranate 7,5 cm, 8,8-cm-Granate, Rollmine (3 Stufen), Springgranate, Bunkerbrecher, Katjuscha-Salve, Napalm (2 Stufen), Streubombe (2 Stufen), V2-Rakete, Lenkflugkörper, Hochenergielaser, Splitterhagel (2 Stufen), Rundumschlag, Luftschlag, Zar-Bombe, Erdwall, Räumladung, Wühlmaus (3 Stufen)
- Ausrüstung: Feldreparatur, Reaktiv-/Verbund-/Keramikpanzerung, Abfangdrohne, Gefechtsautomatik, Fallschirm (schaltbar), Treibstoff
- Schadensmodell: Volltreffer zerstört, sonst linearer Abfall bis zum Rand des Feuerballs; Panzerung = größte Treibladung, unter 20 zerstört; Schutzpanzerungen schlucken 90/95/99 % je Treffer
- Geld: 100 Sold je Schadenspunkt, Kopfgeld 10.000–30.000 je KI-Stufe bzw. 40.000 für Menschen, Eigentor −10.000; kein Rundenbonus, keine Zinsen. Startkapital 25.000 / 50.000 / 100.000, jeder Kauf ist ein Stück
- Spielregeln zum Einstellen: Zugfolge (reihum / Salve), Feldgrenze (offen, Prallwand, Umlauf, Beton, Zufall), Wind (Stärke, Wechsel je Zug oder je Runde), Arsenal (Depot mit Sold oder alles an Bord), Flugbahnen zeigen (an/aus), Zeitraffer 1×/2×/4×
- Schauplätze: Steppe, Winter, Wüste, Nachtgefecht, Trümmerstadt, Hochgebirge, Dschungel, Küste
- Gemalte Bilder für Munition, Ausrüstung, Geschosse, Wracks, Panzerungs-Aufsätze und Kommandanten-Porträts (in der Aufstellung antippen zum Wechseln)
- KI in drei Stufen: Rekrut, Veteran, Elite

## Im Browser spielen (Safari)

`Game/index.html` läuft ohne Build direkt im Browser. Zwei Darstellungen, automatisch nach Bildschirmgröße:

- **iPhone** (Querformat): Kamera mit Zoom, Übersichtskarte, kompaktes HUD. Im Hochformat erscheint ein Dreh-Hinweis.
- **iPad**: das gesamte Schlachtfeld liegt fest im Bild (kein Zoom, kein Scrollen), größeres HUD, Truppenleiste mit Panzerung aller Kommandanten, Pfeil-Anzeige für Geschosse oberhalb des Bildrands.

Erzwingen lässt sich die Variante mit `#ipad` bzw. `#iphone` am Ende der Adresse.

## Gelände

Der Generator (`genTerrain` in `Game/js/game.js`) arbeitet mit Mittelpunktverschiebung und einem zufälligen Landschaftstyp
(Gebirge, Hügel, Tafelberge, Schlucht, Zentralgipfel, Hang) und erzeugt Höhenunterschiede über fast die gesamte Bildhöhe.
