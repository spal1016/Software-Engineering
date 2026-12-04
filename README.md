# Software-Engineering – SWE-Labor „Retro Revival“ (WS 2026/27)

Wir setzen das Kartenspiel **Bettler** als vernetztes Mehrspielerspiel um: mehrere Spieler an getrennten Rechnern im LAN, rundenbasiert, mit verdeckten Handkarten.

Diese README erklärt, **wie das Repo aufgebaut ist** und **wie wir mit Git arbeiten**. Bitte einmal komplett lesen, bevor du deinen ersten Commit machst.

---

## Inhalt

1. [Aufbau des Repos](#1-aufbau-des-repos)
2. [Die wichtigsten Regeln](#2-die-wichtigsten-regeln)
3. [Branches](#3-branches)
4. [Der Arbeitsablauf Schritt für Schritt](#4-der-arbeitsablauf-schritt-für-schritt)
5. [Commit-Nachrichten](#5-commit-nachrichten)
6. [Pull Requests und Reviews](#6-pull-requests-und-reviews)
7. [Merge-Konflikte lösen](#7-merge-konflikte-lösen)
8. [Wenn etwas schiefgeht](#8-wenn-etwas-schiefgeht)
9. [Spickzettel](#9-spickzettel)

---

## 1. Aufbau des Repos

Das Repo besteht aus drei Teilen. Jedes Team arbeitet in seinem eigenen Ordner.

```
Software-Engineering/
├── frontend/      # Benutzeroberfläche: Lobby, Spieltisch, Anzeige der Karten
├── backend/       # Spiellogik und Regeln, Spielzustand, Server (Spring Boot)
├── netzwerk/      # Kommunikation zwischen Clients und Server (z. B. WebSocket), Nachrichtenformate
├── .gitignore
└── README.md
```

| Ordner | Zuständig | Inhalt |
| --- | --- | --- |
| `frontend/` | Frontend-Team | Alles, was der Spieler sieht und bedient |
| `backend/` | Backend-Team | Regeln, Spielablauf, Validierung der Züge, Spielzustand |
| `netzwerk/` | Netzwerk-Team | Verbindung, Nachrichten zwischen Client und Server, Verbindungsabbrüche |

Die leeren `.gitkeep`-Dateien sorgen nur dafür, dass Git die Ordner schon anzeigt, solange sie noch leer sind. Sie können gelöscht werden, sobald echter Code im Ordner liegt.

**Wichtig:**

- Arbeite nur in **deinem** Ordner. Wenn du etwas in einem anderen Ordner ändern musst, sprich das vorher mit dem zuständigen Team ab.
- Änderungen an der **Schnittstelle** zwischen den Teilen (z. B. Nachrichtenformate, API-Endpunkte) betreffen immer mehrere Teams. Solche Änderungen werden vorher im Freitags-Meeting oder im Discord abgestimmt.

---

## 2. Die wichtigsten Regeln

> **Kurzfassung:** Nie direkt auf `main` arbeiten. Jede Änderung kommt über einen eigenen Branch und einen Pull Request nach `main`.

1. **`main` ist heilig.** Auf `main` liegt nur fertiger, funktionierender Code. Niemand pusht direkt auf `main`.
2. **Jede Aufgabe bekommt einen eigenen Branch.** Ein Branch = ein Thema.
3. **Alles kommt per Pull Request nach `main`**, und mindestens eine andere Person schaut ihn sich vorher an.
4. **Vor dem Arbeiten immer zuerst `main` aktualisieren** (`git pull`).
5. **Lieber kleine Commits und kleine Pull Requests** als eine riesige Änderung am Ende der Woche.
6. **Nur Code nach `main`, der läuft:** Er baut ohne Fehler, und die Tests sind grün.
7. **Keine Passwörter, Schlüssel oder privaten Daten** ins Repo committen.
8. **Keine generierten Dateien committen** (z. B. `target/`, `build/`, `node_modules/`, IDE-Ordner wie `.idea/`). Dafür gibt es die `.gitignore`.

---

## 3. Branches

### Übersicht

```
main ───●───────────●───────────●──────────▶   (nur fertiger Code)
         \         /             \
          ●───●───●  backend/kartentausch
                                  \
                                   ●───●  frontend/lobby-ansicht
```

| Branch | Wofür | Wer darf darauf pushen? |
| --- | --- | --- |
| `main` | Fertiger, lauffähiger Stand | Niemand direkt, nur per Pull Request |
| `frontend/<thema>` | Arbeit des Frontend-Teams | Jeder, der an dem Thema arbeitet |
| `backend/<thema>` | Arbeit des Backend-Teams | Jeder, der an dem Thema arbeitet |
| `netzwerk/<thema>` | Arbeit des Netzwerk-Teams | Jeder, der an dem Thema arbeitet |
| `fix/<thema>` | Fehlerbehebung | Jeder |
| `docs/<thema>` | Nur Dokumentation | Jeder |

### Branch-Namen

Schema: **`<bereich>/<kurze-beschreibung>`**, klein geschrieben, Wörter mit Bindestrich, keine Umlaute und keine Leerzeichen.

Gute Beispiele:

- `backend/kartentausch`
- `backend/zug-validierung`
- `frontend/lobby-ansicht`
- `netzwerk/websocket-verbindung`
- `fix/joker-wird-falsch-gewertet`
- `docs/spielregeln`

Schlechte Beispiele:

- `test`, `alex-branch`, `neu2` (sagt nicht, worum es geht)
- `Backend/Kartentausch Logik` (Großbuchstaben und Leerzeichen)

Jeder darf so viele Branches anlegen, wie er braucht. Branches, die nach `main` gemergt wurden, werden danach gelöscht.

---

## 4. Der Arbeitsablauf Schritt für Schritt

### Einmalig: Repo klonen

```bash
git clone https://github.com/spal1016/Software-Engineering.git
cd Software-Engineering
```

Einmalig Name und E-Mail einrichten, falls noch nicht geschehen:

```bash
git config --global user.name "Vorname Nachname"
git config --global user.email "deine@mail.de"
```

### Bei jeder neuen Aufgabe

**1. `main` aktualisieren**

```bash
git switch main
git pull
```

**2. Neuen Branch anlegen**

```bash
git switch -c backend/kartentausch
```

**3. Arbeiten und regelmäßig committen**

```bash
git status                  # was hat sich geändert?
git add backend/            # Änderungen vormerken (oder gezielt einzelne Dateien)
git commit -m "backend: Kartentausch zwischen König und Bettler ergänzt"
```

Tipp: Lieber öfter kleine Commits machen als einen großen am Ende.

**4. Branch hochladen**

Beim ersten Mal:

```bash
git push -u origin backend/kartentausch
```

Danach reicht:

```bash
git push
```

**5. Branch aktuell halten**

Wenn auf `main` inzwischen Neues dazugekommen ist, holst du es in deinen Branch:

```bash
git switch main
git pull
git switch backend/kartentausch
git merge main
```

Gibt es dabei Konflikte, siehe [Abschnitt 7](#7-merge-konflikte-lösen).

**6. Pull Request erstellen**

Wenn deine Aufgabe fertig ist: auf [GitHub](https://github.com/spal1016/Software-Engineering/pulls) einen **Pull Request** von deinem Branch nach `main` öffnen. Details siehe [Abschnitt 6](#6-pull-requests-und-reviews).

**7. Nach dem Merge aufräumen**

```bash
git switch main
git pull
git branch -d backend/kartentausch
```

Den Branch auf GitHub löschen (Button „Delete branch“ im Pull Request).

---

## 5. Commit-Nachrichten

Schema: **`<bereich>: <was wurde gemacht>`**

- Bereich: `frontend`, `backend`, `netzwerk`, `docs`, `fix` oder `build`
- Kurz und verständlich, auf Deutsch, höchstens etwa 70 Zeichen
- Beschreibt, **was** geändert wurde, nicht nur „Änderungen“

Gute Beispiele:

```
backend: Prüfung ergänzt, ob gelegte Karten höher sind
frontend: Handkarten werden nach Wert sortiert angezeigt
netzwerk: Reconnect nach Verbindungsabbruch eingebaut
docs: Regelvariante für den Kartentausch beschrieben
fix: Spieler konnte nach dem Passen erneut legen
```

Schlechte Beispiele:

```
update
fix
asdf
Änderungen von heute
```

---

## 6. Pull Requests und Reviews

### Pull Request erstellen

- **Titel:** wie eine Commit-Nachricht, z. B. `backend: Kartentausch zwischen König und Bettler`
- **Beschreibung:**
  - Was wurde gemacht?
  - Warum?
  - Wie kann man es testen?
  - Betrifft es andere Teams (z. B. eine geänderte Schnittstelle)?
- **Reviewer:** mindestens eine Person eintragen, bei Schnittstellen-Änderungen jemanden aus dem anderen Team.

### Checkliste vor dem Pull Request

- [ ] Der Code baut ohne Fehler.
- [ ] Die Tests laufen durch, und für neue Logik gibt es Tests.
- [ ] Der Branch ist auf dem aktuellen Stand von `main`.
- [ ] Es sind keine Debug-Ausgaben, auskommentierten Codeblöcke oder generierten Dateien dabei.
- [ ] Es sind nur Dateien geändert, die zum Thema gehören.

### Review

- Der Reviewer prüft, ob der Code verständlich ist, zu unseren Festlegungen (Regeln, Schnittstelle) passt und funktioniert.
- Kommentare sachlich und konkret formulieren.
- Erst wenn der Reviewer zustimmt („Approve“), wird gemergt.
- **Gemergt wird mit „Squash and merge“**, damit `main` übersichtlich bleibt (ein Commit pro Pull Request).

### Empfohlene Einstellung auf GitHub

Unter *Settings → Branches → Branch protection rules* für `main`:

- „Require a pull request before merging“ aktivieren
- „Require approvals“ auf **1** setzen
- „Do not allow bypassing the above settings“ aktivieren

So kann niemand mehr aus Versehen direkt auf `main` pushen.

---

## 7. Merge-Konflikte lösen

Ein Konflikt entsteht, wenn zwei Personen dieselbe Stelle in einer Datei geändert haben. Git markiert die Stelle so:

```
<<<<<<< HEAD
dein Stand
=======
Stand von main
>>>>>>> main
```

So löst du ihn:

1. Die betroffenen Dateien öffnen (`git status` zeigt sie an).
2. Entscheiden, welcher Stand richtig ist, oder beide sinnvoll zusammenführen.
3. Die Markierungen `<<<<<<<`, `=======` und `>>>>>>>` entfernen.
4. Abschließen:

```bash
git add <datei>
git commit
```

Im Zweifel die Person fragen, die die andere Änderung gemacht hat. IntelliJ und VS Code haben eingebaute Werkzeuge, mit denen sich Konflikte bequem lösen lassen.

---

## 8. Wenn etwas schiefgeht

| Problem | Lösung |
| --- | --- |
| Ich habe aus Versehen auf `main` gearbeitet (noch nicht committet) | `git switch -c <bereich>/<thema>`: die Änderungen wandern in den neuen Branch mit |
| Ich will meine Änderungen kurz beiseitelegen | `git stash`, später `git stash pop` |
| Letzten Commit rückgängig machen (noch nicht gepusht), Änderungen behalten | `git reset --soft HEAD~1` |
| Änderungen an einer Datei verwerfen | `git restore <datei>` (Achtung: die Änderungen sind dann weg) |
| Push wird abgelehnt | Erst `git pull`, Konflikte lösen, dann erneut `git push` |
| Ich weiß nicht weiter | Nichts mit `--force` probieren! Im Discord fragen. |

**Niemals `git push --force` auf `main` oder auf einen Branch, an dem andere mitarbeiten.**

---

## 9. Spickzettel

| Befehl | Was er macht |
| --- | --- |
| `git status` | Zeigt geänderte Dateien und den aktuellen Branch |
| `git switch main` | Zu `main` wechseln |
| `git pull` | Neuesten Stand vom Server holen |
| `git switch -c <name>` | Neuen Branch anlegen und dorthin wechseln |
| `git add <datei/ordner>` | Änderungen für den Commit vormerken |
| `git commit -m "..."` | Commit erstellen |
| `git push -u origin <name>` | Neuen Branch das erste Mal hochladen |
| `git push` | Weitere Commits hochladen |
| `git merge main` | Neuesten Stand von `main` in den eigenen Branch holen |
| `git branch` | Lokale Branches anzeigen |
| `git branch -d <name>` | Gemergten Branch lokal löschen |
| `git log --oneline --graph` | Verlauf übersichtlich anzeigen |

---

Fragen zum Workflow? Im Discord melden oder im Freitags-Meeting ansprechen.
