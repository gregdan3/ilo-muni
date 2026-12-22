import { makeAugust } from "@utils/other";
import { SERIES_QUERY, TOTAL_QUERY } from "@utils/queries";
import type { Params } from "@utils/types";

export const MAX_LABEL_LEN = 33;
export const BASE_URL = "";
export const DB_URL_PREFIX = `${BASE_URL}/db/tp.`;
export const TOTALS_KEYWORD = "TOTALS";

// these consts are just to build the important regexes
const ucsurRanges = "\u{F1900}-\u{F1977}\u{F1978}-\u{F1988}\u{F19A0}-\u{F19A3}";
const symTokens = "+\\-/()"; // these can be separated without space

export const TOKEN_DELIMS_RE = new RegExp(
  `\\s+|([${ucsurRanges}${symTokens}])`,
  "u",
);
// split query
export const TERM_DELIMS_RE = new RegExp(`(?=[${symTokens}])`, "u");
export const TOKEN_RE = new RegExp(`^([a-zA-Z0-9*.]+|[${ucsurRanges}])$`, "u");
export const TERM_RE = new RegExp(
  `^(?:[a-zA-Z0-9* ${ucsurRanges}]+(?:_(ALL|START|END|FULL|LONG)|_[0-9])?|\\d+(?:\\.\\d+)?)$`,
  "u",
);
export const UCSUR_RE = new RegExp(`^[${ucsurRanges}]$`, "u");

// TODO: fetch from db at init? would make it not so much a constant
export const EARLIEST_YEAR = 2001;
export const LATEST_YEAR = 2025;

export const EARLIEST_TIMESTAMP = makeAugust(EARLIEST_YEAR).getTime() / 1000;
export const LATEST_TIMESTAMP = makeAugust(LATEST_YEAR).getTime() / 1000;

export const VALID_TIMESTAMPS = new Set<number>(
  Array.from(
    { length: LATEST_YEAR - EARLIEST_YEAR + 1 },
    (_, i) => makeAugust(EARLIEST_YEAR + i).getTime() / 1000,
  ),
);

export const defaultSmoother = "gauss";
export const defaultSmoothing = 2;
export const defaultField = "hits";
export const defaultUnit = "month";
export const defaultYear = 2016;
export const defaultStart = makeAugust(defaultYear).getTime() / 1000;
export const defaultEnd = LATEST_TIMESTAMP;
export const defaultFuncs = ["rel"];
export const defaultStyles = [];

export const defaults = {
  field: defaultField,
  smoother: defaultSmoother,
  smoothing: defaultSmoothing,
  start: defaultStart,
  end: defaultEnd,
  unit: defaultUnit,
  styles: defaultStyles,
};

export const LENGTHS = [1, 2, 3, 4, 5, 6];
export const SMOOTHINGS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50];

export const ATTRIBUTES = {
  "": 0,
  ALL: 0,
  START: 1, // start of sentence
  END: 2, // end of sentence
  FULL: 3, // both start and end of sentence
  LONG: 4, // sentence with >= 4 words
  SHORT: 5, // sentence with < 4 words
  INNER: 6, // neither start nor end of sentence
};

const tablename = "TABLENAME";

export const UNIT_TIMES = {
  month: {
    dataQuery: SERIES_QUERY.replace(tablename, "monthly"),
    totalQuery: TOTAL_QUERY.replace(tablename, "total_monthly"),
    smoothable: true,
    label: "monthly",
    icon: "mingcute:calendar-month-line",
    category: "period",
  },
  year: {
    dataQuery: SERIES_QUERY.replace(tablename, "yearly"),
    totalQuery: TOTAL_QUERY.replace(tablename, "total_yearly"),
    smoothable: false,
    label: "yearly",
    icon: "mingcute:world-2-line",
    category: "period",
  },
};

export const FIELDS = {
  hits: {
    label: "Hits",
    icon: "mingcute:book-open-text-line",

    sums: true,
  },
  authors: { label: "Authors", icon: "mingcute:user-1-line", sums: false },
  hpa: {
    label: "Hits/Authors",
    icon: "mingcute:divide-line",
    sums: false,
    advanced: true,
  },
};

