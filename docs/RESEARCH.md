# Analiza podobnych rozwiązań

> **Notatka z wersji 1 (PWA + QR).** Analiza rozwiązań nadal jest aktualna, ale odwołania do QR, UC-xx i B22 dotyczą wersji 1 (tag `v1-pwa`). W obecnym projekcie wyróżnikiem jest automatyczny przekaz radiowy telefon → telefon z potwierdzeniem od sztabu ([SCENARIUSZE.md](SCENARIUSZE.md)), a Bridgefy, Briar i Meshtastic z tabeli to najbliższe technicznie rozwiązania.

## Co już istnieje

| Rozwiązanie | Co robi | Ograniczenie, które ISKRA może zaadresować |
|---|---|---|
| **Bridgefy / Briar** | Komunikatory mesh przez Bluetooth i Wi-Fi, szyfrowanie end-to-end. Kontakty w Briarze dodaje się osobiście lub przez link. | Służą tylko do czatu: nie ma zasobów, mapy ani sztabu. Bridgefy w wersji darmowej działa nierówno. |
| **Meshtastic** | Tanie radia LoRa z zasięgiem rzędu kilometrów, bez sieci komórkowej. | Wymaga dodatkowego sprzętu i też służy głównie do wiadomości. |
| **Serval Mesh** | Rozproszona sieć oparta o Wi-Fi między telefonami. | Zasięg rzędu ~100 m między telefonami, mocno zależny od przeszkód. Ostatnie wydanie pochodzi z 2016 r. |
| **Ditto** | Komercyjna synchronizacja danych w modelu CRDT między urządzeniami przez Bluetooth, Wi-Fi i LAN, bez chmury. Używana m.in. w lotnictwie i wojsku. | To SDK dla firm (płatna licencja), a nie gotowy system dla mieszkańców. Nie ma transportu przez QR i SMS ani weryfikacji zgłoszeń. |
| **Secure Scuttlebutt (SSB, aplikacja Manyverse)** | Sieć społecznościowa offline-first. Każde urządzenie prowadzi własny dziennik wpisów podpisanych Ed25519, do którego tylko się dopisuje. Dzienniki rozchodzą się „plotkowo” przez sieć lokalną i węzły pośredniczące, także z przesiadką przez kuriera. | Najbliższy nam **model danych**, ale to sieć społecznościowa: nie ma zgłoszeń, mapy, zasobów ani sztabu. Każdy uczestnik replikuje całe dzienniki obserwowanych osób, a ISKRA na telefonie trzyma tylko skrzynkę nadawczą i migawkę (B22). |
| **Nostr** | Protokół zdarzeń podpisanych kluczem autora: `id` to SHA-256 z kanonicznej serializacji zdarzenia, a przekazują je przekaźniki (relays). | Bardzo podobna **koperta zdarzenia** (Nostr ma podpisy Schnorra na secp256k1, my Ed25519), ale protokół wymaga przekaźników w internecie. Nie ma transportu offline ani logiki kryzysowej. |
| **ATAK / CivTAK** | Mapa offline i wspólny obraz sytuacji dla służb, często łączona z radiami Meshtastic. | Narzędzie dla przeszkolonych zespołów: złożony interfejs, tylko Android. Nie zbiera zgłoszeń od mieszkańców i nie odsiewa fałszywych alarmów. |
| **Ushahidi / Sahana Eden** | Mapowanie kryzysów ze zgłoszeń przez SMS, e-mail i WWW. Sahana zarządza zgłoszeniami. | Weryfikacja zgłoszeń jest ręczna i staje się wąskim gardłem. W Kenii (Uchaguzi) z 5140 zgłoszeń zweryfikowano 2700. |
| **Apple SOS przez satelitę** | Własna kompresja krótkich wiadomości, łącze rzędu 30–100 B/s. Zamiast tekstu wysyła odpowiedzi na ankietę, poziom baterii, lokalizację i Medical ID. | Działa tylko na iPhone’ach i wymaga widoku nieba. |
| **Japonia 171 / web171** | Tablica „jestem bezpieczny”, w której kluczem jest **numer telefonu**. Działa głosowo i przez WWW. | Jest scentralizowana. |
| **Ukraina: Punkty Niezłamności (aplikacja Diia)** | Mapa punktów z ogrzewaniem, prądem i internetem, do pobrania offline. Państwo audytuje punkty. | Mapa jest tylko do czytania i aktualizuje ją centrala. |
| **Projekty hackathonowe** (SafeTampa, CrisisOps, OpenRescue) | PWA z IndexedDB i kolejką synchronizacji. | W przejrzanych projektach hackathonowych **nie znaleźliśmy CRDT**. Jeden z autorów sam wskazuje edycję tego samego zasobu przez dwie osoby offline jako nierozwiązany problem. |

