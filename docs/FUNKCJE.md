# Funkcje ISKRY 2.0

> Pełna lista funkcji aplikacji zebrana z dokumentów w tym katalogu. Szczegóły są w plikach źródłowych: [INTERFEJS.md](INTERFEJS.md), [PROTOKOL_MESH.md](PROTOKOL_MESH.md), [DALEKI_ZASIEG.md](DALEKI_ZASIEG.md), [LOGIKA.md](LOGIKA.md), [MODEL_DANYCH.md](MODEL_DANYCH.md). Przy sprzeczności rozstrzygają te pliki, a nie ta lista.
>
> W nawiasie podany jest etap z [PLAN.md](PLAN.md): **E1** fundament, **E2** sieć telefonów w pokoju, **E3** sztab, **E4** daleki zasięg, **E5** latarnia, **E6** rozszerzenia.

## 1. Telefon mieszkańca

### Pierwsze uruchomienie (E1)
- Bez rejestracji i bez konta. Klucz urządzenia (Ed25519) powstaje sam i jest zaszyfrowany w Android Keystore.
- Kreator zgód: Bluetooth i urządzenia w pobliżu, lokalizacja, powiadomienia, wyłączenie optymalizacji baterii, opcjonalnie SMS. Każda zgoda ma jedno zdanie „po co”.
- Na Samsungu instrukcja dodania ISKRY do „Aplikacji nigdy nieusypianych”.

### Ekran główny (E1)
- Trzy duże przyciski: 🆘 **Potrzebuję pomocy**, ⚠️ **Zgłaszam**, 🗺️ **Woda / prąd / schronienie**.
- Przycisk 📞 **112** zawsze na wierzchu.
- Pasek sieci, np. „3 telefony obok · niosę 5 (1 SOS) · sztab: 14 min temu”. Dotknięcie otwiera ekran diagnostyczny: stan łączy, liczba odebranych, wysłanych i odrzuconych zdarzeń.

### SOS (E1)
- Uruchamiany przytrzymaniem przez 2 s (pierścień postępu, wibracja).
- „Cofnij (5)”: przez 5 s nic nie wychodzi z telefonu.
- Ankieta po SOS, każde pytanie można pominąć: co się stało, ile osób, czy ktoś jest ranny. Odpowiedzi idą jako osobne zdarzenia `SURVEY`, SOS na nie nie czeka.
- SOS wychodzi także bez GPS (`noLocation`). Gdy telefon złapie pozycję, dosyła `LOCATION_UPDATE`.
- Do SOS dołączany jest poziom baterii.
- **Ekran czekania** ze stanem każdego kanału (telefony obok, węzeł, LoRa, SMS, latarnia).
- Pozycja do podyktowania dyspozytorowi 112, dużymi cyframi, z dokładnością i wiekiem odczytu.
- Przycisk „Jestem bezpieczny” zamyka SOS (`CLOSE`).
- Potwierdzenie „✓ Sztab otrzymał twoje SOS (14:02)”.
- **„🚑 Ekipa w drodze: OSP Ekipa 1 (14:07)”** po przydziale ekipy przez sztab, z wibracją i powiadomieniem (E3). To samo na liście „Moje” przy zgłoszeniach zagrożeń.

### Zgłaszanie zagrożeń (E1)
- Sześć kafelków: Pożar, Zalanie, Zawalenie, Wyciek gazu, Blokada drogi, Wypadek. Zapis po jednym dotknięciu.
- Przycisk 🩹 **Są ranni** podnosi priorytet zgłoszenia.
- „Cofnij (5)”.
- Komunikat „To zdarzenie już zgłoszono (2 osoby), twoje je potwierdza” (E3).
- Lista „Moje” ze statusem: „czeka · przekazano 3 telefonom” → „✓ dotarło do sztabu”.

### Mapa (E3)
- Punkty pomocy (woda, prąd, schron, apteka) z filtrami, kolorem prognozy i wiekiem danych.
- Incydenty z oznaczeniem wiarygodności: ✅ zweryfikowane, ❔ niepewne, ⚠️ fałszywy alarm.
- Niepewna pozycja jako okrąg, który rośnie z wiekiem odczytu.
- Znaczek „📡 z sieci telefonów” przy zgłoszeniach, których sztab jeszcze nie ma.
- Pierwsza migawka jest wbudowana w aplikację, więc mapa nie startuje pusta.
- Kafelki mapy offline dla dzielnicy (PMTiles) dopiero w E6.

### Cudze SOS w pobliżu (E2/E3)
- Powiadomienie „W pobliżu ktoś wzywa pomocy (~150 m na północ)”, bez danych osoby.

## 2. Sieć telefonów (mesh)

