# Dashboard sztabu (`dashboard/`)

React + Leaflet. Dane z węzła przez WebSocket `/ws` (kontrakt w [server/README.md](../server/README.md)), stan liczony funkcjami z `core/src/state` (`incidents`, `sosList`, `assignments`).

```
npm run dev -w dashboard     # http://localhost:5174, łączy się z węzłem na :5080
npm run build -w dashboard   # dashboard/dist: węzeł serwuje go pod http://<IP>:5080/
```

Inny węzeł: `?node=<host>:<port>`. Mapa bez podkładu z internetu (ciemne tło z siatką i skalą).

- **Pilne:** SOS na górze, potem incydenty z rannymi, potem reszta; pozycje z przydziałem pod pozycjami bez przydziału w tej samej klasie. Przy każdej: liczba zgłoszeń, powód wiarygodności, kanał i przeskoki.
- **Wyślij pomoc:** wybór ekipy (`TEAM` z danych startowych) + 1 kliknięcie. Dashboard niczego nie podpisuje: prosi węzeł (`{t:'assign', ref, team, also}`), a węzeł tworzy `ASSIGN` swoim kluczem. `also` = do 2 innych zgłoszeń incydentu, żeby ich autorzy też zobaczyli „Ekipa w drodze”.