**Wniosek:** CRDT i synchronizacja bez chmury już istnieją (Ditto), podobnie jak mapy offline dla służb (ATAK) i dziennik podpisanych zdarzeń z ID liczonym z treści (SSB, Nostr). Nie wymyślamy tego modelu, tylko korzystamy ze sprawdzonego wzorca. Nie znaleźliśmy jednak rozwiązania, które łączy je **dla mieszkańców, na zwykłych telefonach, bez dodatkowego sprzętu i licencji**, razem z transportem przez animowany QR (SMS w planach rozwoju) oraz automatyczną weryfikacją zgłoszeń. To wyróżnik ISKRY.

## Co przejmujemy

| # | Pomysł | Źródło | UC | Prio |
|---|---|---|---|---|
| 1 | Ankieta SOS zamiast wolnego tekstu | Apple SOS przez satelitę | UC-49 | MVP |
| 2 | Poziom baterii w każdym zgłoszeniu | Apple SOS przez satelitę | UC-50 | MVP |
| 3 | Świeżość i weryfikacja punktów na mapie | Ukraina, Diia | UC-51 | MVP |
| 4 | Widok publiczny (zanonimizowany) i sztabowy | Ushahidi | UC-52 | P1 |
| 5 | „Jestem bezpieczny” z numerem telefonu jako kluczem | Japonia 171 | UC-16 | P1 |
| 6 | Pasywna mapa zasięgu | ukraińska mapa dostawców internetu działających przy blackoutach | UC-54 | P2 |

## Uzasadnienie wyboru CRDT
Praca z NTNU testowała replikację opartą o CRDT (LWW-Element-Set) właśnie dla zespołów kryzysowych pracujących offline lub przy słabym łączu. To naukowe uzasadnienie naszego wyboru technologii.

Nie używamy jednak samego LWW-Element-Set. LWW przy współbieżnej edycji zostawia tylko ostatni zapis, więc gdy dwie osoby offline zmienią stan zapasów, jedna zmiana przepada. Dlatego składamy własny CRDT z klasycznych struktur z literatury:
- **G-Set podpisanych zdarzeń:** zbiór niezmiennych zdarzeń, do którego tylko się dodaje. Scalanie to suma zbiorów, a historia zmian zostaje w całości, co jest potrzebne przy weryfikacji zgłoszeń.
- **PN-Counter** dla zapasów i liczby osób: zdarzenia „zmiana o ±X”, więc równoległe edycje się sumują (100 − 10 − 5 = 85).
- **LWW-Register** tylko tam, gdzie liczy się ostatni stan, np. status punktu.

Rozważaliśmy **Automerge**, ale go odrzuciliśmy: to ciężki moduł WASM, synchronizuje dokument zamiast podpisanych zdarzeń (podpisywanie zmian wymagałoby dodatkowej warstwy), a jego formatu zmian nie da się łatwo upchnąć w kilku klatkach QR. Własny dziennik to około 100 linii kodu (szczegóły: `docs/PROPOZYCJE.md`, punkt 3, w tagu `v1-pwa`).

## Powiązanie z kryteriami oceny

| Kryterium (waga) | Co w ISKRZE na nie odpowiada | Inspiracja z analizy |
|---|---|---|
| Pomysłowość i innowacyjność (30%) | Weryfikacja zgłoszeń bez serwera (deduplikacja, wskaźnik wiarygodności, podpisy Ed25519), sync przez animowany QR, licznik przetrwania schronów | Ushahidi (wąskie gardło ręcznej weryfikacji), Apple SOS |
| Związek z tematyką (20%) | Offline-first, własny CRDT, sync bez internetu (Wi-Fi węzła i animowany QR), kolejka priorytetów, kompaktowe paczki (CBOR + deflate, klatki ≤ 400 B), ciemny motyw i tryb oszczędzania energii | Serval, Meshtastic, Apple SOS (kompresja, poziom baterii) |
| Praktyczne zastosowanie (20%) | Pełna ścieżka: zgłoszenie → weryfikacja → mapa sztabu → decyzja o zaopatrzeniu; „jestem bezpieczny” | Japonia 171, Punkty Niezłamności |
| Design i łatwość interakcji (20%) | 3 duże przyciski, zgłoszenie w ≤ 2 kliknięciach, ankieta SOS zamiast wolnego tekstu, wysoki kontrast | Apple SOS (ankieta) |
| Kompletność i wartość wdrożeniowa (10%) | Automatyczne scalanie konfliktów po odzyskaniu sieci, działa na zwykłych telefonach bez licencji | NTNU (CRDT), Ditto (dowód, że model działa w praktyce) |

