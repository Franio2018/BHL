# Scenariusze

> Po co budujemy ISKRĘ 2.0 i jak ma się zachować w dwóch skrajnych sytuacjach. Szczegóły techniczne: [PROTOKOL_MESH.md](PROTOKOL_MESH.md) (pokój) i [DALEKI_ZASIEG.md](DALEKI_ZASIEG.md) (pustkowie).

## 1. Pokój pełen ludzi

**Sytuacja.** Świadek widział wypadek i zgłosił go w ISKRZE (dwa dotknięcia: „Zgłaszam” → „Wypadek”, opcjonalnie „Są ranni”). Nie ma internetu. Świadek wchodzi do sali, w której jest 30 osób z ISKRĄ na telefonach.

**Co się dzieje, bez żadnego kliknięcia:**
1. Telefon świadka (A) od chwili zgłoszenia jest w trybie **aktywnym**: ogłasza się przez Bluetooth i szuka innych.
2. Telefony w sali są w trybie **czuwania**: ogłaszają się stale, a szukają co jakiś czas. Telefon A je znajduje.
3. A łączy się z kilkoma telefonami naraz. Każda para wymienia listy znanych `id` (po 8 bajtów na zdarzenie) i dosyła brakujące.
4. Telefon B, który właśnie dostał nowe zgłoszenie, sam przechodzi w tryb aktywny i robi to samo z telefonami, których A nie dosięgnął.
5. Po kilku rundach zgłoszenie jest na każdym telefonie w sali. Na ekranie (jeśli ktoś akurat patrzy) pojawia się na mapie jako „wypadek, 1 zgłoszenie, 2 przeskoki”.
6. Jeśli ktokolwiek w sali ma internet albo stoi przy węźle, zgłoszenie idzie do sztabu, a potwierdzenie odbioru wraca tą samą drogą do świadka: „✓ Sztab otrzymał zgłoszenie (14:02)”.
7. Sztab wysyła ekipę („Wyślij pomoc” na dashboardzie). Przydział wraca tą samą drogą: „🚑 Ekipa w drodze (14:07)” u świadka i u każdego, kto zgłosił ten sam wypadek.

**Cel jakościowy:** 6 telefonów w jednym pomieszczeniu, wszystkie w trybie czuwania z ekranem zgaszonym: od wejścia świadka do chwili, gdy zgłoszenie ma ostatni telefon, **≤ 60 s** (test T-ROOM w [PLAN.md](PLAN.md)).

**Dlaczego to działa w tłumie:** liczba telefonów, które wiedzą, z każdą rundą mniej więcej się podwaja (rozchodzenie się plotki). 30 osób to ~5 rund. Duplikaty nie powstają, bo `id` to hash treści: ten sam wypadek otrzymany z trzech stron jest jednym zdarzeniem.

## 2. Pustkowie

**Sytuacja.** Wypadek na drodze przez las. W promieniu 5 km nie ma nikogo poza poszkodowanymi. Zasięgu komórkowego brak albo jest bardzo słaby.

**Uczciwie:** żadne radio wbudowane w telefon nie ma 5 km zasięgu. Bluetooth i Wi-Fi to 10–100 m, a w trybie dalekiego zasięgu Bluetooth 5 (Coded PHY) najwyżej kilkaset metrów w otwartym terenie. Satelitarne SOS w telefonach (Pixel, Galaxy, iPhone) to funkcja systemu, a aplikacje innych firm nie mają do niej dostępu. AirTag działa, bo przekaźnikiem jest **każdy** iPhone na świecie; nasza sieć to tylko telefony z ISKRĄ.

Dlatego telefon poszkodowanego wspina się po **drabinie kanałów**. Próbuje wszystkich naraz, od najtańszego, i nie przestaje, dopóki nie dostanie potwierdzenia od węzła:

