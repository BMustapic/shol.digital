import { dayOfMonth, fromDateKey, monthIndex } from '../dates';
import type { Language } from '.';
import { plural } from './plural';

const LOCALE = 'hr-HR';

const MONTHS = [
  'Siječanj', 'Veljača', 'Ožujak', 'Travanj', 'Svibanj', 'Lipanj',
  'Srpanj', 'Kolovoz', 'Rujan', 'Listopad', 'Studeni', 'Prosinac',
]; // prettier-ignore
/** After a day: "9. ožujka". */
const MONTHS_OF = [
  'siječnja', 'veljače', 'ožujka', 'travnja', 'svibnja', 'lipnja',
  'srpnja', 'kolovoza', 'rujna', 'listopada', 'studenoga', 'prosinca',
]; // prettier-ignore
/** After "u": "u ožujku". */
const MONTHS_IN = [
  'siječnju', 'veljači', 'ožujku', 'travnju', 'svibnju', 'lipnju',
  'srpnju', 'kolovozu', 'rujnu', 'listopadu', 'studenome', 'prosincu',
]; // prettier-ignore
const MONTHS_SHORT = [
  'sij', 'velj', 'ožu', 'tra', 'svi', 'lip', 'srp', 'kol', 'ruj', 'lis', 'stu', 'pro',
]; // prettier-ignore
const WEEKDAYS = ['Nedjelja', 'Ponedjeljak', 'Utorak', 'Srijeda', 'Četvrtak', 'Petak', 'Subota'];
/** After "svaki" or "svaku". The feminine ones change their ending. */
const EVERY = [
  ['Svaku', 'drugu', 'nedjelju'],
  ['Svaki', 'drugi', 'ponedjeljak'],
  ['Svaki', 'drugi', 'utorak'],
  ['Svaku', 'drugu', 'srijedu'],
  ['Svaki', 'drugi', 'četvrtak'],
  ['Svaki', 'drugi', 'petak'],
  ['Svaku', 'drugu', 'subotu'],
];

const dayOfWeek = (date: string) => fromDateKey(date).getDay();
const inMonth = (key: string) => `u ${MONTHS_IN[monthIndex(key)]}`;
const dayMonth = (date: string) => `${dayOfMonth(date)}. ${MONTHS_OF[monthIndex(date)]}`;
/** For a day label in the middle of a sentence. */
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** A year already ends with a full stop: "9. ožujka 2027." */
const endSentence = (text: string) => (text.endsWith('.') ? text : `${text}.`);
const entries = (n: number) => `${n} ${plural(LOCALE, n, { one: 'unos', other: 'unosa' })}`;
const changes = (n: number) =>
  `${n} ${plural(LOCALE, n, { one: 'promjena', few: 'promjene', other: 'promjena' })}`;

