<#
.SYNOPSIS
  Reset stanu demo ISKRY (audyt UI, K2): pusta baza węzła i czyste telefony.

.DESCRIPTION
  Domyślnie tylko POKAZUJE, co zrobi. Wykonuje dopiero z -Apply.
  - Usuwa wyłącznie <DataDir>\iskra.sqlite, -wal, -shm, -journal. node.key zostaje zawsze.
  - Odmawia usunięcia bazy, gdy coś słucha na porcie węzła (najpierw zatrzymaj węzeł: Ctrl+C w jego oknie).
  - Telefony: wypisuje `adb -s <serial> shell pm clear pl.jjboss.iskra`; wykonuje tylko z -Apply -Phones.

  Dlaczego telefony też: telefon co 5 s wysyła do węzła CAŁĄ torbę (app/src/mesh/sync.ts, bag.forNode),
  bez znacznika „już dostarczone”. Telefon ze starą torbą odda węzłowi wszystkie stare SOS
  w ciągu 5 s od wejścia do sieci, a przez plotkę zarazi też telefony wyczyszczone.
  Po `pm clear`: znowu kreator zgód, a adres węzła (localStorage) znika: ustaw go ponownie
  (tools/demo-node-url.mjs).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File tools\demo-reset.ps1
  powershell -ExecutionPolicy Bypass -File tools\demo-reset.ps1 -Apply -Phones
#>
param(
  [switch]$Apply,
  [switch]$Phones,
  [string]$DataDir = (Join-Path $PSScriptRoot '..\server\data'),
  [int]$Port = 5080,
  [string]$Package = 'pl.jjboss.iskra'
)
$ErrorActionPreference = 'Stop'
$mode = if ($Apply) { 'WYKONUJĘ' } else { 'PODGLĄD (nic nie zmieniam; dodaj -Apply)' }
Write-Host "== Reset demo ISKRY: $mode ==" -ForegroundColor Cyan

# 1. Węzeł
$listen = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($listen) {
  $procIds = ($listen | Select-Object -ExpandProperty OwningProcess -Unique) -join ', '
  Write-Host "[węzeł] Na porcie $Port słucha proces PID $procIds. Zatrzymaj węzeł (Ctrl+C w jego oknie)." -ForegroundColor Yellow
  if ($Apply) { Write-Host 'Przerywam: nie usuwam bazy działającego węzła.' -ForegroundColor Red; exit 1 }
} else {
  Write-Host "[węzeł] Port $Port wolny: węzeł zatrzymany."
}

# 2. Baza węzła (tylko iskra.sqlite*; node.key nigdy)
if (-not (Test-Path $DataDir)) { Write-Host "[baza] Brak katalogu $DataDir"; } else {
  $DataDir = (Resolve-Path $DataDir).Path
  $names = 'iskra.sqlite', 'iskra.sqlite-wal', 'iskra.sqlite-shm', 'iskra.sqlite-journal'
  $files = $names | ForEach-Object { Join-Path $DataDir $_ } | Where-Object { Test-Path $_ }
  if (-not $files) { Write-Host '[baza] Nic do usunięcia.' }
  foreach ($f in $files) {
    if ((Split-Path $f -Leaf) -eq 'node.key') { throw 'Błąd skryptu: node.key nie może być usunięty' }
    Write-Host "[baza] usuń $f"
    if ($Apply) { Remove-Item -LiteralPath $f -Force }
  }
  $key = Join-Path $DataDir 'node.key'
  if (Test-Path $key) { Write-Host "[baza] zostaje $key" -ForegroundColor Green }
  else { Write-Host "[baza] UWAGA: brak $key. Węzeł utworzy NOWY klucz, którego nie ma w seed/nodes.json w APK!" -ForegroundColor Red }
}

# 3. Telefony
$adb = (Get-Command adb -ErrorAction SilentlyContinue).Source
if (-not $adb) {
  foreach ($c in "$env:ANDROID_HOME\platform-tools\adb.exe", "$env:USERPROFILE\android-tools\sdk\platform-tools\adb.exe", "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe") {
    if ($c -and (Test-Path $c)) { $adb = $c; break }
  }
}
if (-not $adb) { Write-Host '[telefony] Nie znalazłem adb. Na każdym telefonie: Ustawienia → Aplikacje → ISKRA → Pamięć → Wyczyść dane.' -ForegroundColor Yellow }
else {
  $serials = & $adb devices | Select-Object -Skip 1 | Where-Object { $_ -match '\tdevice$' } | ForEach-Object { ($_ -split '\t')[0] }
  if (-not $serials) { Write-Host '[telefony] Brak podłączonych telefonów (adb devices). Wyczyść dane ręcznie albo podłącz USB.' -ForegroundColor Yellow }
  foreach ($s in $serials) {
    $model = (& $adb -s $s shell getprop ro.product.model).Trim()
    Write-Host "[telefony] $model ($s): `"$adb`" -s $s shell pm clear $Package"
    if ($Apply -and $Phones) { & $adb -s $s shell pm clear $Package }
  }
  if ($serials -and $Apply -and -not $Phones) { Write-Host '[telefony] Pominięte: dodaj -Phones, żeby wyczyścić dane aplikacji.' -ForegroundColor Yellow }
}

Write-Host ''
Write-Host 'Dalej: npm run dev -w server; przeładuj dashboard (F5): „Pilne (0)”;' -ForegroundColor Cyan
Write-Host 'na telefonach: kreator zgód, potem node tools/demo-node-url.mjs <URL węzła>.' -ForegroundColor Cyan
Write-Host 'Telefon z ISKRĄ, którego nie wyczyściłeś (np. hotspot), odda stare zdarzenia: wyczyść wszystkie.' -ForegroundColor Cyan
