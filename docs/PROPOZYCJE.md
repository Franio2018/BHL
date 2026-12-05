# Propozycje i decyzje do omówienia (5.12, ~13:00)

> Uzupełnienie [USE_CASES.md](USE_CASES.md). Cztery punkty: dwa dotyczą UI (jak pokazać jury nasze wyróżniki i jak zbudować przyciski), dwa dotyczą architektury (CRDT bez Automerge i ryzyko z HTTPS na telefonach).
>
> **Stan decyzji** (szczegóły w [DECYZJE.md](DECYZJE.md)): pkt 1: próg ✅ B1, reszta otwarta (B7, B11); pkt 2: ✅ B2 (2 dotknięcia) i ✅ B6 (jeden przycisk „Są ranni” zamiast pytań), kategorie ✅ B3 (6 kafelków z „Wypadkiem” i „Wyciekiem gazu”), rozmiary otwarte (B9); pkt 3: przyjęty jako A1, sync i magazyn zmienione przez ✅ B22; pkt 4: A5 (C2 odrzucone) i ✅ B13 (hotspot z telefonu, nie z laptopa), opcja 4 poprawiona według ✅ C3. Poniżej tekst propozycji z 13:00.

---

## 1. Lista „Hot”: odsiewanie fałszywych alarmów i czas przetrwania widoczne na pierwszy rzut oka

**Problem.** Deduplikacja, wiarygodność (UC‑26, UC‑27) i licznik przetrwania (UC‑33) to nasze główne wyróżniki: jury samo podaje je jako przykłady w kryterium innowacyjności (30%). Jeśli działają tylko „pod spodem”, nikt ich na demo nie zauważy.

**Pomysł.** Rozwijana lista incydentów, posortowana po „gorącości”: wyżej są te, które potwierdza więcej niezależnych urządzeń i których przybywa najszybciej. Każdy wiersz ma ikonkę i krótki tekst, który mówi, *dlaczego* jest tak wysoko.

```
┌────────────────────────────────────────────────┐
│ 🔥 Wypadek samochodowy        ul. Puławska     │
│    ↑ Rośnie: +5 zgłoszeń w 10 min · 7 osób     │
├────────────────────────────────────────────────┤
│ ✅ Zalana ulica               ul. Wołoska      │
│    Potwierdzone przez 4 osoby w pobliżu        │
├────────────────────────────────────────────────┤
│ ❔ Pożar                      ul. Odyńca       │
│    Niepewne: 1 zgłoszenie                      │
├────────────────────────────────────────────────┤
│ ⚠️ Zawalenie (wyszarzone)     ul. Racławicka   │
│    Możliwy fałszywy alarm: 3× „już nieaktualne”│
└────────────────────────────────────────────────┘
```

Rozwinięcie wiersza pokazuje szczegóły: z ilu zgłoszeń powstał incydent (np. „połączono 6 zgłoszeń w 1”), ile było potwierdzeń i zaprzeczeń, oraz najkrótszą odległość zgłaszającego od miejsca.

**Oznaczenia (propozycja):**
| Ikona | Tekst | Warunek |
|---|---|---|
| 🔥 / ↑ | „Rośnie: +N zgłoszeń w 10 min” | co najmniej 3 nowe niezależne urządzenia w ostatnich 10 min |
| ✅ | „Potwierdzone przez N osób” | wynik wiarygodności ≥ 2 (UC‑27) |
| ❔ | „Niepewne” | 0 < wynik < 2 |
| ⚠️ (wyszarzone, na dole) | „Możliwy fałszywy alarm” | wynik ≤ 0 |

Te same znaczki pojawiają się na mapie sztabu (UC‑37) i na mapie mieszkańca, więc deduplikacja i weryfikacja są widoczne wszędzie.

**Tak samo dla czasu przetrwania.** Lista punktów i schronów jest posortowana od najkrótszej prognozy:

```
⏳ Schron SP 12        Woda na 6 h  🔴  ↓ spada szybciej (+50 osób)
⏳ Punkt Ochota        Paliwo na 14 h 🟡
⏳ Szpital polowy      Leki na 3 dni 🟢
```

Dzięki temu decyzja „kogo zaopatrzyć pierwszego” jest od razu na górze listy, a jury widzi, że symulacja coś liczy.

---

## 2. Duże, proste przyciski w stylu nawigacji drogowej (np. Yanosik)

**Zasada.** W panice użytkownik widzi tylko kilka **dużych przycisków głównych**, łatwych do trafienia kciukiem. Szczegóły pojawiają się dopiero *po* pierwszym dotknięciu i są **opcjonalne**. Tak działają aplikacje do zgłaszania zdarzeń na drodze: najpierw jedno duże „wypadek”, a dopiero potem np. marka auta.

