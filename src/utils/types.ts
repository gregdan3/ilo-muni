import {
  FUNCS,
  STYLES,
  SMOOTHERS,
  LENGTHS,
  SMOOTHINGS,
  FIELDS,
  ATTRIBUTES,
  UNIT_TIMES,
} from "@utils/constants";
import type { QueryError } from "@utils/errors";
import { FORMATTERS } from "@utils/ui";

export type Validator<T> = (value: string | null) => T | null;

export const createEnumValidator =
  <T extends string>(allowed: readonly T[]) =>
  (value: string | null): T | null => {
    if (value === null) return null;
    if ((allowed as readonly string[]).includes(value)) {
      return value as T;
    }
    return null;
  };

export const createEnumListValidator =
  <T extends string>(allowed: readonly T[]) =>
  (value: string | null): T[] | null => {
    if (value === null) return null;

    const members = value.split(",");

    if (
      members.every((member) => (allowed as readonly string[]).includes(member))
    ) {
      return members as T[];
    }

    return null;
  };

export type Stringable = string | number | boolean | bigint | symbol;
export type Operator = "+" | "-" | "/";

export type Length = (typeof LENGTHS)[number];
export type Attribute = keyof typeof ATTRIBUTES;
export type AttributeId = (typeof ATTRIBUTES)[Attribute];
export type Formatter = keyof typeof FORMATTERS;
export type FormatterFn = (typeof FORMATTERS)[Formatter];
export type Func = keyof typeof FUNCS;
export type Style = keyof typeof STYLES;
export type Scale = Func;
export type FuncData = (typeof FUNCS)[Func];
export type LengthParam = (typeof LENGTHS)[number];
export type Smoother = keyof typeof SMOOTHERS;
export type Smoothing = (typeof SMOOTHINGS)[number];
export type UnitTime = keyof typeof UNIT_TIMES;

export type Axis = "linear" | "logarithmic";
export type Field = keyof typeof FIELDS;

export interface Rank {
  term: string;
  hits: number;
  authors: number;
}

// "row" of the db
export interface Row {
  day: number; // timestamp representing a date
  hits: number;
  authors: number;
  hpa: number;
}

// searchable term after split by operator and stripped of whitespace
export interface Term {
  raw: string; // the user's given input for the term
  repr: string; // the way we will print the input on the legend

  text: string; // a single term, no operators or annotations
  len: Length; // how many words are in the term
  attr: Attribute; // what context to search the term in
  attrId: AttributeId; // same but as id
  operator: Operator | null; // how the current term connects to surrounding terms
  openParens: number; // # of '(' before term
  closeParens: number; // # of ')' after term
  hasWildcard: boolean; // whether a single * exists in raw
  isConstant: boolean; // whether this term is a number
  constantValue?: number; // value of constant if provided
  isTotals?: boolean; // whether this term is the TOTALS keyword

  errors: QueryError[];
  data: Row[];
}

// searches after split by , and stripped of whitespace
export interface Query {
  raw: string; // unaltered user input, per term
  repr: string; // to be printed later

  terms: Term[];
  errors: QueryError[]; // if len(error) is >= 1, only `raw` may have a value
  data: Row[];
}

export interface Params {
  query: string;
  funcs: Func[];
  styles: Style[];
  field: Field;
  smoother?: Smoother;
  smoothing?: number;
  start: number;
  end: number;
  unit: UnitTime;
}
