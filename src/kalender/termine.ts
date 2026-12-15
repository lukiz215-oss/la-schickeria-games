/** Termine der Wildeshauser Schützengilde, übernommen von wildeshauser-schuetzengilde.de/termine (Stand 15.12.2026). */
export interface Termin {
  datum: string; // JJJJ-MM-TT
  zeit?: string;
  titel: string;
  fuer?: string;
  fest?: boolean; // Gildefest-Tage hervorheben
}

export const QUELLE = 'https://wildeshauser-schuetzengilde.de/termine';

export const TERMINE: Termin[] = [
  { datum: '2027-01-01', titel: 'Neujahrsgrüße des Tambourkorps', fuer: 'Für alle' },
  { datum: '2027-01-10', titel: 'Versammlung der Königskompanie', fuer: 'Nur für Könige' },
  { datum: '2027-01-11', titel: 'Vorstandsversammlung Wachkompanie', fuer: 'Nur für die Wachkompanie' },
  { datum: '2027-01-20', titel: 'Unterhausversammlung', fuer: 'Nur für Offiziere' },
  { datum: '2027-01-27', zeit: '19:30', titel: 'Offiziersversammlung', fuer: 'Nur für Offiziere' },
  { datum: '2027-02-05', zeit: '19:30', titel: 'Jahreshauptversammlung Wachkompanie', fuer: 'Nur für die Wachkompanie' },
  { datum: '2027-02-20', zeit: '17:00', titel: 'Generalversammlung der Totenlade', fuer: 'Für alle' },
  { datum: '2027-02-20', zeit: '17:30', titel: 'Generalversammlung der Wildeshauser Schützengilde', fuer: 'Für alle' },
  { datum: '2027-02-27', titel: 'Kegelnachmittag der Königskompanie', fuer: 'Nur für Könige' },
  { datum: '2027-03-18', zeit: '17:00', titel: 'Schaffermahl', fuer: 'Geladene Gäste' },
  { datum: '2027-04-07', zeit: '19:30', titel: 'Unterhausversammlung', fuer: 'Nur für Offiziere' },
  { datum: '2027-04-14', zeit: '19:30', titel: 'Offiziersversammlung', fuer: 'Nur für Offiziere' },
  { datum: '2027-04-28', zeit: '19:30', titel: 'Unterhausversammlung', fuer: 'Nur für Offiziere' },
  { datum: '2027-04-30', titel: 'Sitzung des Ältestenrates', fuer: 'Nur für Offiziere' },
  { datum: '2027-05-06', zeit: '14:30', titel: 'Gildeversammlung an Himmelfahrt', fuer: 'Für alle' },
  { datum: '2027-05-07', zeit: '18:00', titel: 'Probetragen der Sänfte', fuer: 'Nur für Könige' },
  { datum: '2027-05-11', zeit: '17:00', titel: 'Offiziersversammlung vor Pfingsten', fuer: 'Nur für Offiziere' },
  { datum: '2027-05-15', titel: 'Samstag vor Pfingsten: Auftaktveranstaltung', fuer: 'Für alle', fest: true },
  { datum: '2027-05-16', titel: 'Pfingstsonntag: Gildefest', fuer: 'Für alle', fest: true },
  { datum: '2027-05-17', titel: 'Pfingstmontag: Gildefest', fuer: 'Für alle', fest: true },
  { datum: '2027-05-18', titel: 'Pfingstdienstag: Gildefest Hauptfesttag', fuer: 'Für alle', fest: true },
  { datum: '2027-05-19', titel: 'Mittwoch nach Pfingsten: Gildefest', fuer: 'Für alle', fest: true },
  { datum: '2027-05-22', titel: 'Samstag nach Pfingsten: Kinderschützenfest', fuer: 'Für alle', fest: true },
  { datum: '2027-06-09', zeit: '19:30', titel: 'Unterhausversammlung', fuer: 'Nur für Offiziere' },
  { datum: '2027-06-16', zeit: '19:30', titel: 'Offiziersversammlung', fuer: 'Nur für Offiziere' },
  { datum: '2027-07-11', titel: 'Teilnahme Jubiläum Duderstadt', fuer: 'Für alle' },
  { datum: '2027-07-17', titel: '100-jähriges Jubiläum Schützenverein Twistringen', fuer: 'Für alle' },
  { datum: '2027-09-11', titel: 'Wacheausflug', fuer: 'Nur für die Wachkompanie' },
  { datum: '2027-09-18', titel: 'Herbstausflug des Offizierskorps', fuer: 'Nur für Offiziere' },
  { datum: '2027-09-29', zeit: '19:30', titel: 'Unterhausversammlung', fuer: 'Nur für Offiziere' },
  { datum: '2027-10-06', zeit: '19:30', titel: 'Offiziersversammlung', fuer: 'Nur für Offiziere' },
  { datum: '2027-11-13', titel: 'Herbstfest der Königskompanie', fuer: 'Nur für Könige' },
  { datum: '2027-11-14', titel: 'Teilnahme am Volkstrauertag' },
  { datum: '2027-11-27', titel: 'Rockappell der Wachkompanie' },
  { datum: '2027-12-03', zeit: '18:00', titel: 'Kompanieversammlungen', fuer: 'Für alle' },
];