export type SampleSearch = string | Partial<Params>;

// TOOD: better scheme.
// i'd like these to be independently randomizable
// so you can try a bunch of different views over the same data
// or try a bunch of different queries with the same view
export const SAMPLE_PARAMETERS: Partial<Params>[] = [
  // { funcs: [], styles: [] },
  // { funcs: ["rel"], styles: [] },
  // { funcs: ["cml"], styles: [] },
  // { funcs: ["log"], styles: [] },
  // { funcs: [], styles: ["stack", "area"] },
  // { funcs: ["rel"], styles: ["stack", "area"] },
  // { funcs: ["cml"], styles: ["stack", "area"] },
  // { funcs: ["log"], styles: ["stack", "area"] },
  // { field: "authors" },
];

export const SAMPLE_SEARCHES: SampleSearch[] = [
  "(laso + loje + jelo) / 3",
  "a a a_full, musi_full",
  "ale, ali, ale + ali",
  "anpa, noka",
  "ante e toki, ante toki e, ante toki - ante toki e",
  "epanja, kanse, tosi",
  "inli - toki inli, epanja - toki epanja",
  "isipin, toki insa",
  "jan ale o, sina ale o, ijo ale o",
  "jan kekan, mun kekan",
  "jan poka, jan olin, jan unpa",
  "kama pona, kama sona",
  "kasi, soko",
  "ken suli la, ken mute la",
  "kepeken ilo, kepeken e ilo",
  "kepeken ilo, kepeken nasin",
  "kepeken nasin seme, kepeken seme",
  "kepeken toki pona, e toki pona, lon toki pona",
  "kili, kasi",
  "kin la, poka la, sama la",
  "kipisi e, tu e",
  "kolona, ukawina",
  "kon jaki, telo jaki",
  "ku, kijetesantakalu, epiku, misikeke",
  "lape mute, lape suli",
  "laso, loje, walo, jelo, pimeja",
  "lawa, sewi",
  "lete wawa, seli wawa",
  "li seme, e seme, la seme",
  "li taso, li wan taso",
  "li, e, la, pi",
  "li, mi",
  "linluwi, ilo siko",
  "lipu tenpo, lipu kule, lipu monsuta",
  "lon e, kama e",
  "lon seme, ma seme",
  "lukin, oko, lukin + oko",
  "ma losi, ma lusi",
  "ma mesiko, ma mekiko",
  "ma pasila, ma pasiju",
  "meli, mije, tonsi",
  "mi la_start, pilin mi la_start",
  "mi li_start, sina li_start",
  "mi musi e musi manka, mi musi manka",
  "mi mute, sina mute, ona mute",
  "mi ni, mi pali e ni",
  "mi tan_start, mi kama tan_start",
  "mi tu, mi en sina, sina en mi",
  "mi tu, sina tu, ona tu",
  "mi wan, mi mute, mi ale",
  "mi, ni, sina, ona",
  "mije e, meli e, tonsi e",
  "moku e ijo, moku e moku",
  "moku e moku, moku e telo",
  "monsuta, leko, lanpan, soko, kipisi",
  "mu, kalama",
  "mute, wawa, sewi",
  "nasin nanpa pona, mute ale mute",
  "ni kin li, sona kiwen",
  "ni li tan ni, tan li ni",
  "ni mute, mute ni",
  "nimi ale pona, lipu linku",
  "noka, anpa",
  "noka, luka",
  "o ni, o pali e ni",
  "o pilin pona, o pilin ike ala",
  "pana sona, pana e sona, pana sona e - pana sona",
  "pi mute ala, pi mute lili",
  "pi toki pona, li toki pona",
  "pilin pona, pilin ike",
  "pimeja, walo / 0.5, suno / 2",
  "pona mute, pona a",
  "pona, ike",
  "pu, ku, su",
  "san, san - kekan san",
  "selo, sijelo",
  "seme li, seme e, seme la",
  "sewi, anpa",
  "sewi, lawa",
  "sin, namako",
  "sina pona, pona tawa sina, pona o tawa sina",
  "sina seme, sina pilin seme, sina pali e seme",
  "sina seme_full, sina pilin seme_full, sina pali e seme_full",
  "sina wan, sina mute, sina ale",
  "sinpin, monsi",
  "sitelen, pona, sitelen pona",
  "sona e toki, toki e toki, sona toki, toki sona",
  "sona mute, sona suli",
  "sona pona, sona wawa",
  "sonja, jan sonja",
  "soweli, waso, kala, akesi, pipi",
  "suli e, mute e",
  "suli mute, suli a",
  "suno pi toki pona",
  "supa lape, supa - supa lape",
  "tan ni la, tan ni - tan ni la, ni la - tan ni la",
  "tan ni, tawa ni",
  "taso_start, anu seme_end",
  "tawa lukin, tawa kute, tawa pilin",
  "tawa, lon, tan, sama, kepeken",
  "tenpo ante, tenpo sama",
  "tenpo kama, tenpo pini",
  "tenpo lete, tenpo seli",
  "tenpo monsuta",
  "tenpo mute, tenpo suli",
  "tenpo ni, tenpo lon",
  "tenpo pana, tenpo santa, tenpo sike sin",
  "tenpo pini, tenpo kama",
  "tenpo suli, tenpo lili",
  "tenpo suno, tenpo pimeja",
  "tenpo wan la, tenpo suno wan la",
  "tenpo weka, tenpo pini",
  "tenpo weka, tenpo poka",
  "toki epanja, ma epanja",
  "toki inli, ma inli",
  "toki kanse, ma kanse",
  "toki sonko, ma sonko",
  "toki tosi, ma tosi",
  "toki, pona, toki pona",
  "toki, toki_long",
  "toki_full, mu_full",
  "toki_inner, pona_inner",
  "tomo tawa, ilo tawa",
  "wan ale, luka ale, tu ale",
  "wan, tu",
  "wawa a, wawa mute, wawa sewi",
  "wawa_full, a_full",
  "wawa_full, pona_full",
  "wawa_full, wawa_start - wawa_full, wawa_end - wawa_full",
  "wawa_short, wawa_full",
  "weka e sona, weka sona e ni, weka sona - weka sona e ni",
  "weka e sona, weka sona",
  // "o luka e kasi",
];

