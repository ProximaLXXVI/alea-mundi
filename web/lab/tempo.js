// Laboratorio (Andrea 04/12): orologio della pagina allineato a quello del server locale. Con il tempo in pausa
// Date.now() non avanza: niente sorteggi, conti alla rovescia fermi. Le animazioni (requestAnimationFrame) restano vere.
(function () {
  "use strict";
  const DataVera = Date;
  let s = window.LAB_TEMPO || { ora: DataVera.now(), pausa: true }, p0 = performance.now();
  const virtuale = () => (s.pausa ? s.ora : s.ora + (performance.now() - p0));
  class DataLab extends DataVera {
    constructor(...a) { if (a.length) super(...a); else super(virtuale()); }
    static now() { return virtuale(); }
  }
  window.Date = DataLab;
  window.LAB_SYNC = (nuovo) => { s = nuovo; p0 = performance.now(); };
  window.LAB_ORA = virtuale;
  window.LAB_STATO = () => s;
})();