**Poziomy:**
1. **Ekran główny: 3 przyciski na cały ekran.** 🆘 POTRZEBUJĘ POMOCY · ⚠️ ZGŁASZAM ZAGROŻENIE · 🗺️ WODA / PRĄD / SCHRONIENIE.
2. **Kategoria: kafelki 2×3 z dużą ikoną.** Np. dla „Zgłaszam”: 🔥 Pożar · 🌊 Zalanie · 🚗 Wypadek · 🏚️ Zawalenie · ☣️ Gaz · 🚧 Blokada drogi. **Dotknięcie kafelka zapisuje zgłoszenie od razu** (lokalizacja i czas dodają się same), więc całość to 2 dotknięcia.
3. **Szczegóły: opcjonalne i do pominięcia.** Duże przyciski z odpowiedziami zamiast pisania (jak ankieta SOS z UC‑49): „Ile osób? 1 / 2–5 / więcej”, „Są ranni? Tak / Nie / Nie wiem”. Każda odpowiedź to osobne małe zdarzenie dopisane do zgłoszenia, więc pominięcie tego kroku niczego nie psuje.

**Wymagania:**
- Przycisk ma co najmniej ~25% wysokości ekranu na poziomie 1 i co najmniej 96 px na poziomie 2.
- Pod każdym przyciskiem jest napis, nie tylko ikona.
- Kolor ma znaczenie stałe: czerwony to SOS, pomarańczowy to zagrożenie, niebieski to zasoby.
- Wysoki kontrast i ciemne tło (bateria OLED).
- Cofnięcie przez 5 s zamiast okienka „czy na pewno?”.

---

## 3. Propozycja: wyrzucamy Automerge i zostajemy przy prostym CRDT (G‑Set podpisanych zdarzeń)

**Dlaczego nie Automerge:**
- To ciężki moduł WASM (rzędu megabajta): wolniejszy start i więcej pamięci na słabym telefonie.
- Automerge synchronizuje *dokument*, a my i tak mamy **podpisane zdarzenia**. Podpisywanie zmian Automerge i ich weryfikacja (UC‑30) to dodatkowa, nietrywialna robota.
- Format zmian Automerge trudno upchnąć w kilku klatkach QR albo w SMS, a my potrzebujemy pełnej kontroli nad rozmiarem pakietu (UC‑21).
- W 24 h to ryzyko bez zysku: wszystko, czego potrzebujemy, da się zrobić w kilkudziesięciu liniach.

**Co zamiast: G‑Set (Grow‑only Set).** Tak, to po prostu **zbiór bez duplikatów, do którego tylko się dodaje**. Nic się z niego nie usuwa ani nie zmienia.
- Każde zdarzenie (SOS, zgłoszenie, potwierdzenie, zmiana zapasu, zamknięcie) jest niezmienne i podpisane.
- **ID zdarzenia = hash jego treści**, więc to samo zdarzenie, które dotarło dwiema drogami (QR i hotspot), ma to samo ID i nie zdubluje się.
- **Scalanie = suma zbiorów.** Kolejność i powtórzenia nie mają znaczenia (operacja przemienna, łączna i idempotentna), więc dwa urządzenia po wymianie zawsze mają ten sam stan. To jest formalnie CRDT, tylko najprostszy możliwy.
- **Sync:** „wyślij mi ID, które masz, ja odeślę te, których ci brakuje”. Przez QR (kanał jednostronny) nadawca po prostu wysyła zdarzenia w kolejności z UC‑21.
- **Kurier (UC‑20) działa sam z siebie.** Każdy telefon trzyma i oddaje cały zbiór, więc niesie też cudze zdarzenia.

**Jak na G‑Secie zrobić rzeczy, które „się zmieniają”:**
| Potrzeba | Rozwiązanie | Nazwa CRDT do slajdu |
|---|---|---|
| Stan zapasów (np. woda −10 l, −5 l) | Zdarzenia „zmiana o ±X”, stan = suma. Dwie równoległe edycje offline nigdy się nie nadpisują (100 − 10 − 5 = 85). | PN‑Counter |
| Status zgłoszenia (przyjęte → w drodze → zamknięte) | Zdarzenie „status = X”, wygrywa najnowsze według (znacznik czasu, ID urządzenia), więc wszyscy wybiorą ten sam. | LWW‑Register |
| Liczba osób w schronie | Jak zapasy: zdarzenia +N / −N | PN‑Counter |
| Zamknięcie lub „jestem bezpieczny” | Zdarzenie zamykające. Nic nie usuwamy, tylko odfiltrowujemy w widoku. | — |
| Limit pamięci (UC‑24) | Później: zamknięte incydenty starsze niż X zastępujemy podsumowaniem (snapshot). | — |