export const FUNCS = {
  abs: {
    label: "Absolute",
    smoothable: false,
    sums: false,
    axis: "linear",
    axisNums: "int",
    tooltipNums: "raw",
    hidden: true,
  },
  rel: {
    label: "Relative",
    icon: "mingcute:percentage-line",
    smoothable: true,
    sums: false,
    axisNums: "percent", // 2 significant digits
    tooltipNums: "longPercent", // 5 significant digits
  },
  cml: {
    label: "Cumulative",
    icon: "mingcute:formula-line",
    smoothable: false,
    sums: true,
  },
  log: {
    label: "Logarithmic",
    axis: "logarithmic",
    icon: "mingcute:ease-out-line",
    // advanced: true,
  },
  norm: {
    label: "Normalized",
    icon: "mingcute:equal-line",
    advanced: true,
    smoothable: true,
    sums: false,
    axisNums: "raw",
    tooltipNums: "longRaw",
  },
} as const;

export const STYLES = {
  line: {
    label: "Line",
    icon: "mingcute:chart-spline-line",
    hidden: true,
    fill: false,
  },
  area: {
    label: "Area",
    icon: "mingcute:chart-area-line",
    // advanced: true,
    fill: "origin",
  },
  stack: {
    label: "Stack",
    sums: true,
    // advanced: true,
    fill: "-1",
  },
} as const;

// weird workaround
// i previously had independently selectable styles, but decided against it
// this version collapses the 2x2 into the more important and exclusive options
export const STYLE_OPTIONS = {
  line: { label: "Line", icon: "mingcute:chart-line-line" },
  stack: { label: "Stack", icon: "mingcute:chart-area-fill" },
};

export const SMOOTHERS = {
  cwin: { label: "Window Avg", category: "recommended" },
  gauss: { label: "Gaussian", category: "recommended" },
  exp: { label: "Exponential", category: "weird" },
  med: { label: "Median", category: "weird" },
  tri: { label: "Triangular", category: "weird" },
};
