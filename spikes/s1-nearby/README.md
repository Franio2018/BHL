# Spike S-1: Nearby Connections między dwoma telefonami

Wyrzucalna próba S-1 do bramki go / no-go ([docs/PLAN.md](../../docs/PLAN.md), pkt 0.1). Sprawdza jedno: **czy dwa nasze telefony same się znajdują, łączą bez kliknięcia i wymieniają 1 KB w obie strony, bez internetu.** Kod nie jest częścią ISKRY i nie trafia do `app/`.

Telefony: Galaxy S24 + Samsung Galaxy A3 (2016, Android 7.0; aplikacja działa od Androida 6.0, `minSdk 23`).

## 0. Test w 10 minut bez kodu
Na obu telefonach: tryb samolotowy, potem ręcznie włącz **Bluetooth, Wi-Fi i lokalizację**. Wyślij zdjęcie z S24 na A3 przez **Quick Share / Udostępnianie w pobliżu**.
- Przeszło → duża szansa, że S-1 też przejdzie. Idź dalej.
- Nie przeszło → sprawdź, czy na A3 są zaktualizowane Usługi Google Play (Sklep Play → „Usługi Google Play” → Aktualizuj). Dalej nie działa → zapisz w tabeli, to mocny argument za planem awaryjnym (docs/PLAN.md, pkt 0.5).

## 1. Przygotowanie (raz, z internetem)
1. Zainstaluj **Android Studio** (https://developer.android.com/studio). Instalator pobiera SDK, ~3–5 GB.
2. Android Studio → *Open* → wskaż katalog `spikes/s1-nearby`. Pierwsza synchronizacja Gradle pobiera zależności (kilka–kilkanaście minut). Jeśli Studio zaproponuje aktualizację Android Gradle Plugin, możesz się zgodzić.
   - W repo nie ma `gradlew` ani `gradle-wrapper.jar`: Studio korzysta z `gradle/wrapper/gradle-wrapper.properties` i samo pobiera Gradle. Do budowania z wiersza poleceń: *Terminal* w Studio → `gradle wrapper` albo po prostu przycisk ▶.
3. Na obu telefonach włącz **opcje programisty**: Ustawienia → Informacje o telefonie → Informacje o oprogramowaniu → 7× „Numer wersji”. Potem Opcje programisty → **Debugowanie USB**.
4. Podłącz telefon kablem, zaakceptuj na telefonie odcisk klucza komputera, wybierz telefon na liście urządzeń w Studio i kliknij ▶ (*Run 'app'*). Powtórz dla drugiego telefonu.

## 2. Przebieg testu
1. Na obu telefonach: **tryb samolotowy**, potem ręcznie **Bluetooth i Wi-Fi** (bez sieci Wi-Fi). Lokalizacja włączona.
   - Uwaga (CLAUDE.md, „Środowisko demo”): jeśli S24 jest akurat hotspotem demo, tryb samolotowy go wyłączy i Android może zmienić pulę adresów. Na czas testu wyłącz hotspot świadomie albo zrób test, gdy hotspot nie jest potrzebny.
2. Uruchom „ISKRA S-1” na obu telefonach i daj zgody. Nic więcej nie klikaj.
3. Czekaj na `POŁĄCZONO … ms od znalezienia` i kolejne linie `PONG … w obie strony N ms` (co 5 s).
4. **Wariant z wyłączoną lokalizacją:** zatrzymaj (Stop), wyłącz lokalizację, Start. Zapisz, czy łączy.
5. **Wariant ze zgaszonym ekranem:** przycisk „Ekran: może zgasnąć”, zablokuj oba telefony na 1 min, odblokuj i zobacz w logu, czy PING/PONG szły dalej.
6. **Rozłączenie:** odnieś jeden telefon daleko (inne piętro) i wróć. Zapisz czas ponownego połączenia.
7. „Udostępnij log” → wyślij sobie log z obu telefonów (np. mailem, jeśli wróci internet) i wklej najważniejsze liczby poniżej.

## 3. Jak czytać log
| Linia | Znaczenie |
|---|---|
| `Usługi Google Play: OK` | warunek konieczny; bez tego Nearby nie działa |
| `Ogłaszanie: OK`, `Szukanie: OK` | telefon nadaje i szuka. `BŁĄD …` → zwykle brak zgody albo wyłączony Bluetooth/Wi-Fi/lokalizacja |
| `ZNALEZIONO …` | telefony się widzą |
| `INICJACJA …, akceptuję bez kliknięcia` | połączenie bez udziału człowieka, czyli dokładnie to, o co chodzi |
| `POŁĄCZONO … ms od znalezienia` | **czas połączenia, główna liczba S-1** |
| `PONG … w obie strony N ms` | 1 KB przeszedł tam i z powrotem |

Inicjuje telefon o „mniejszej” nazwie; drugi dołącza po 8 s, gdyby pierwszy go nie widział. Błąd „już połączono” jest normalny.

## 4. Wynik (do uzupełnienia)
| Wariant | S24 → A3 | Czas znalezienia | Czas połączenia | RTT 1 KB | Uwagi |
|---|---|---|---|---|---|
| Quick Share (pkt 0) | | | – | – | |
| Samolot + BT + Wi-Fi, lokalizacja wł. | | | | | |
| Lokalizacja wył. | | | | | |
| Ekran zgaszony 1 min | | | | | |
| Ponowne połączenie po oddaleniu | | | | | |

A3: model `SM-A310_`, Android 7.0, Usługi Google Play ___.

**Wniosek dla bramki go / no-go (PLAN.md, pkt 0.1):** ✅ S-1 przeszło (5.12) → budujemy radio (Nearby), zakres w [docs/PRZYPADKI_UZYCIA.md](../../docs/PRZYPADKI_UZYCIA.md). Lekcja: po rozłączeniu z telefonem, który zniknął z wyszukiwania, trzeba uruchomić szukanie od nowa (#28).