**Implementacja:** IndexedDB (Dexie) z jedną tabelą `events` (klucz = hash), podpisy przez `@noble/ed25519`, a stan liczymy jako widok z listy zdarzeń. Całość to kilkadziesiąt do stu kilkudziesięciu linii, bez nowych ciężkich zależności. W README i RESEARCH zamieniamy „Automerge” na „własny CRDT: G‑Set podpisanych zdarzeń + PN‑Counter + LWW‑Register”. Uzasadnienie z NTNU nadal pasuje, a nawet lepiej, bo to klasyczne struktury z literatury.

> **Aktualizacja (DECYZJE B22 ✅):** rezygnacja z Automerge i G‑Set zostały przyjęte (A1), ale sync, kurier i magazyn wyglądają inaczej niż wyżej. Pełny dziennik jest tylko na węźle (SQLite). Telefon trzyma skrzynkę nadawczą i migawkę stanu, a sync to `push` → `ack` + migawka zamiast wymiany list `id`. Kurier niesie w skrzynce cudze zdarzenia odebrane przez QR, a nie cały zbiór. Szczegóły: [MODEL_DANYCH.md](MODEL_DANYCH.md), pkt 5 i 7.

---

## 4. ❗❗ RYZYKO: telefon na hotspocie laptopa to NIE jest bezpieczny kontekst (secure context) ❗❗

**To może położyć całe demo, więc trzeba to sprawdzić w pierwszych 2–3 godzinach.**

Telefon łączy się z laptopem przez `http://192.168.x.x`. Przeglądarka traktuje taki adres jako **niebezpieczny** (to nie `https` ani `localhost`), więc **blokuje**:
- ❗ **kamerę** (`getUserMedia`), czyli **nie zeskanujemy QR** (UC‑18),
- ❗ **Service Workera**, czyli **aplikacja nie zadziała offline** (UC‑01),
- ❗ **`crypto.subtle`**, czyli **nie ma WebCrypto Ed25519** (UC‑02, UC‑30).

Na laptopie (`localhost`) wszystko działa, więc problem wyjdzie dopiero na prawdziwym telefonie, prawdopodobnie w nocy przy integracji.

**Do zbadania od razu (test, ~30 min):** minimalna strona serwowana z laptopa, otwarta na telefonie przez hotspot, która pokazuje `window.isSecureContext`, włącza kamerę i rejestruje Service Workera. Testujemy na Androidzie (Chrome) i iPhonie (Safari), jeśli go mamy.

**Proponowane rozwiązania (od najprostszego):**
1. **Podpisy bez WebCrypto:** `@noble/ed25519` i `@noble/hashes` działają w każdym kontekście. To rozwiązuje kryptografię niezależnie od reszty.
2. **Na demo (Android):** w Chrome na telefonach demo `chrome://flags` → *Insecure origins treated as secure* → wpisać `http://<IP-laptopa>:<port>`. Wtedy kamera i Service Worker działają po HTTP. Najszybsze, ale tylko dla naszych telefonów.
3. **HTTPS w sieci lokalnej:** certyfikat z `mkcert` dla IP laptopa, a główny certyfikat (CA) mkcert instalujemy na telefonach demo (Android: Ustawienia → Bezpieczeństwo → Zainstaluj certyfikat; iOS: profil + włączenie pełnego zaufania). Serwer laptopa serwuje wtedy `https://` i `wss://`. To bliższe realnemu wdrożeniu.
4. **„Prawdziwe” wdrożenie (do opowiedzenia jury):** ~~aplikacja hostowana na HTTPS (np. GitHub Pages), instalowana na telefonie, **zanim** przyjdzie kryzys. Działa offline z cache, a z węzłem brzegowym łączy się przez `wss://` z jego certyfikatem.~~ Zmienione według C3 ✅: strona z publicznego HTTPS nie dostanie zaufanego certyfikatu dla adresu w sieci lokalnej, a Chrome blokuje żądania ze stron publicznych do sieci prywatnych. Dlatego **węzeł sam serwuje aplikację** (ten sam origin dla strony i `wss://`) i ma domenę z certyfikatem wydanym przed kryzysem, np. `schron12.iskra.pl`, wskazującą w sieci lokalnej na węzeł. W schronie wisi plakat z dwoma kodami QR: „połącz z Wi-Fi” i „otwórz ISKRĘ”, więc węzeł rozdaje aplikację także tym, którzy nie zainstalowali jej przed kryzysem.

**Rekomendacja:** od razu wziąć (1), na demo użyć (2) lub (3), a (4) dać na slajd jako model wdrożenia. Zapas: nagrać wideo działającego QR między telefonami, gdyby na scenie coś nie zadziałało.