export const hr: Language = {
  name: 'Hrvatski',
  locale: LOCALE,

  decimalSeparator: ',',
  percent: (n) => `${n}\u00a0%`, // The sign stays on the same line as the number.
  monthName: (key) => MONTHS[monthIndex(key)],
  monthShort: (key) => MONTHS_SHORT[monthIndex(key)],
  weekday: (date) => WEEKDAYS[dayOfWeek(date)],
  dayMonth,
  shortDayMonth: (date) => `${dayOfMonth(date)}. ${MONTHS_SHORT[monthIndex(date)]}`,
  withYear: (text, key) => `${text} ${key.slice(0, 4)}.`,
  numericDate: (date) => `${date.split('-').reverse().join('. ')}.`,
  today: 'Danas',
  yesterday: 'Jučer',
  tomorrow: 'Sutra',

  categories: {
    groceries: 'Namirnice',
    eating_out: 'Jelo vani',
    transport: 'Prijevoz',
    bills: 'Dom i režije',
    shopping: 'Kupovina',
    health: 'Zdravlje',
    entertainment: 'Zabava',
    travel: 'Putovanja',
    other: 'Ostalo',
    salary: 'Plaća',
    side_work: 'Honorari',
    benefits: 'Naknade',
    gift: 'Poklon',
    refund: 'Povrat',
    other_income: 'Ostalo',
  },

  frequencies: {
    weekly: 'Tjedno',
    biweekly: 'Svaka 2 tjedna',
    monthly: 'Mjesečno',
    yearly: 'Godišnje',
  },
  schedules: {
    weekly: (start) => {
      const [every, , day] = EVERY[dayOfWeek(start)];
      return `${every} ${day}`;
    },
    biweekly: (start) => EVERY[dayOfWeek(start)].join(' '),
    monthly: (start) => {
      const day = dayOfMonth(start);
      return `Svakog ${day}. u mjesecu${day > 28 ? ' ili zadnjeg dana' : ''}`;
    },
    yearly: (start) => `Svake godine ${dayMonth(start)}`,
  },

  tryAgain: 'Pokušaj ponovno.',
  recurring: 'Ponavljanja',
  nothingYet: 'Još nema unosa',
  entries,

  tabs: {
    index: 'Početna',
    transactions: 'Transakcije',
    insights: 'Statistika',
    settings: 'Postavke',
  },

  home: {
    spentIn: (month) => `Potrošeno ${inMonth(month)}`,
    setBudget: 'Postavi mjesečni budžet',
    left: (amount) => `Preostalo ${amount}`,
    overBudget: (amount) => `${amount} iznad budžeta`,
    add: 'Dodaj',
    budget: 'Budžet',
    settingsHelp: 'Upute su u Postavkama.',
    empty: 'Dodirni Dodaj i upiši prvi trošak ili prihod.',
    seeAll: 'Prikaži sve',
    soFar: (month) => `Dosad ${inMonth(month)}`,
    income: 'Prihodi',
    spent: 'Potrošeno',
    leftOver: 'Preostalo',
    shortfall: 'Potrošeno više od prihoda',
    used: (percent) => `Potrošeno ${percent}`,
    spentOf: (spent, budget) => `Potrošeno ${spent} od ${budget}`,
    leftForLastDay: (amount) => `Preostalo ${amount} za zadnji dan u mjesecu`,
    perDay: (amount, days) =>
      `${amount} na dan, još ${days} ${plural(LOCALE, days, { one: 'dan', other: 'dana' })}`,
    budgetUsed: 'Potrošeni dio budžeta',
  },

  transactions: {
    add: 'Dodaj unos',
    search: 'Pretraži transakcije',
    searchPlaceholder: 'Pretraži',
    all: 'Sve',
    income: 'Prihodi',
    empty: 'Dodirni + i upiši prvi trošak ili prihod.',
    nothingFound: 'Nema rezultata',
    nothingFoundHelp: 'Pokušaj s drugom riječi ili kategorijom.',
    opensEntry: 'Otvara unos za uređivanje',
  },

  insights: {
    kinds: { expense: 'Troškovi', income: 'Prihodi' },
    previousMonth: 'Prethodni mjesec',
    nextMonth: 'Sljedeći mjesec',
    byCategory: 'Po kategorijama',
    none: { expense: 'Nema troškova', income: 'Nema prihoda' },
    nothingIn: () => 'Za ovaj mjesec nema unosa.',
    change: (cents, amount, month, partial) => {
      const reference = `${partial ? 'do istog dana ' : ''}${inMonth(month)}`;
      if (cents === 0) return `Isto kao ${reference}`;
      return `${amount} ${cents > 0 ? 'više' : 'manje'} nego ${reference}`;
    },
  },

  entry: {
    kinds: { expense: 'Trošak', income: 'Prihod' },
    new: { expense: 'Novi trošak', income: 'Novi prihod' },
    edit: { expense: 'Uredi trošak', income: 'Uredi prihod' },
    add: { expense: 'Dodaj trošak', income: 'Dodaj prihod' },
    saveChanges: 'Spremi promjene',
    delete: 'Izbriši unos',
    editTitle: 'Uredi unos',
    notFound: 'Unos nije pronađen',
    notFoundHelp: 'Možda je izbrisan.',
    amount: 'Iznos',
    amountIn: (label, currency) => `${label}, ${currency}`,
    enterAmount: 'Upiši iznos',
    chooseCategory: 'Odaberi kategoriju',
    chooseDate: 'Odaberi drugi datum',
    date: 'Datum',
    note: 'Bilješka',
    addNote: 'Dodaj bilješku',
    repeat: 'Ponavljanje',
    once: 'Jednom',
    onlyThis: 'Promjene na ovom zaslonu vrijede samo za ovaj unos.',
    editFuture: 'Uredi sve buduće',
    repeatSummary: (schedule, due, next) => {
      const day = endSentence(lowerFirst(next));
      return due === 0
        ? `${schedule}. Prvi put: ${day}`
        : `${schedule}. Odmah dodaje ${entries(due)}. Sljedeći put: ${day}`;
    },
    saveFailed: 'Promjena nije spremljena',
  },

  undo: {
    deleted: 'Unos je izbrisan',
    onlyThis: 'Izbrisan je samo ovaj unos',
    undo: 'Poništi',
    failed: 'Unos nije vraćen',
  },

  series: {
    add: 'Dodaj ponavljanje',
    empty: 'Još se ništa ne ponavlja',
    emptyHelp: 'Dodirni + i dodaj stanarinu, plaću, pretplate i sve drugo što se ponavlja.',
    groups: { income: 'Prihodi', expense: 'Troškovi' },
    next: (date) => `Sljedeći put: ${lowerFirst(date)}`,
    title: { income: 'Ponavljajući prihod', expense: 'Ponavljajući trošak' },
    notFound: 'Nije pronađeno',
    notFoundHelp: 'Možda je zaustavljeno.',
    stop: 'Prestani ponavljati',
    stopQuestion: 'Prestati ponavljati?',
    stopHelp: 'Dosadašnji unosi ostaju. Novi se više neće dodavati.',
    nextOn: 'Sljedeći put',
    pastStay: (schedule) => `${schedule}. Prošli unosi se ne mijenjaju.`,
  },

  budget: {
    title: 'Mjesečni budžet',
    notSet: 'Nije postavljen',
    remove: 'Ukloni budžet',
    save: 'Spremi budžet',
    help: 'Isti iznos vrijedi za svaki mjesec. Prihodi ga ne mijenjaju.',
    saveFailed: 'Budžet nije spremljen',
  },

  settings: {
    appearance: 'Izgled',
    themes: { system: 'Uređaj', light: 'Svijetlo', dark: 'Tamno' },
    themeHelp: {
      system: 'Mijenja se između svijetlog i tamnog zajedno s uređajem.',
      light: 'Uvijek svijetlo, bez obzira na uređaj.',
      dark: 'Uvijek tamno, bez obzira na uređaj.',
    },
    language: 'Jezik',
    deviceLanguage: 'Uređaj',
    languageHelp: 'Samo za ovaj mobitel. Određuje i kako se pišu datumi i iznosi.',
    noRecurring: 'Nema',
    export: 'Izvezi kao CSV',
    nothingToExport: 'Nema podataka za izvoz',
    nothingToExportHelp: 'Prvo dodaj trošak ili prihod.',
    exportFailed: 'Izvoz nije uspio',
    exportFailedHelp: 'Datoteka nije spremljena. Pokušaj ponovno.',
    server: 'Kućni poslužitelj',
    signedInAs: (name) => `Ime na ovom mobitelu: ${name}.`,
    syncNow: 'Sinkroniziraj',
  },

  sync: {
    syncing: 'Sinkronizacija…',
    synced: (time) => `Sinkronizirano u ${time}.`,
    awayWithChanges: (pending) =>
      `${changes(pending)} sinkronizirat će se kad budeš na kućnom Wi-Fiju.`,
    away: 'Nema veze s kućnim Wi-Fijem. Ništa ne čeka na sinkronizaciju.',
    failed: (reason) => `Sinkronizacija nije uspjela. ${reason}`,
    saved: (pending) => `Na ovom mobitelu čeka: ${changes(pending)}.`,
  },

  serverErrors: {
    invalid_entry: 'Poslužitelj je odbio jedan unos.',
    invalid_setting: 'Poslužitelj je odbio jednu postavku.',
    invalid_request: 'Poslužitelj nije razumio aplikaciju.',
    missing_name: 'Upiši svoje ime.',
    not_paired: 'Ovaj mobitel nije povezan.',
    server_problem: 'Došlo je do problema na poslužitelju.',
    too_many_codes: 'Previše pogrešnih kodova. Pokušaj ponovno za 10 minuta.',
    wrong_code: 'Kod nije točan.',
  },
  unknownError: 'Nešto je pošlo po zlu.',

  health: {
    dayAndTime: (date, time) => `${dayMonth(date)} u ${time}`,
    noBackup: 'Još nema zabilježene sigurnosne kopije.',
    lastBackup: (when) => `Zadnja uspješna sigurnosna kopija: ${when}.`,
    asOf: (when) => `Stanje od ${when}.`,
    warnings: {
      backup_failed: {
        title: 'Zadnja sigurnosna kopija nije uspjela',
        advice:
          'Da vidiš razlog, na laptopu kao root pokreni „systemctl status expense-tracker-backup”.',
      },
      backup_old: {
        title: 'Nema nedavne sigurnosne kopije',
        advice:
          'Na laptopu pokreni „systemctl status expense-tracker-backup.timer” i provjeri je li noćno kopiranje uključeno.',
      },
      disk_low: {
        title: 'Na laptopu ponestaje prostora',
        advice: 'Izbriši s laptopa datoteke koje ti ne trebaju.',
      },
    },
  },

  welcome: {
    slogan: 'Tvoj novac. Tvoja pravila.',
    title: 'Poveži ovaj mobitel',
    intro: 'Svi ukućani dijele jedan popis troškova i prihoda.',
    disconnected: 'Ovaj mobitel više nije povezan. Sve što je spremljeno još je ovdje.',
    install:
      'Prvo dodaj ovu stranicu na početni zaslon, a zatim je otvori odande. Na iPhoneu: gumb za dijeljenje, zatim dodavanje na početni zaslon. Na Androidu: izbornik ⋮, zatim instalacija aplikacije.',
    name: 'Tvoje ime',
    code: 'Kod kućanstva',
    codeHelp:
      'Kod od 8 znamenki prikazan je pri postavljanju laptopa. Da ga ponovno vidiš, na laptopu kao root pokreni „expense-tracker code”.',
    connect: 'Poveži',
    connecting: 'Povezivanje…',
    unreachable: 'Kućni poslužitelj nije dostupan. Provjeri je li mobitel na kućnom Wi-Fiju.',
  },

  close: 'Zatvori',

  crash: {
    title: 'Nešto je pošlo po zlu',
    help: 'Sve što je spremljeno još je na ovom mobitelu.',
    retry: 'Pokušaj ponovno',
  },
};
