# ISKRA 2.0: ściąga na rozmowę z mentorem

> Drużyna jjBOSS, BHL 2026, kategoria Software. Szczegóły w pozostałych plikach `docs/`.

## Jednym zdaniem
Aplikacja na Androida do zgłaszania zagrożeń i SOS, w której **każdy telefon jest przekaźnikiem**: zgłoszenie samo przechodzi z telefonu na telefon przez radio, bez internetu i bez klikania, aż dotrze do sztabu. Potwierdzenie i „Ekipa w drodze” wracają tą samą drogą.

## Co zmieniliśmy po ostatniej rozmowie
- Wersja 1 (PWA + przekazywanie kodem QR) wymagała, żeby ludzie skanowali sobie QR. **Odrzuciliśmy to.**
- Wersja 2.0: przekaz **automatyczny przez radio**: telefon w kieszeni sam niesie cudze zgłoszenia, bez klikania.

## Z czego korzystamy
| Warstwa | Technologia | Po co |
|---|---|---|
| Telefon ↔ telefon | **Google Nearby Connections** (`P2P_CLUSTER`): wykrywanie przez **BLE**, przesył przez Bluetooth / Wi-Fi Direct / hotspot, wybiera samo | główny kanał, 10–100 m, bez internetu i bez parowania |
| Protokół | **plotka (gossip)**: telefony wymieniają listy krótkich id (8 B) i dosyłają brakujące | w pokoju 30 osób zgłoszenie dociera do wszystkich w ~5 rundach |
| Gdy nikogo nie ma obok | **latarnia BLE** (ogłoszenia rozszerzone, Coded PHY; nasz „AirTag dla SOS”), **LoRa** (Meshtastic 868 MHz, 2–10 km), **SMS** (także przez satelitę u operatorów z „direct-to-cell”), podpowiedź 112 | „drabina kanałów”: kolejne kanały włączają się według harmonogramu i działają równolegle, aż sztab potwierdzi |
| Format | **CBOR + podpis Ed25519**, `id` = SHA-256 treści | pośrednik może przekazać, ale nie zmienić; duplikaty znikają same |
| Aplikacja | **Capacitor** (React w WebView) + **Kotlin** dla radia | jeden kod UI, natywne radio |
| Węzeł sztabu | laptop: **Node 24 + SQLite**, HTTP w sieci lokalnej, WebSocket do dashboardu | przyjmuje zgłoszenia, potwierdza (`NODE_ACK`), wysyła ekipy (`ASSIGN`) |
| Dashboard | React + Leaflet | mapa incydentów, wiarygodność, „Wyślij pomoc” |

## Pełna pętla (to pokazujemy)
1. Świadek A zgłasza „Wypadek” + „Są ranni” (2 dotknięcia), telefon w trybie samolotowym.
2. Telefon B obok sam dostaje zgłoszenie przez radio i też zgłasza to samo.
3. B dochodzi do Wi-Fi węzła. Na dashboardzie: incydent „zweryfikowany” (2 niezależne zgłoszenia), „przyszło przez mesh”.
4. Koordynator klika „Wyślij pomoc”. Na telefonie B: zielone „🚑 Ekipa w drodze”.
5. (rezerwa) B wraca do A, a potwierdzenie i przydział przechodzą do A przez mesh.

## Bezpieczeństwo i jakość danych
- Każde zdarzenie podpisane kluczem urządzenia; zmienione bajty = odrzucone.
- Potwierdzenia i przydziały ekip liczą się tylko od **zaufanego węzła**, a zamknięcie zgłoszenia tylko od jego autora („Jestem bezpieczny”) albo od sztabu (nikt obcy nie „uciszy” cudzego SOS).
- Limity na autora i na torbę (500 zdarzeń / 1 MB), SOS nigdy nie wypada.
- Wiarygodność liczymy po **niezależnych autorach**, a nie po liczbie kopii w sieci.

## Uczciwie: ograniczenia
- **Tylko Android.** iOS nie ma Nearby Connections, a aplikacje nie dostają tam radia w tle w ten sposób.
- **Wymagane Usługi Google Play** (Nearby jest ich częścią). Telefony bez nich, np. nowe Huawei, odpadają.
- Latarnia BLE wymaga Androida ≥ 8 i Bluetooth 5. Nasz Galaxy A3 (Android 7.0) jej nie obsłuży (P22).
- Żadne radio w telefonie nie ma 5 km zasięgu. Daleko działa tylko LoRa (wymaga modułu) albo SMS (wymaga choć śladu zasięgu).
- Systemowe SOS satelitarne (Pixel, Galaxy, iPhone) jest zamknięte dla aplikacji, więc go nie obiecujemy.
- Pozycja w SOS jest jawna dla przekaźników (w planach: szyfrowanie kluczem sztabu).

## Stan na teraz
- Dokumentacja 2.0 gotowa, problemy krytyczne z przeglądu spójności rozwiązane w dokumentach (decyzje P1–P21 są proponowane i czekają na zatwierdzenie przez zespół, P22 o `minSdk 24` jest zatwierdzona).
- Spike S-1 (Nearby między dwoma telefonami) jest w repo, testujemy go na sprzęcie.
- Sprzęt: 2 Androidy (Galaxy S24, Galaxy A3) + 2 iPhone'y. To wystarcza na demo na 2 telefonach, jeśli starszy A3 przejdzie spike S-1.
- Plan awaryjny (gdyby A3 nie działał z Nearby): ten sam kod bez radia, iPhone'y przez stronę z węzła + **symulator** 30 telefonów na mapie, który pokazuje rozchodzenie się plotki.
- Na hackathon budujemy wersję minimalną: logika w TypeScripcie, cienka wtyczka Kotlin, aplikacja na ekranie. Praca w tle, latarnia, LoRa i SMS idą na slajdy.

## Pytania do mentora
1. Czy pętla „zgłoszenie → sieć telefonów → sztab → Ekipa w drodze” na 2 telefonach wystarczy jako demo, czy lepiej mocniej postawić na symulator?
2. Czy tylko Android to dla jury duży minus?
3. Czy warto kupić lub pożyczyć 2 moduły Meshtastic i pokazać LoRa, czy zostawić to na slajd?
4. Prywatność pozycji w SOS: jawnie na start czy od razu szyfrować?