| # | Kanał | Kiedy działa | Zasięg | Co aplikacja robi sama |
|---|---|---|---|---|
| 1 | **Internet** | jest dowolny zasięg danych | globalny | wysyła torbę do węzła w internecie |
| 2 | **Wi-Fi węzła** | w pobliżu schronu z laptopem-węzłem | budynek | wysyła torbę do węzła lokalnego |
| 3 | **Mesh (Nearby)** | w pobliżu jest inny telefon z ISKRĄ | 10–100 m | plotka, jak w pokoju |
| 4 | **LoRa** | poszkodowany (albo jego auto, plecak) ma moduł Meshtastic | 2–10 km w terenie, więcej z wysokiego punktu | wysyła SOS do sieci LoRa; bramka LoRa przy węźle odbiera |
| 5 | **SMS** | jest choć śladowy zasięg komórkowy; u operatorów z usługą „satelita do telefonu” także przez satelitę | sieć operatora | wysyła SOS w 1–2 SMS-ach na numer bramki SMS sztabu |
| 6 | **Latarnia BLE** | zawsze | do kilkuset m | nadaje SOS w ogłoszeniach Bluetooth przez wiele godzin przy minimalnym zużyciu baterii; przejeżdżający telefon z ISKRĄ przechwyci je w tle i zabierze dalej |
| 7 | **Człowiek** | zawsze | — | podpowiada: „Zadzwoń 112 (działa w sieci każdego operatora)”, „Użyj systemowego SOS satelitarnego, jeśli telefon je ma” |

**Najbardziej realistyczny przebieg:** nikt nie usłyszy SOS przez 20 minut, potem drogą przejeżdża samochód. Telefon kierowcy (ISKRA w tle) łapie latarnię z kilkuset metrów, zapisuje SOS do torby, a 3 km dalej wjeżdża w zasięg sieci i od razu wysyła je do węzła w internecie. Potwierdzenie wraca do kierowcy, a jeśli poszkodowany ma choć chwilę zasięgu, także do niego. To jest nasz odpowiednik AirTaga.

**Kontekst dla jury:** samochody sprzedawane w UE od 2018 r. mają eCall, który po wypadku sam dzwoni na 112. ISKRA nie zastępuje 112 ani eCall: działa tam, gdzie one nie mają jak się połączyć, i obejmuje zdarzenia, które nie są wypadkiem samochodowym (osoba w lesie, zawalony budynek, powódź).

## 3. Scenariusz demo (5 minut)

Sprzęt: **2 telefony z Androidem** (A, B), laptop jako węzeł i dashboard. Sieć węzła wystawia B jako hotspot (telefon z hotspotem nie wchodzi w tryb samolotowy, CLAUDE.md). Hotspotu B nie wyłączamy między próbami: po ponownym włączeniu Android może zmienić podsieć i IP laptopa, a adres węzła w aplikacji ustawia `node tools/demo-node-url.mjs http://<IP laptopa>:5080`. Ekrany telefonów na projektorze przez scrcpy. Szczegóły: [SPRZET_I_SRODOWISKO.md](SPRZET_I_SRODOWISKO.md). Bez drugiego Androida obowiązuje plan awaryjny z [PLAN.md](PLAN.md), pkt 0.5.

