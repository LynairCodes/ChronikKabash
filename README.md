# Chroniken von Kabash – Aufbauspiel-Verwaltung (DSA)

Eine Website zur Verwaltung meines Lehens als rundenbasiertes Aufbauspiel. Eine Runde ist ein Quartal, das Spiel beginnt in **Q1 1020 BF**.

- **Ressourcen**: Dukaten, Holzstämme, Balken, Bretter, Bruchstein, Ziegelsteine, Nahrung. Weitere lassen sich anlegen.
  Der Holzfäller erntet Holzstämme; im Handel macht das Sägewerk daraus Bretter und die Zimmerei Balken. Gebäudekosten „H“ sind Balken.
- **Einwohner** in sieben Bereichen, ebenfalls erweiterbar. Du ordnest sie gezielt einzelnen Gebäuden zu (Reiter Einwohner). Ein teilweise besetzter Betrieb produziert anteilig, also 8 von 10 Leuten ergeben 80 %. Ereignisse können Einwohner bringen oder kosten. Umschulen ist auch möglich.
- **Gebäude** legst du direkt an: Name, Kategorie (Lager, Produktion, Prestige …) und Zustand (intakt, Ruine oder noch nicht gebaut). Für den intakten Zustand gibst du Arbeiter, Verbrauch und Ertrag an, für Ruinen und neue Gebäude außerdem Kosten und benötigte Arbeiter für Reparatur bzw. Bau. Eine Ruine kann schon nutzbar sein, z. B. als Lager, und auf Wunsch auch etwas liefern. Sie bleibt auch während der Reparatur in Gebrauch.
- **Erträge pro Quartal anpassen**: Jedes Gebäude hat einen Standardertrag. Im Reiter Gebäude stehen alle Erträge des laufenden Quartals in einer Tabelle und lassen sich vor dem Quartalswechsel anpassen, etwa bei guter oder schlechter Ernte. Nach dem Abschluss gilt wieder der Standard.
- **Bauen und Reparieren über mehrere Quartale**: Braucht eine Reparatur 10 Handwerker und du teilst nur 8 ein, bleiben nach dem Quartal 2 offen. Der Bautrupp bleibt eingeteilt und lässt sich jederzeit ändern.
- **Markt**: Je Gut eine Zeile, links die Händler zum Einkaufen, rechts die Abnehmer zum Verkaufen, jeweils mit Preis je Stück. Du trägst die Mengen ein und siehst sofort Ausgaben, Einnahmen und den Stand der Schatzkammer danach. Mit „Übernehmen“ wird alles für das Quartal eingeplant. Dienstleistungen wie das Sägewerk stehen in einem aufklappbaren Bereich darunter. Händler, Abnehmer und Preise sind frei einstellbar.
- **Quartalsabschluss** mit Bericht: was gebaut, produziert, verkauft und verbucht wurde, und wie sich die Bestände verändert haben. Der letzte Abschluss lässt sich rückgängig machen.

- **Finanzen**: Hier stehen laufende Einnahmen und Ausgaben wie Abgaben, Pacht oder Sold, je Quartal oder je Monat. Sie werden bei jedem Quartalsabschluss automatisch verbucht. Dazu kommt eine Quartalsbilanz als Vorschau im Kassenbuch-Stil: laufende Posten, Betriebe, geplanter Handel, Löhne und bereits Verbuchtes. Der Quartalsbericht enthält am Ende die tatsächliche Bilanz.
- **Helden & NPCs**: Kacheln mit Bild, Rolle und Notizen. Helden haben große Porträts, NPCs sind nach Gruppen sortiert, z. B. Verwaltung oder Eisenbund.
- **Gebäudebilder und Texte**: Jedes Gebäude kann ein Bild sowie Beschreibung, Voraussetzungen und Nutzen haben. Die Kosten stehen kurz in Kürzeln, z. B. „75 D · 4 H · 40 t S₁ · 8 AK“. Die Kürzel legst du je Ressource in der Verwaltung fest. Bilder liegen im Ordner `img/` oder werden beim Hochladen verkleinert mitgespeichert.
- **Einwohner**: Unter jedem Bereich steht, wo die Leute eingesetzt sind, z. B. „25 Winterweizen“.
- **Bedienung**: Die Seite folgt automatisch dem hellen oder dunklen Modus von Windows bzw. dem Browser. Mit dem runden Knopf oben rechts lässt sie sich auch fest auf Hell oder Dunkel stellen. Oben rechts steht immer der Stand der Schatzkammer. Der aktuelle Reiter steht in der Adresszeile (z. B. `#handel`), sodass Neuladen, Lesezeichen und der Zurück-Knopf funktionieren. In den Tabellen für Handel, Erträge und Einwohner speichert die Eingabetaste. Vor dem Quartalsabschluss zeigt die Übersicht eine kurze Checkliste.

