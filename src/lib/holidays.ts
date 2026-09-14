// date-holidays include i dati di moltissimi paesi ed e' pesante (alcuni MB):
// caricarlo staticamente gonfierebbe il bundle JS di ogni pagina che lo
// importa, anche solo transitivamente. Import dinamico, come per
// tesseract.js/pdfjs-dist: viene scaricato solo quando serve davvero
// (calcolo dei "ponti" ferie), in un chunk separato.
import type HolidaysLib from 'date-holidays';

let cached: HolidaysLib | null = null;

async function getInstance(): Promise<HolidaysLib> {
  if (!cached) {
    const { default: Holidays } = await import('date-holidays');
    cached = new Holidays('IT');
  }
  return cached;
}

/** Elenco festivita' italiane per un dato anno. */
export async function italianHolidays(year: number) {
  const instance = await getInstance();
  return instance.getHolidays(year);
}

export async function isItalianHoliday(date: Date): Promise<boolean> {
  const instance = await getInstance();
  return instance.isHoliday(date) !== false;
}