| Krok | Na scenie | Co pokazuje |
|---|---|---|
| 0 | A (Galaxy A3) w trybie samolotowym z ręcznie włączonym Bluetooth i Wi-Fi. B (Galaxy S24) wystawia hotspot (włączony cały czas, dane komórkowe wyłączone, bez trybu samolotowego, Bluetooth włączony). Laptop jest odłączony od hotspotu B i nie łączy się z nim automatycznie. | brak internetu |
| 1 | Telefon A (świadek) zgłasza „Wypadek” + „Są ranni”. | 2–3 dotknięcia |
| 2 | B leży obok ekranem do góry. W ciągu kilkunastu sekund wypadek sam pojawia się na B: „📡 z sieci telefonów, 1 przeskok”. B (drugi świadek) też zgłasza „Wypadek”; ekran: „To zdarzenie już zgłoszono. Twoje zgłoszenie je potwierdza.” | **plotka między telefonami**, zero kliknięć przy przekazaniu |
| 3 | B dociera do sztabu: na sygnał laptop dołącza do hotspotu B. Dashboard: incydent na mapie, „medyczny”, 2 zgłoszenia, ✅ „zweryfikowany (2 niezależne zgłoszenia)”, zgłoszenie A „przyszło przez mesh, 1 przeskok”. Na B: „✓ dotarło do sztabu”. | dotarcie do sztabu, deduplikacja, wiarygodność |
| 4 | **Reakcja.** Koordynator klika przy incydencie „Wyślij pomoc” → „OSP Ekipa 1”. B (w sieci węzła) pobiera przydział w ≤ 10 s. Na B zielony ekran: „🚑 Ekipa w drodze: OSP Ekipa 1 (14:07)” (zgłoszenie B należy do incydentu, więc jest w `also`). | **od zgłoszenia do reakcji** |
| 5 *(rezerwa)* | B wraca do A. Potwierdzenie i przydział przechodzą przez mesh: na A „✓ Sztab otrzymał zgłoszenie” i „🚑 Ekipa w drodze”. B przestaje nieść zgłoszenie A (licznik „niosę” spada). | potwierdzenie i reakcja wracają przez mesh, bez internetu |
| 6 *(opcja)* | Pustkowie: telefon A z modułem Meshtastic wysyła SOS. Moduł przy laptopie odbiera je przez LoRa i SOS pojawia się na dashboardzie. Na slajdzie zasięg: km. | dalekie łącze |
| 7 *(opcja)* | Latarnia: A nadaje SOS w trybie latarni, a telefon „przechodnia” z zablokowanym ekranem przechodzi obok i SOS samo trafia do jego torby. | AirTag dla SOS |

**Wariant rozszerzony (4+ Androidy, A → B → C → D):** jak wyżej, ale zgłoszenie przechodzi łańcuchem, a do sztabu idzie D. Uwaga: telefony na jednym stole są w zasięgu siebie nawzajem, więc wszystkie pokażą 1 przeskok. Łańcuch widać tylko wtedy, gdy telefony leżą poza zasięgiem sąsiadów (osobne pomieszczenia albo piętra, jak w T-CHAIN), więc na scenie zwykle lepiej działa wariant na 2 telefony + symulator na dashboardzie.

**Jeśli krok 2 zawiedzie na scenie:** wideo zapasowe z próby, nagrane po etapie 2 ([PLAN.md](PLAN.md)).

## 4. Co mówimy jury (zdania na slajdy)

- „Każdy telefon z ISKRĄ jest przekaźnikiem. Zgłoszenie przechodzi z kieszeni do kieszeni, bez internetu i bez klikania.”
- „Zgłoszenia są podpisane, więc pośrednik może je przekazać, ale nie może ich zmienić. Duplikaty znikają same, bo `id` to hash treści.”
- „Sztab potwierdza odbiór i to potwierdzenie wraca przez tę samą sieć. Poszkodowany wie, że pomoc wie.”
- „Pełna pętla od zgłoszenia do reakcji: świadek zgłasza, sieć telefonów niesie, sztab wysyła ekipę jednym kliknięciem, a »Ekipa w drodze« wraca do świadka tą samą siecią, bez internetu.”
- „Gdy nikogo nie ma w pobliżu, telefon wspina się po drabinie: internet → Wi-Fi schronu → telefony obok → LoRa → SMS i satelita → latarnia dla przechodnia.”
- „Satelity nie obiecujemy na wyrost: systemowe SOS satelitarne jest zamknięte dla aplikacji, więc korzystamy z SMS-a, który przez satelitę przechodzi tam, gdzie oferuje to operator.”
- „Wdrożenie: bramki LoRa na remizach OSP i węzły w schronach. Aplikację można przekazać telefon → telefon przez Quick Share, bez internetu.”