## Źródła
- [Kaspersky: przegląd komunikatorów mesh](https://www.kaspersky.com/blog/mesh-messengers/54192/)
- [Bridgefy w App Store](https://apps.apple.com/ie/app/id975776347?l=en-gb)
- [RSF: komunikatory mesh](https://resources.rsf.org/need-to-communicate-while-offline-try-a-mesh-messaging-app/)
- [Serval Project (Wikipedia)](https://en.wikipedia.org/wiki/Serval_project)
- [Ditto: synchronizacja peer-to-peer](https://ditto.com/)
- [Secure Scuttlebutt](https://scuttlebutt.nz/)
- [Nostr: NIP-01, format zdarzenia](https://github.com/nostr-protocol/nips/blob/master/01.md)
- [CivTAK / ATAK](https://www.civtak.org/)
- [Architektura sieci ze smartfonów po katastrofie (IIT Kanpur)](https://www.cse.iitk.ac.in/users/amitangshu/TOIT_paper_revised.pdf)
- [LoRa MANET z aplikacją kryzysową (arXiv)](https://arxiv.org/pdf/2509.22568)
- [Ushahidi (W3C)](https://www.w3.org/2008/10/mw4d_ws/papers/ushahidi.pdf)
- [Sahana (OSGeo)](https://live-archive.osgeo.org/4.5/en/overview/sahana_overview.html)
- [Uchaguzi (UNCTAD)](https://unctad.org/meetings/en/Presentation/CSTD_2014_IPanel_ppt11_AngelaOduor_en.pdf)
- [Crowdsourced Crisis Reporting (wiki)](https://github.com/dssg/ushine-learning/wiki/Crowdsourced-Crisis-Reporting)
- [Apple: bezpieczeństwo komunikacji satelitarnej](https://support.apple.com/en-gb/guide/security/sec18a3be52a/web)
- [Apple: Emergency SOS przez satelitę](https://support.apple.com/en-euro/101573)
- [Apple Newsroom: Emergency SOS w UK](https://apple.com/uk/newsroom/2022/12/emergency-sos-via-satellite-available-in-france-germany-ireland-and-the-uk)
- [NTT West: web171](https://www.ntt-west.co.jp/dengon/web171/english/overview/)
- [NTT: serwis 171](https://group.ntt/en/disaster/service/171.html)
- [KMU: Punkty Niezłamności](https://www.kmu.gov.ua/news/punkty-nezlamnosti-znaity-svoie-bezpechne-mistse-myttievo)
- [KMU: audyt Punktów Niezłamności](https://www.kmu.gov.ua/en/news/tryvaie-audyt-punktiv-nezlamnosti-po-vsii-kraini-oleksii-kuleba)
- [NBU: mapa Power Banking](https://bank.gov.ua/en/news/all/mapa-viddilen-mereji-power-banking-teper-u-diyi)
- [dev.ua: aplikacje na blackout](https://dev.ua/en/news/vaibkodynh-proty-blekautiv-10-korysnykh-dodatkiv-i-vidzhetiv-iaki-ukrainski-aitivtsi-stvoryly-dlia-vykorystannia-pry-vidkliuchenniakh-svitla-1794391841)
- [Rubryka: mapa dostawców internetu przy blackoutach](https://rubryka.com/en/2024/04/25/pratsyuyut-pry-vidklyuchennyah-svitla-v-ukrayini-z-yavylasya-mapa-internet-provajderiv/amp)
- [NTNU: replikacja CRDT w zarządzaniu kryzysowym](https://www.ntnu.no/ojs/index.php/nikt/article/view/6540/5825)
- [SafeTampa (Devpost)](https://devpost.com/software/safetampa)
- [CrisisOps (dev.to)](https://dev.to/asimie/beyond-the-grid-how-i-built-crisisops-a-mission-critical-emergency-response-platform-5536)
- [Local-first apps (Saturday Hack Night)](https://appukurian.github.io/saturday-hack-night/archive/shn-001-local-first-apps)
- [off-linet (Devpost)](https://devpost.com/software/off-linet)
