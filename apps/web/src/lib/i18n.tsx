import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Language = "en" | "ml";

const en = {
  language: "മലയാളം",
  home: "All events",
  back: "Back",
  search: "Search participants",
  close: "Close",
  retry: "Try again",
  loadFailed: "This didn't load. Check your connection and try again.",
  notFound: "We couldn't find that page.",
  scores: "Scores",
  programs: "Programs",
  participants: "Participants",
  certificates: "Certificates",
  participantsTab: "Participants",
  schedule: "Schedule",
  allPrograms: "All programs",

  onNow: "On now",
  dayOf: (day: number, count: number) => `Day ${day} of ${count}`,
  starts: (date: string) => `Starts ${date}`,
  ended: (date: string) => `Ended ${date}`,
  leads: (a: string, b: string, points: number) =>
    `${a} leads ${b} by ${points} ${points === 1 ? "point" : "points"}.`,
  won: (name: string, points: number) =>
    `${name} won by ${points} ${points === 1 ? "point" : "points"}.`,
  level: (names: string) => `${names} are level at the top.`,
  noResultsShort: "No results yet.",
  seeLive: "See live scores",
  seeScores: "See scores",
  seePrograms: "See programs",
  findParticipant: "Find a participant",
  nameOrNumber: "Name or chest number",
  otherEvents: "Other events",
  noEvents: "No events yet",
  noEventsHelp: "Events appear here once the college adds them.",
  wonBy: (name: string, date: string) => `Won by ${name}. ${date}`,
  records: "Records and champions",
  recordsHelp: "Best times and distances, and who won each year",

  resultsOut: (done: number, all: number) => `${done} of ${all} results out`,
  leadingBy: (points: number) =>
    `Leading by ${points} ${points === 1 ? "point" : "points"}`,
  tiedFirst: "Level at the top",
  champion: "Champions",
  laneKey: "The darker end of each lane is points from group programs.",
  laneLabel: (name: string, points: number, group: number) =>
    `${name}: ${points} points, ${group} from group programs`,
  latestResults: "Latest results",
  seeAll: "See all",
  placesWon: "Places won",
  first: "First",
  second: "Second",
  third: "Third",
  firstShort: "1st",
  secondShort: "2nd",
  thirdShort: "3rd",
  total: "Total",
  topScorers: "Top scorers",
  beforeFirst: "Everyone starts level",
  beforeFirstHelp:
    "The lanes move as soon as the first result is out. Until then, see who has entered each program.",
  noSections: "The departments aren't set up yet.",
  bigScreen: "Open big screen view",
  fullScreen: "Full screen",

  individual: "Individual",
  group: "Group",
  everyone: "Everyone",
  men: "Men",
  women: "Women",
  mixed: "Open to all",
  entered: (count: number) => `${count} entered`,
  winner: "Winner",
  winners: "Winners",
  resultsOutTitle: "Results out",
  waitingResult: "Waiting for the result",
  stillToCome: "Still to come",
  count: (count: number) => (count === 1 ? "1 program" : `${count} programs`),
  showMore: (count: number) => `Show ${count} more`,
  noPrograms: "No programs here",
  noProgramsHelp: "Nothing matches these filters.",

  statusScheduled: "Not started",
  "statusOn-going": "On now",
  statusFinished: "Finished",
  resultOut: "Result out",
  pointsFor: (a: number, b: number, c: number) =>
    `${a}, ${b} and ${c} points for the first three places.`,
  pointsForGroup: (a: number, b: number, c: number) =>
    `${a}, ${b} and ${c} points, added to the department.`,
  enteredTitle: "Entered",
  alsoTookPart: "Also took part",
  didNotTakePart: "Did not take part",
  nobodyEntered: "Nobody has entered yet",
  nobodyEnteredHelp: "Entries appear here as soon as they are made.",
  record: "Record",

  mostPoints: "Most points",
  peopleCount: (count: number) =>
    count === 1 ? "1 participant" : `${count} participants`,
  all: "All",
  noPeople: "Nobody found",
  noPeopleHelp: "Check the spelling, or search by chest number.",
  batch: (batch: string) => `${batch} batch`,
  points: "points",
  firstPlaces: "1st places",
  secondPlaces: "2nd places",
  thirdPlaces: "3rd places",
  enteredShort: "Entered",
  tookPart: "Took part",
  absent: "Absent",
  forTeam: "for the team",
  noEntries: "No programs entered",
  getCertificates: "Get certificates",

  certTitle: "Get your certificates",
  certHelp: "Type the chest number you wore at this event.",
  chestNumber: "Chest number",
  find: "Find",
  changeNumber: "Change number",
  certNotFound: (no: string) =>
    `Nobody in this event wore ${no}. Check the number and try again.`,
  ready: "Ready to download",
  noCerts: "No certificates yet",
  noCertsHelp: "They appear here once a program you took part in is finished.",
  placeCert: { first: "First place", second: "Second place", third: "Third place", participation: "Participation" },
  preparing: "Preparing",
  certFailed: "The certificate couldn't be made. Try again in a minute.",
  certNote:
    "The QR code on each certificate opens a page that confirms it is real.",
  verifyTitle: "This certificate is real",
  verifyBody: (issuer: string) => `Issued by ${issuer}.`,
  verifyIssued: (date: string) => `Issued on ${date}`,
  verifyMissing: "We have no such certificate",
  verifyMissingHelp:
    "It was never issued here, or it was withdrawn because the result changed.",
  organizer: "GPTC Perinthalmanna",

  noTimes: "No times yet",
  noTimesHelp: "The schedule appears here once times are set.",
  timeNotSet: "Time not set",
  morning: "Morning",
  afternoon: "Afternoon",
  dayLabel: (day: number) => `Day ${day}`,
  remind: "Remind me",
  reminding: "Reminder on",
  follow: "Get alerts",
  following: "Alerts on",
  alertsTitle: "Get alerts for a department",
  alertsHelp: "We'll tell you each time it wins a place.",
  alertsDenied:
    "Notifications are blocked. Allow them for this site in your browser settings.",
  alertsIos:
    "On iPhone, first add this site to your Home Screen: tap Share, then Add to Home Screen. Open it from there and try again.",
  alertsUnsupported: "This browser can't show alerts.",
  alertsFailed: "Alerts couldn't be changed. Try again.",

  share: "Share",
  shareResult: "Share this result",
  saveImage: "Save image",
  shareFailed: "The image couldn't be made. Try again.",
  cardPlace: { first: "First in", second: "Second in", third: "Third in" },
  cardAlt: (name: string, program: string) => `${name}, ${program}`,
  forDepartment: (points: number, name: string) => `+${points} for ${name}`,

  recordsTitle: "Records",
  championsTitle: "Champions",
  noRecords: "No records yet",
  noRecordsHelp: "They appear once times and distances are entered with results.",
  noChampions: "No finished events yet",
};

