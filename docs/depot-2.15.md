# Depotpreise in BrawlTank 2.15

1.000 vollständige Partien mit 5.000 Runden, vier KI-Spielern und 169.873 Munitionseinsätzen. Jede Partie hatte eine feste KI-Stärke für alle vier Spieler. 334 Partien liefen auf Stufe 1, je 333 auf Stufe 2 und 3. Gespielt wurde mit je 100.000 Sold, regulärem KI-Einkauf vor jeder Runde, wechselnden Karten, offenen Rändern und reihum. Wind, Wetter und Ereignisse waren aus. Die Messung basiert auf den Preisen von Version 2.14.

## Ergebnisse

| Bonusartikel | Einsätze | Erfolge | Erfolgsquote¹ | Ø Schaden pro Einsatz¹ | Alter Preis | Neuer Preis |
|---|---:|---:|---:|---:|---:|---:|
| Bunkerbrecher | 3.140 | 670 | 24,9 % | 8,46 | 2.500 | 700 |
| Katjuscha-Salve | 2.546 | 1.114 | 45,9 % | 21,09 | 4.500 | 4.500 |
| Schwerer Splitterhagel | 2.057 | 1.073 | 53,3 % | 21,10 | 10.500 | 4.500 |
| Luftschlag | 2.223 | 1.009 | 47,1 % | 26,10 | 7.500 | 6.900 |
| Abfangdrohne | 3.277 | 3.039 | 92,7 % | – | 6.000 | 5.400 |

¹ Quoten und Schaden sind die Mittelwerte der drei KI-Stufen mit je einem Drittel Gewicht. Die absoluten Zahlen summieren alle Einsätze. Schwächere KI spielt oft längere Runden, deshalb unterscheiden sich die gewichteten Quoten von der einfachen Division der Gesamtzahlen.

Ein Treffer ist mindestens ein Punkt gegnerischer Lebensverlust nach Schutzabzügen im selben Zug, den das Spiel dem aktiven Spieler zurechnet. Alle Teiltreffer einer Salve zählen zusammen als ein Erfolg. Zugeordnete Folgeschäden fließen ein. Eigen- und reiner Schildschaden sowie Verschleiß ohne Verursacher zählen nicht. Bei der Drohne zählt ein erfolgreiches Abfangen pro Aktivierung.

## Herleitung

SCORCH.DOC nennt auf S. 23 Paketpreise, Stückzahlen und ungefähre Radien. S. 24–32 beschreiben unter anderem Mehrfachtreffer, Gelände, Hitze und Schutz. Eine allgemeine Gleichung für den Lebensverlust ist dort nicht angegeben. Bei normalen BrawlTank-Explosionen nimmt der Schaden mit der Entfernung zur Spielfigur linear ab. Das Datenfeld dmg schaltet diesen Schaden bei solchen Explosionen lediglich ein oder aus. Die Simulation nutzt die tatsächlichen Spielregeln einschließlich Panzerung, Stürzen und Verbrennungen.

Die bisherigen funktionalen Zuordnungen bleiben bestehen, etwa Lenkflugkörper zu Heat Guidance und einfacher Splitterhagel zu Funky Bomb. BONUS markiert die fünf zusätzlichen Varianten. Bei gemischten Karten gilt die Kennzeichnung nur für die gewählte Stufe.

Für jede KI-Stufe ergibt Trefferquote mal mittlerer Schaden pro erfolgreichem Einsatz den Schaden pro Einsatz einschließlich Fehlschüssen. So zählt die Trefferquote genau einmal. Eine lineare Regression auf den Logarithmen von Schaden und Stückpreis für 13 Referenzartikel ergibt näherungsweise 9,155 × Schaden hoch 2,032. Ausgenommen sind die mitgelieferte Standardmunition, Artikel ohne beobachteten Schaden und die Bonusartikel. Für die Drohne wird der Stückpreis des einfachen Magnetschilds mit dem Verhältnis beider Erfolgsquoten multipliziert. Alle Preise werden auf 100 Sold gerundet.

Die Ergebnisse gelten für die beobachtete KI-Auswahl. Menschliche Spielweisen, andere Regeln und veränderte Kaufentscheidungen nach der Anpassung können abweichen. Die Preise sind eine Modellschätzung.

## Wiederholen

Mit Node.js im Projektordner ausführen. Für einen neuen Lauf mit aktuellen Preisen beim ersten Befehl zusätzlich `--current` angeben.

```sh
node tools/simulate_depot.cjs 1000 > results.json
node tools/price_depot.cjs results.json
```

[Messwerte nach KI-Stufe und Referenzartikel](depot-2.15.json)