### Przekazywanie telefon → telefon (E2)
- Telefony same się znajdują i łączą przez Nearby Connections (BLE, Bluetooth, Wi-Fi). Bez parowania i bez klikania.
- Wymiana list znanych zdarzeń (`have` / `want` / `events`) i dosyłanie brakujących.
- Natychmiastowe przekazanie nowego zdarzenia otwartym połączeniom.
- Kolejność wysyłki: SOS → medyczne → zgłoszenia → zasoby → reszta.
- Licznik przeskoków przy każdym zdarzeniu. Dalej nie rozsyłamy zdarzeń, które przeszły już 32 przeskoki.
- Skrót torby w ogłoszeniu: telefony z identyczną zawartością się nie łączą.
- Losowy identyfikator w ogłoszeniu zmieniany co godzinę, żeby nie dało się śledzić osoby.

### Torba (E1/E2)
- Telefon niesie własne i cudze zdarzenia, do 500 zdarzeń i 1 MB.
- **SOS i własne zdarzenia nigdy nie wypadają** z powodu limitu.
- Cudze zdarzenia mają czas życia (TTL), np. 24 h dla zgłoszeń.

### Potwierdzenia (E2)
- Węzeł wystawia podpisane `NODE_ACK`, które wraca przez sieć telefonów do autora.
- Telefony przestają nieść dostarczone zdarzenia i przez 48 h nie przyjmują ich ponownie (nagrobki).
- Potwierdzenie przyjmujemy tylko od zaufanego węzła, co chroni przed „uciszeniem” cudzego SOS.

### Migawka przez mesh (E3)
- Obraz sytuacji podpisany przez węzeł płynie między telefonami. Telefon wracający ze schronu przynosi aktualne zapasy i incydenty.

### Praca w tle (E2)
- Usługa pierwszoplanowa (foreground service) ze stałym powiadomieniem „ISKRA działa · 3 telefony obok · niosę 2”.
- Start po restarcie telefonu.
- Tryby pracy:

  | Tryb | Kiedy |
  |---|---|
  | aktywny | jest coś pilnego do przekazania albo aplikacja jest na ekranie |
  | czuwanie | domyślnie |
  | oszczędny | bateria < 15% |
  | latarnia | własne SOS i nikogo w pobliżu przez 2 min |

## 3. Daleki zasięg („pustkowie”)

- **Drabina kanałów:** dopóki SOS nie zostanie potwierdzone, telefon próbuje wszystkich kanałów równolegle, według harmonogramu zależnego od czasu i baterii (E4).
- **Węzeł przez internet albo Wi-Fi schronu:** wykrywany przez mDNS, z adresu w ustawieniach albo z QR na plakacie (E3).
- **SMS:** SOS w 1–2 SMS-ach na numer bramki sztabu, z czytelną treścią dla człowieka. Potwierdzenie wraca SMS-em. Tam, gdzie operator ma usługę satelitarną, SMS przejdzie przez satelitę (E4).
- **LoRa (Meshtastic):** SOS przez moduł 868 MHz na kilometry, bramka LoRa przy laptopie, potwierdzenie wraca przez LoRa (E4).
- **Latarnia BLE:** telefon poszkodowanego nadaje SOS w ogłoszeniach Bluetooth (tryb dalekiego zasięgu Coded PHY, jeśli jest). Przechodzący telefon z ISKRĄ odbiera je w tle, nawet przy zablokowanym ekranie, i niesie dalej. To nasz odpowiednik AirTaga (E5).
- **Pozycja z bliskości (`PROXIMITY_FIX`):** „widziałem latarnię tej osoby tu, ±300 m”. Daje sztabowi pozycję, nawet gdy GPS poszkodowanego nie działa (E5/E6).
- **Podpowiedzi:** zadzwoń 112, użyj systemowego SOS satelitarnego, jeśli telefon je ma.

## 4. Role na telefonie (przełącznik w ⚙)

- **Operator punktu (E3):** wybór punktu, zapasy przyciskami −10 / −1 / +1 / +10, liczba osób, status (otwarty / pełny / zamknięty), prognoza przeliczana od razu. Zmiany offline z dwóch telefonów sumują się poprawnie: 100 − 10 − 5 = 85.
- **Ekipa (E6):** lista przydzielonych zadań, statusy: przyjęte / w drodze / zamknięte.
- **Bramka SMS (E4):** telefon sztabu z kartą SIM odbiera SOS SMS-em i przekazuje je do węzła.

## 5. Węzeł (laptop w schronie albo serwer w internecie)