export type Strings = typeof en;

const ml: Strings = {
  language: "English",
  home: "എല്ലാ മേളകളും",
  back: "തിരികെ",
  search: "മത്സരാർത്ഥികളെ തിരയുക",
  close: "അടയ്ക്കുക",
  retry: "വീണ്ടും ശ്രമിക്കുക",
  loadFailed: "ലോഡ് ചെയ്യാനായില്ല. ഇന്റർനെറ്റ് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.",
  notFound: "ഈ പേജ് കണ്ടെത്താനായില്ല.",
  scores: "സ്കോർ",
  programs: "ഇനങ്ങൾ",
  participants: "മത്സരാർത്ഥികൾ",
  certificates: "സർട്ടിഫിക്കറ്റ്",
  participantsTab: "ആളുകൾ",
  schedule: "സമയക്രമം",
  allPrograms: "എല്ലാ ഇനങ്ങളും",

  onNow: "ഇപ്പോൾ നടക്കുന്നു",
  dayOf: (day, count) => `ദിവസം ${day} / ${count}`,
  starts: (date) => `${date} തുടങ്ങും`,
  ended: (date) => `${date} സമാപിച്ചു`,
  leads: (a, b, points) => `${b}-നേക്കാൾ ${points} പോയിന്റ് മുന്നിലാണ് ${a}.`,
  won: (name, points) => `${points} പോയിന്റ് വ്യത്യാസത്തിൽ ${name} ജേതാക്കൾ.`,
  level: (names) => `${names} ഒപ്പത്തിനൊപ്പം മുന്നിൽ.`,
  noResultsShort: "ഫലങ്ങൾ വന്നിട്ടില്ല.",
  seeLive: "തത്സമയ സ്കോർ കാണുക",
  seeScores: "സ്കോർ കാണുക",
  seePrograms: "ഇനങ്ങൾ കാണുക",
  findParticipant: "മത്സരാർത്ഥിയെ കണ്ടെത്തുക",
  nameOrNumber: "പേര് അല്ലെങ്കിൽ ചെസ്റ്റ് നമ്പർ",
  otherEvents: "മറ്റു മേളകൾ",
  noEvents: "മേളകളൊന്നുമില്ല",
  noEventsHelp: "കോളേജ് ചേർക്കുമ്പോൾ മേളകൾ ഇവിടെ കാണാം.",
  wonBy: (name, date) => `ജേതാക്കൾ: ${name}. ${date}`,
  records: "റെക്കോർഡുകളും ജേതാക്കളും",
  recordsHelp: "മികച്ച സമയവും ദൂരവും, ഓരോ വർഷത്തെയും ജേതാക്കളും",

  resultsOut: (done, all) => `${all}-ൽ ${done} ഫലങ്ങൾ വന്നു`,
  leadingBy: (points) => `${points} പോയിന്റ് മുന്നിൽ`,
  tiedFirst: "ഒപ്പത്തിനൊപ്പം മുന്നിൽ",
  champion: "ജേതാക്കൾ",
  laneKey: "ഓരോ വരിയിലെയും ഇരുണ്ട ഭാഗം ഗ്രൂപ്പ് ഇനങ്ങളിലെ പോയിന്റാണ്.",
  laneLabel: (name, points, group) =>
    `${name}: ${points} പോയിന്റ്, അതിൽ ${group} ഗ്രൂപ്പ് ഇനങ്ങളിൽ നിന്ന്`,
  latestResults: "പുതിയ ഫലങ്ങൾ",
  seeAll: "എല്ലാം കാണുക",
  placesWon: "നേടിയ സ്ഥാനങ്ങൾ",
  first: "ഒന്നാം സ്ഥാനം",
  second: "രണ്ടാം സ്ഥാനം",
  third: "മൂന്നാം സ്ഥാനം",
  firstShort: "1",
  secondShort: "2",
  thirdShort: "3",
  total: "ആകെ",
  topScorers: "കൂടുതൽ പോയിന്റ് നേടിയവർ",
  beforeFirst: "എല്ലാവരും ഒപ്പം തുടങ്ങുന്നു",
  beforeFirstHelp:
    "ആദ്യ ഫലം വരുമ്പോൾ വരികൾ നീങ്ങിത്തുടങ്ങും. അതുവരെ ഓരോ ഇനത്തിലും ആരൊക്കെയുണ്ടെന്ന് കാണാം.",
  noSections: "ഡിപ്പാർട്ട്മെന്റുകൾ ചേർത്തിട്ടില്ല.",
  bigScreen: "വലിയ സ്ക്രീനിൽ കാണുക",
  fullScreen: "ഫുൾ സ്ക്രീൻ",

  individual: "വ്യക്തിഗതം",
  group: "ഗ്രൂപ്പ്",
  everyone: "എല്ലാം",
  men: "പുരുഷന്മാർ",
  women: "വനിതകൾ",
  mixed: "എല്ലാവർക്കും",
  entered: (count) => `${count} പേർ`,
  winner: "ജേതാവ്",
  winners: "ജേതാക്കൾ",
  resultsOutTitle: "ഫലം വന്നവ",
  waitingResult: "ഫലം കാത്തിരിക്കുന്നു",
  stillToCome: "ഇനി നടക്കാനുള്ളവ",
  count: (count) => `${count} ഇനങ്ങൾ`,
  showMore: (count) => `${count} എണ്ണം കൂടി കാണുക`,
  noPrograms: "ഇനങ്ങളൊന്നുമില്ല",
  noProgramsHelp: "തിരഞ്ഞെടുത്തതിന് ചേരുന്ന ഇനങ്ങളില്ല.",

  statusScheduled: "തുടങ്ങിയിട്ടില്ല",
  "statusOn-going": "ഇപ്പോൾ നടക്കുന്നു",
  statusFinished: "കഴിഞ്ഞു",
  resultOut: "ഫലം വന്നു",
  pointsFor: (a, b, c) => `ആദ്യ മൂന്ന് സ്ഥാനങ്ങൾക്ക് ${a}, ${b}, ${c} പോയിന്റ്.`,
  pointsForGroup: (a, b, c) => `${a}, ${b}, ${c} പോയിന്റ് ഡിപ്പാർട്ട്മെന്റിന്.`,
  enteredTitle: "പങ്കെടുക്കുന്നവർ",
  alsoTookPart: "പങ്കെടുത്ത മറ്റുള്ളവർ",
  didNotTakePart: "പങ്കെടുക്കാത്തവർ",
  nobodyEntered: "ആരും പേര് നൽകിയിട്ടില്ല",
  nobodyEnteredHelp: "പേര് നൽകുന്നവരെ ഇവിടെ കാണാം.",
  record: "റെക്കോർഡ്",

  mostPoints: "കൂടുതൽ പോയിന്റ്",
  peopleCount: (count) => `${count} പേർ`,
  all: "എല്ലാം",
  noPeople: "ആരെയും കണ്ടെത്തിയില്ല",
  noPeopleHelp: "അക്ഷരത്തെറ്റുണ്ടോ എന്ന് നോക്കുക, അല്ലെങ്കിൽ ചെസ്റ്റ് നമ്പർ ഉപയോഗിക്കുക.",
  batch: (batch) => `${batch} ബാച്ച്`,
  points: "പോയിന്റ്",
  firstPlaces: "ഒന്നാം സ്ഥാനം",
  secondPlaces: "രണ്ടാം സ്ഥാനം",
  thirdPlaces: "മൂന്നാം സ്ഥാനം",
  enteredShort: "പേര് നൽകി",
  tookPart: "പങ്കെടുത്തു",
  absent: "പങ്കെടുത്തില്ല",
  forTeam: "ടീമിന്",
  noEntries: "ഒരു ഇനത്തിലും പേര് നൽകിയിട്ടില്ല",
  getCertificates: "സർട്ടിഫിക്കറ്റ് നേടുക",

  certTitle: "നിങ്ങളുടെ സർട്ടിഫിക്കറ്റുകൾ",
  certHelp: "ഈ മേളയിൽ ധരിച്ച ചെസ്റ്റ് നമ്പർ നൽകുക.",
  chestNumber: "ചെസ്റ്റ് നമ്പർ",
  find: "കണ്ടെത്തുക",
  changeNumber: "നമ്പർ മാറ്റുക",
  certNotFound: (no) =>
    `ഈ മേളയിൽ ${no} എന്ന നമ്പർ ആർക്കുമില്ല. നമ്പർ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.`,
  ready: "ഡൗൺലോഡ് ചെയ്യാം",
  noCerts: "സർട്ടിഫിക്കറ്റുകൾ ആയിട്ടില്ല",
  noCertsHelp: "നിങ്ങൾ പങ്കെടുത്ത ഇനം കഴിയുമ്പോൾ ഇവിടെ കാണാം.",
  placeCert: { first: "ഒന്നാം സ്ഥാനം", second: "രണ്ടാം സ്ഥാനം", third: "മൂന്നാം സ്ഥാനം", participation: "പങ്കാളിത്തം" },
  preparing: "തയ്യാറാക്കുന്നു",
  certFailed: "സർട്ടിഫിക്കറ്റ് തയ്യാറാക്കാനായില്ല. അൽപ്പം കഴിഞ്ഞ് ശ്രമിക്കുക.",
  certNote: "സർട്ടിഫിക്കറ്റിലെ QR കോഡ് സ്കാൻ ചെയ്താൽ അത് യഥാർത്ഥമാണെന്ന് ഉറപ്പാക്കാം.",
  verifyTitle: "ഈ സർട്ടിഫിക്കറ്റ് യഥാർത്ഥമാണ്",
  verifyBody: (issuer) => `നൽകിയത്: ${issuer}.`,
  verifyIssued: (date) => `നൽകിയ തീയതി: ${date}`,
  verifyMissing: "ഇങ്ങനെയൊരു സർട്ടിഫിക്കറ്റ് ഇല്ല",
  verifyMissingHelp: "ഇത് ഇവിടെ നിന്ന് നൽകിയതല്ല, അല്ലെങ്കിൽ ഫലം മാറിയതിനാൽ പിൻവലിച്ചു.",
  organizer: "GPTC പെരിന്തൽമണ്ണ",

  noTimes: "സമയം നിശ്ചയിച്ചിട്ടില്ല",
  noTimesHelp: "സമയം നിശ്ചയിക്കുമ്പോൾ ഇവിടെ കാണാം.",
  timeNotSet: "സമയം നിശ്ചയിക്കാത്തവ",
  morning: "രാവിലെ",
  afternoon: "ഉച്ചയ്ക്ക് ശേഷം",
  dayLabel: (day) => `ദിവസം ${day}`,
  remind: "ഓർമ്മിപ്പിക്കുക",
  reminding: "ഓർമ്മിപ്പിക്കും",
  follow: "അറിയിപ്പ് വേണം",
  following: "അറിയിപ്പ് ഓണാണ്",
  alertsTitle: "ഡിപ്പാർട്ട്മെന്റിന്റെ അറിയിപ്പുകൾ",
  alertsHelp: "ഓരോ സ്ഥാനം നേടുമ്പോഴും ഞങ്ങൾ അറിയിക്കാം.",
  alertsDenied:
    "അറിയിപ്പുകൾ തടഞ്ഞിരിക്കുന്നു. ബ്രൗസർ സെറ്റിങ്സിൽ ഈ സൈറ്റിന് അനുവാദം നൽകുക.",
  alertsIos:
    "iPhone-ൽ ആദ്യം ഈ സൈറ്റ് ഹോം സ്ക്രീനിൽ ചേർക്കുക: Share അമർത്തി Add to Home Screen തിരഞ്ഞെടുക്കുക. അവിടെ നിന്ന് തുറന്ന് വീണ്ടും ശ്രമിക്കുക.",
  alertsUnsupported: "ഈ ബ്രൗസറിൽ അറിയിപ്പുകൾ ലഭിക്കില്ല.",
  alertsFailed: "അറിയിപ്പ് മാറ്റാനായില്ല. വീണ്ടും ശ്രമിക്കുക.",

  share: "പങ്കിടുക",
  shareResult: "ഈ ഫലം പങ്കിടുക",
  saveImage: "ചിത്രം സേവ് ചെയ്യുക",
  shareFailed: "ചിത്രം തയ്യാറാക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.",
  cardPlace: { first: "ഒന്നാം സ്ഥാനം", second: "രണ്ടാം സ്ഥാനം", third: "മൂന്നാം സ്ഥാനം" },
  cardAlt: (name, program) => `${name}, ${program}`,
  forDepartment: (points, name) => `${name} +${points}`,

  recordsTitle: "റെക്കോർഡുകൾ",
  championsTitle: "ജേതാക്കൾ",
  noRecords: "റെക്കോർഡുകളില്ല",
  noRecordsHelp: "ഫലത്തോടൊപ്പം സമയമോ ദൂരമോ ചേർക്കുമ്പോൾ ഇവിടെ കാണാം.",
  noChampions: "സമാപിച്ച മേളകളില്ല",
};

const STORAGE_KEY = "sports-web-language";

const LanguageContext = createContext<{
  language: Language;
  t: Strings;
  toggle: () => void;
} | null>(null);

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguage] = useState<Language>(() =>
    localStorage.getItem(STORAGE_KEY) === "ml" ? "ml" : "en"
  );
  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem(STORAGE_KEY, language);
  }, [language]);

  const value = useMemo(
    () => ({
      language,
      t: language === "ml" ? ml : en,
      toggle: () => setLanguage((now) => (now === "ml" ? "en" : "ml")),
    }),
    [language]
  );
  return <LanguageContext value={value}>{children}</LanguageContext>;
};

export const useLanguage = () => {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage needs a LanguageProvider");
  return value;
};
