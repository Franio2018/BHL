// 📞 112 zawsze na wierzchu (W-J3.2): na każdym ekranie, dotknięcie otwiera wybieranie 112.
// ISKRA nie zastępuje 112; gdy jest zasięg komórkowy, dzwoń (DALEKI_ZASIEG.md, pkt 5).
export function Call112({ inline = false }: { inline?: boolean }) {
  const link = (
    <a className="call-112" href="tel:112" aria-label="Zadzwoń pod numer alarmowy 112">
      📞 112
    </a>
  );
  return inline ? link : <div className="call-112-row">{link}</div>;
}
