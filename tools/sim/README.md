# Symulator plotki (`tools/sim/`)

Wirtualne telefony w jednym pokoju wymieniają zdarzenia sesją plotki (PROTOKOL_MESH.md) na kodzie z `core/`: podpis, `ingest`, torba (`MemoryBag`), `prioritize`. Odpowiada na pytanie z T-ROOM: po ilu sekundach zgłoszenie świadka ma każdy telefon w pokoju (W-37.8, N-12).

```
npm run sim            # 10, 30 i 100 telefonów, po 20 przebiegów (SIM_RUNS=…)
```

Wyniki: `out/wyniki.json` (podsumowanie i krzywe `curvePct` dla wykresu na dashboardzie, A3) i `out/rozchodzenie.svg` (wykres na slajd).

| Plik | Co |
|---|---|
| `sim.ts` | `simulate({params, seed, session})`: zdarzenia dyskretne, deterministyczne dla `seed` |
| `session.ts` | `ReferenceSession`: wzorcowa sesja `hello` / `have` / `want` / `events` + plotka gorliwa. **Zastępstwo:** gdy A2 skończy sesję w `app/src/mesh`, podaj ją jako `session` (interfejs `SessionFactory`), żeby symulator liczył na tym samym kodzie co telefony. |
| `run.ts` | przebiegi, podsumowanie, wykres |

Model: wszyscy w zasięgu radia, ≤ 4 połączenia naraz, czuwanie (szukanie 10 s co 60 s, ogłaszanie stale), tryb aktywny przez 10 min po nowym zdarzeniu, rozłączenie po 15 s ciszy, ochłonięcie 60 s, równe torby się mijają, inicjuje mniejszy identyfikator sesji. Czas zestawienia połączenia (2–8 s), szansa odkrycia (50% na sekundę) i 10% nieudanych połączeń to **założenia do sprawdzenia** w spike'u S-2 i teście T-ROOM.

Wynik (20 przebiegów, mediana czasu do 100% telefonów): 10 telefonów 16 s, 30 telefonów 32 s, 100 telefonów 53 s. Żadna torba nie ma duplikatu.