## Aufbau der Seite

| Bereich | Wofür |
|---|---|
| **Übersicht** | Lagebild: Schatzkammer, Quartalsergebnis, Einwohner, Gebäude, Lager und was noch ansteht |
| **Quartal** | Der geführte Ablauf in fünf Schritten (siehe unten) |
| **Gebäude** | Katalog mit Bildern und Texten, filterbar nach In Betrieb, Ruinen, Baupläne, Im Bau |
| **Charaktere** | Helden mit Heldenblatt, NPCs nach Gruppen |
| **Chronik** | Journal des laufenden Quartals und alle Quartalsberichte |
| ⚙ **Verwaltung** | Güter, Bereiche der Einwohner, Spielstand, Sicherung |

Ohne Supabase läuft die Seite im **Demo-Modus**. Dann liegen die Daten nur im eigenen Browser. Zum Ausprobieren reicht es, `index.html` zu öffnen.

---

## 1. Supabase-Projekt anlegen

1. Auf <https://supabase.com/dashboard> auf **New project** klicken. Name z. B. `kabash`, Passwort und Region (z. B. Frankfurt) wählen.
2. Im neuen Projekt **SQL Editor → New query** öffnen, den Inhalt von `schema.sql` einfügen und **Run** klicken.
3. **Authentication → Users → Add user → Create new user**: eigene E-Mail und ein Passwort eintragen und „Auto Confirm User“ anhaken.
4. **Authentication → Sign In / Providers**: „Allow new users to sign up“ **ausschalten**. Dann kann sich niemand sonst ein Konto anlegen.
5. **Project Settings → API** (bzw. „API Keys“): die **Project URL** und den **anon / publishable** Key kopieren.

## 2. `config.js` ausfüllen

```js
window.KABASH_CONFIG = {
  supabaseUrl: "https://xxxx.supabase.co",
  supabaseAnonKey: "eyJ… oder sb_publishable_…"
};
```

Der anon/publishable Key darf öffentlich sein. Die Zugriffsrechte in `schema.sql` sorgen dafür, dass ohne Anmeldung nur gelesen werden kann. Den **service_role / secret** Key **niemals** hier eintragen.

## 3. Auf GitHub Pages veröffentlichen

1. Auf GitHub ein neues **öffentliches** Repository anlegen, z. B. `kabash`.
2. Alle Dateien dieses Ordners hochladen, auch den Ordner `img/` mit den Gebäudebildern („Add file → Upload files“).
3. **Settings → Pages**: Bei „Source“ *Deploy from a branch* wählen, Branch `main`, Ordner `/ (root)`, dann **Save**.
4. Nach etwa einer Minute ist die Seite unter `https://<dein-name>.github.io/kabash/` erreichbar.

Beim ersten Anmelden auf der Seite werden die Startdaten automatisch in die Datenbank geschrieben.

**Spielerinnen und Spieler** können die Seite ohne Anmeldung ansehen, also auch Berichte und Gebäude. Ändern kannst nur du. Soll niemand ohne Login lesen dürfen, steht die nötige Änderung als Kommentar in `schema.sql`.

## 4. Supabase automatisch wach halten

Kostenlose Supabase-Projekte werden nach etwa einer Woche ohne Aktivität pausiert. Dagegen hilft der Workflow `.github/workflows/keepalive.yml`. Er fragt spätestens alle 5 Tage einmal die Datenbank ab. Die Zugangsdaten liest er selbst aus `config.js`, du musst also nichts zusätzlich einrichten.