- Przyjmowanie torby od telefonów (`POST /api/sync`): weryfikacja podpisów, zapis, odpowiedź z potwierdzeniami i migawką (E1).
- Przyjmowanie zdarzeń z bramek LoRa i SMS (`POST /api/ingest`, E4).
- Dziennik w SQLite, który tylko rośnie. Duplikaty odrzuca sam klucz główny.
- Rejestr odrzuconych fałszywek, do pokazania jury.
- Podpisane migawki w dwóch widokach: dla mieszkańców i dla sztabu (E3).
- Ogłaszanie się w sieci lokalnej przez mDNS (E3).
- HTTP w sieci lokalnej bez certyfikatów; HTTPS tylko dla węzła w internecie.
- Synchronizacja węzeł ↔ węzeł i poświadczanie nowych węzłów (`NODE_CERT`) w E6.

## 6. Dashboard sztabu (E3)

- Mapa z incydentami, SOS (bateria, wiek pozycji) i punktami (kolor prognozy).
- Lista „pilne” w kolejności priorytetu. Przy każdej pozycji kanał i przeskoki („przyszło przez LoRa”, „mesh, 4 przeskoki”) oraz powód wiarygodności („2 niezależne zgłoszenia”).
- Licznik przetrwania punktów, najbardziej zagrożone na górze.
- Stan kanałów: bramka LoRa, bramka SMS, liczba odrzuconych fałszywek.
- Odświeżanie na żywo przez WebSocket.
- **„Wyślij pomoc”** przy SOS i incydencie: wybór ekipy i jedno kliknięcie. Węzeł podpisuje przydział (`ASSIGN`), który płynie siecią telefonów (a dla SOS z LoRa i SMS tym samym kanałem) do zgłaszającego (E3).

## 7. Logika stanu (`core/`, wspólna dla telefonu, węzła i dashboardu)

- **Deduplikacja:** ta sama kategoria, do 200 m i w oknie czasu (30 min dla pożaru, gazu i wypadku; 6 h dla pozostałych) = jeden incydent. Każde SOS zostaje osobne.
- **Wiarygodność:** +1 za każdego niezależnego autora, +1 za „Też to widzę” (+0,5, jeśli był blisko), −1 za „Już nieaktualne”. Liczba przeskoków nie podnosi wyniku.
- **Promień niepewności** rośnie z wiekiem odczytu pozycji (1,4 m/s). Pozycja starsza niż 15 min ma etykietę „ostatnio widziany”.
- **Prognoza przetrwania punktu:** woda 3 l na osobę na dobę, żywność 1 racja na osobę na dobę, paliwo 2 l/h przy agregacie. Kolory: < 12 h czerwony, < 24 h żółty.
- **Scalanie na telefonie:** migawka + torba, więc wypadek widać w pokoju bez węzła.
- **Wynik nie zależy od kolejności** napływu zdarzeń.

## 8. Bezpieczeństwo

- Każde zdarzenie jest podpisane. Pośrednik może je przekazać, ale nie może go zmienić.
- Limity na autora: do 60 zdarzeń na godzinę, w tym do 5 SOS. Do tego limity torby i przeskoków.
- Potwierdzenia, przydziały ekip i migawki przyjmujemy tylko od zaufanych węzłów.
- Odrzucamy zdarzenia z czasem ponad 5 min w przyszłości i większe niż 1 KB.
- Nearby szyfruje połączenie. Sama treść zgłoszeń jest w wersji 1 jawna; szyfrowanie dokładnej pozycji SOS kluczem sztabu dopiero w E6 (O-3 w [DECYZJE.md](DECYZJE.md)).

## 9. Rozszerzenia (E6)

- „Też to widzę” / „Już nieaktualne” (`CONFIRM` / `DENY`).
- Sygnał życia po SOS co ~10 min (`HEARTBEAT`).
- Widok ekipy i statusy zadań na jej telefonie (`TASK_STATUS`). Sam przydział (`ASSIGN`) jest już w E3.
- Kafelki mapy offline.
- Przekazanie aplikacji telefon → telefon przez Quick Share i strona z APK na węźle.

## Zakres na demo 6.12

Przy zamrożeniu kodu o 09:00 na scenie realnie pokazujemy sekcje 1, 2 i 5 oraz podstawę sekcji 6 z „Wyślij pomoc” (scenariusz „pokój pełen ludzi” z potwierdzeniem i reakcją sztabu, [SCENARIUSZE.md](SCENARIUSZE.md), kroki 0–4 na 2 Androidach, krok 5 z rezerwy). Przejście „od zgłoszenia do reakcji” jest wymagane przez kryterium „Praktyczne zastosowanie”, więc „Wyślij pomoc” → „Ekipa w drodze” nie podlega cięciu. Daleki zasięg (sekcja 3) i rozszerzenia (sekcja 9) trafiają na slajdy, chyba że zostanie czas.
