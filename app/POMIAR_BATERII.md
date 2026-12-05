# Pomiar baterii w trybie demo (W-46.3, iteracja DEMO-R ⚑)

Kryterium „Związek z tematyką” wymienia oszczędzanie energii. Slajd potrzebuje **zmierzonej** liczby (% baterii na godzinę), nie wymyślonej. Kodu nie ma: mierzy zespół przy każdej próbie demo i przy teście radia ([TEST_RADIA.md](TEST_RADIA.md)).

## Jak mierzyć

1. Przed próbą: telefon **odłączony od ładowarki** (także od kabla USB do `adb`; log czytaj po próbie albo przez `adb tcpip`).
2. Zapisz godzinę startu i % baterii (pasek stanu albo `adb shell dumpsys battery | findstr level`).
3. Tryb demo jak na scenie: ISKRA na ekranie, `keepAwake` (ekran nie gaśnie), Nearby stale ogłasza i szuka, tryb samolotowy + Bluetooth i Wi-Fi. Jasność ekranu zapisz (najlepiej stała, np. 50%).
4. Próba trwa **co najmniej 30 min** (krótsza daje zbyt zgrubny wynik przy 1% rozdzielczości wskaźnika).
5. Po próbie: godzina końca i % baterii. Wynik: `(start − koniec) / czas_w_godzinach`.
6. Osobno zmierz **tło porównawcze**: ten sam telefon, ta sama jasność, ekran włączony, ISKRA zamknięta (bez Nearby). Różnica to koszt radia.

## Arkusz

| Data | Telefon | Tryb | Jasność | Połączeń w próbie | Start (godz., %) | Koniec (godz., %) | Czas (h) | % / h | Kto | Uwagi |
|---|---|---|---|---|---|---|---|---|---|---|
| | S24 | demo (ISKRA + Nearby + keepAwake) | | | | | | | | |
| | S24 | tło (ekran, bez ISKRY) | | | | | | | | |
| | A3 | demo (ISKRA + Nearby + keepAwake) | | | | | | | | |
| | A3 | tło (ekran, bez ISKRY) | | | | | | | | |

## Na slajd

- „ISKRA w trybie demo (stałe ogłaszanie i szukanie, ekran włączony): **S24 __ %/h, A3 __ %/h**; sam ekran: __ %/h.”
- Obok projekt trybów pracy z [PROTOKOL_MESH.md](../docs/PROTOKOL_MESH.md), pkt 5 (czuwanie / aktywny przy zgaszonym ekranie, MVP), krótkie sesje (`Wire` ≤ 220 B, wymiana tylko brakujących id) i ciemny interfejs na AMOLED.
- Limit dla czuwania (W-46.2) zostaje „do ustalenia” po spike'u S-3; ten pomiar go nie zastępuje.