1. **Datei ins Repository bringen.** Ordner, deren Name mit einem Punkt beginnt, sind auf dem Mac und unter Windows oft unsichtbar und werden beim Hochladen leicht vergessen. Am sichersten geht es so: Im Repository auf **Add file → Create new file** klicken und als Dateinamen genau `.github/workflows/keepalive.yml` eintippen. Die Schrägstriche legen die Ordner automatisch an. Dann den Inhalt der Datei hineinkopieren und auf **Commit changes** klicken.
2. **Testlauf.** Den Reiter **Actions** öffnen und links **Supabase wach halten** wählen. Dann auf **Run workflow** klicken. Nach etwa einer halben Minute sollte ein grüner Haken erscheinen.
3. Fertig. Ab jetzt läuft der Workflow von selbst am 1., 6., 11., 16., 21., 26. und 31. jedes Monats.

**Falls etwas schiefgeht:** Schlägt ein Lauf fehl (rotes X), schickt GitHub dir eine E-Mail. Meist ist dann das Projekt doch pausiert. In dem Fall im Supabase-Dashboard auf **Restore** klicken.

GitHub schaltet zeitgesteuerte Workflows in öffentlichen Repositories normalerweise nach 60 Tagen ohne Commits ab. Der Workflow aktiviert sich deshalb bei jedem Lauf selbst neu. Sollte er trotzdem einmal stehen bleiben, steht unter **Actions** ein Hinweis mit dem Knopf **Enable workflow**.

## Hinweise

- Ein pausiertes Projekt lässt sich im Supabase-Dashboard mit einem Klick wieder starten. Die Daten bleiben dabei erhalten.
- Unter **Verwaltung → Sicherung** kannst du alle Daten als Datei exportieren und wieder importieren. So kommt auch ein Demo-Spielstand in die Datenbank.

## Ablauf eines Quartals

Unter **Quartal** gehst du fünf Schritte durch. Oben steht bei jedem Schritt, wie es gerade aussieht, und unten geht es mit „Weiter“ zum nächsten.

1. **Bauen**: Reparaturen und Neubauten beginnen, Bautrupps einteilen.
2. **Einwohner**: Leute den Gebäuden zuordnen, Zuzug oder Verluste verbuchen.
3. **Erträge**: Standarderträge prüfen und bei guter oder schlechter Ernte anpassen.
4. **Handel**: Ein- und Verkäufe sowie Dienstleistungen einplanen.
5. **Abschluss**: Checkliste und Kassenbuch prüfen, dann abschließen. Danach wird gehandelt, produziert, verkauft, verbucht und gebaut, und der Bericht erscheint in der **Chronik**.

Ereignisse vom Spieltisch (Steuern, Geschenke, Unglücke, Zuzug) verbuchst du jederzeit mit **„+ Ereignis“**.

Die Quartale folgen dem aventurischen Kalender: Q1 = Praios, Rondra, Efferd · Q2 = Travia, Boron, Hesinde · Q3 = Firun, Tsa, Phex · Q4 = Peraine, Ingerimm, Rahja.

## Update von einer älteren Version

1. Alle Dateien im Repository durch die neuen ersetzen.
2. `schema.sql` im Supabase SQL-Editor erneut ausführen. Das ist gefahrlos, es werden nur fehlende Spalten ergänzt. **Wichtig:** Ohne diesen Schritt schlägt das Speichern von Gebäuden fehl.
   `config.js` dabei nicht überschreiben, wenn dort schon deine Zugangsdaten stehen.
   Gebäude aus älteren Spielständen werden beim ersten Laden automatisch mit freien Einwohnern besetzt.
   Fehlende Grundgüter werden in einem bestehenden Spielstand automatisch mit Bestand 0 ergänzt. Die Holz-Umstellung
   (Holzfäller → Holzstämme, neue Gebäudekarten) läuft beim ersten Login einmalig und wird in `private_settings` vermerkt.
3. Gebäude mit mehreren Ausbaustufen aus älteren Versionen werden automatisch auf „Ruine / intakt“ umgestellt. Für die aktuellen Startwerte (400 D, 20 Baumstämme, 60 Bruchstein, 61 Einwohner) unter **Verwaltung → Auf Startdaten zurücksetzen** neu beginnen. Im Demo-Modus passiert das von selbst.
