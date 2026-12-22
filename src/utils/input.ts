import {
  TERM_RE,
  TOKEN_DELIMS_RE,
  ATTRIBUTES,
  TOTALS_KEYWORD,
} from "@utils/constants";
import { fetchTopTerms } from "@utils/sqlite";
import type { Operator, Term, Query, Attribute } from "@utils/types";
import { makeError } from "@utils/errors";
import type { QueryError } from "@utils/errors";

export function splitOnDelim(input: string, delimiter: string): string[] {
  return input
    .split(delimiter)
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

export function termRepr(term: Term): string;
export function termRepr(text: string, attr: string): string;
export function termRepr(term: Term | string, attr?: string): string {
  const text = typeof term === "string" ? term : term.text;
  const attribute = typeof term === "string" ? attr : term.attr;
  return attribute ? `${text}_${attribute}` : text;
}

export function queryRepr(query: Query): string;
export function queryRepr(terms: Term[]): string;
export function queryRepr(arg: Query | Term[]): string {
  const terms = Array.isArray(arg) ? arg : arg.terms;
  return terms
    .map((term) => {
      const opStr = term.operator ? term.operator + " " : "";
      const openStr = "(".repeat(term.openParens || 0);
      const closeStr = ")".repeat(term.closeParens || 0);
      return `${opStr}${openStr}${term.repr}${closeStr}`;
    })
    .join(" ");
}

export function markDupeQueries(queries: Query[]) {
  const seen = new Set<string>();
  let error: QueryError;
  queries.map((query) => {
    if (seen.has(query.repr) && !hasError(query)) {
      error = makeError("DuplicateQuery", {});
      query.errors.push(error);
    } else {
      seen.add(query.repr);
    }
  });
}

async function expandWildcardQuery(query: Query): Promise<Query[]> {
  // returns expanded queries, or original query if error
  const wildcardTerms = query.terms.filter((term) => term.hasWildcard);
  let error: QueryError;

  if (wildcardTerms.length > 1) {
    error = makeError("MultiTermWildcard", {});
    query.errors.push(error);
    return [query];
  }

  const wildcardTerm = wildcardTerms[0];
  const topTerms = await fetchTopTerms(wildcardTerm);
  if (topTerms.length === 0) {
    error = makeError("NoResultsWildcard", { wildcard: wildcardTerm.repr });
    query.errors.push(error);
    return [query];
  }

  return topTerms.map((topTerm): Query => {
    const newQuery = {
      ...query,
      errors: query.errors.map((e) => copyErr(e)),
      terms: query.terms.map((term) =>
        term === wildcardTerm
          ? {
              ...term,
              text: topTerm,
              repr: termRepr(topTerm, term.attr),
              errors: query.errors.map((e) => copyErr(e)),
            }
          : term,
      ),
    };
    newQuery.repr = queryRepr(newQuery);
    return newQuery;
  });
}

function parseTerms(queryStr: string): Term[] {
  const tokens = queryStr
    .split(TOKEN_DELIMS_RE)
    .map((token) => token?.trim())
    .filter((token) => token !== undefined && token.length > 0);

  const terms: Term[] = [];
  let currentOperator: Operator | null = null;
  let currentOpenParens = 0;
  let currentTokens: string[] = [];
  let errors: QueryError[] = [];

  let openParenCount = 0;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    if (token === "(") {
      if (currentTokens.length > 0) {
        // spare/mismatched paren
        const error = makeError("InvalidToken", { token }, i);
        errors.push(error);
      } else {
        currentOpenParens++;
        openParenCount++;
      }
      continue;
    }

    if (token === "+" || token === "-" || token === "/") {
      if (
        currentTokens.length === 0 &&
        terms.length === 0 &&
        currentOpenParens === 0
      ) {
        // leading div operator
        if (token === "/") {
          const error = makeError("InvalidToken", { token }, i);
          errors.push(error);
        } else {
          currentOperator = token as Operator;
        }
        continue;
      }
      if (currentTokens.length === 0) {
        if (currentOperator !== null) {
          const error = makeError(
            "DuplicateOperator",
            { token, operator: currentOperator },
            i,
          );
          errors.push(error);
        } else {
          currentOperator = token as Operator;
        }
        continue;
      }

      const term = buildTermFromTokens(
        currentTokens,
        currentOperator,
        currentOpenParens,
        0,
        errors,
        i,
      );
      terms.push(term);

      currentOperator = token as Operator;
      currentOpenParens = 0;
      currentTokens = [];
      errors = [];
      continue;
    }

    if (token === ")") {
      openParenCount--;
      if (openParenCount < 0) {
        const error = makeError("InvalidToken", { token }, i);
        errors.push(error);
        openParenCount = 0;
      } else if (currentTokens.length > 0) {
        const term = buildTermFromTokens(
          currentTokens,
          currentOperator,
          currentOpenParens,
          1,
          errors,
          i,
        );
        terms.push(term);

        currentOperator = null;
        currentOpenParens = 0;
        currentTokens = [];
        errors = [];
      } else if (terms.length > 0) {
        terms[terms.length - 1].closeParens++;
      }
      continue;
    }

    // remainder is a term
    currentTokens.push(token);
  }

  if (currentTokens.length > 0) {
    const term = buildTermFromTokens(
      currentTokens,
      currentOperator,
      currentOpenParens,
      0,
      errors,
      tokens.length - 1,
    );
    terms.push(term);
  }

  if (openParenCount !== 0) {
    const parenErr = makeError("InvalidToken", { token: "(" }, tokens.length);
    if (terms.length > 0) {
      terms[terms.length - 1].errors.push(parenErr);
    }
  }

  return terms;
}

function buildTermFromTokens(
  termTokens: string[],
  operator: Operator | null,
  openParens: number,
  closeParens: number,
  inheritedErrors: QueryError[],
  baseIndex: number,
): Term {
  const errors: QueryError[] = [...inheritedErrors];
  let rawAttr = "";
  let attr: Attribute = "";
  let hasWildcard = false;
  let isConstant = false;
  let constantValue: number | undefined;

  const raw = termTokens.join(" ");

  if (termTokens.length === 1 && /^\d+(?:\.\d+)?$/.test(termTokens[0])) {
    isConstant = true;
    constantValue = Number(termTokens[0]);
    return {
      raw,
      repr: raw,
      text: raw,
      len: 1,
      attr: "",
      attrId: ATTRIBUTES[""],
      operator,
      openParens,
      closeParens,
      hasWildcard: false,
      isConstant,
      constantValue,
      errors,
      data: [],
    };
  }

  const processedTokens: string[] = [];
  const tokensLen = termTokens.length - 1;

  for (let index = 0; index <= tokensLen; index++) {
    let token = termTokens[index];

    if (token.includes("*")) {
      if (token.startsWith("*") && index === 0) {
        const error = makeError("LeadingWildcard", {}, baseIndex + index);
        errors.push(error);
      }
      hasWildcard = true;
    }

    if (token.includes("_")) {
      if (index !== tokensLen) {
        const error = makeError("EarlyAttribute", { token }, baseIndex + index);
        errors.push(error);
      }
      if (token.at(-1) === "_") {
        const error = makeError("EmptyAttribute", { token }, baseIndex + index);
        errors.push(error);
      }
      const iAttr = token.indexOf("_") + 1;
      rawAttr = token.substring(iAttr).toUpperCase();
      if (rawAttr in ATTRIBUTES) {
        attr = rawAttr as Attribute;
      } else {
        const error = makeError(
          "InvalidAttribute",
          { attr: rawAttr, token },
          baseIndex + index,
        );
        errors.push(error);
      }
      token = token.substring(0, iAttr - 1);
    }

    if (!TERM_RE.test(token)) {
      const error = makeError("InvalidToken", { token }, baseIndex + index);
      errors.push(error);
    }

    processedTokens.push(token);
  }

  const rawText = processedTokens.join(" ");
  const isTotals = rawText.toUpperCase() === TOTALS_KEYWORD;
  const text = isTotals ? TOTALS_KEYWORD : rawText;
  const len = processedTokens.length as any;
  const repr = termRepr(text, attr);
  const attrId = ATTRIBUTES[attr];

  return {
    raw,
    repr,
    text,
    len,
    attr,
    attrId,
    operator,
    openParens,
    closeParens,
    hasWildcard,
    isConstant: false,
    isTotals,
    errors,
    data: [],
  };
}

function cleanQuery(input: string): string {
  return input
    .trim()
    .split(" ")
    .map((word) =>
      /^[A-Z][^A-Z]*$/.test(word)
        ? word[0].toUpperCase() + word.slice(1).toLowerCase()
        : word.toLowerCase(),
    )
    .join(" ");
}

function parseQuery(input: string): Query {
  const raw = input;
  input = cleanQuery(input);

  const terms = parseTerms(input);
  const repr = queryRepr(terms);
  const query: Query = {
    raw,
    repr,
    terms,
    errors: [],
    data: [],
  };
  return query;
}

function parseQueries(input: string): Query[] {
  const queries: Query[] = [];

  const rawQueries = splitOnDelim(input, ",");
  for (const q of rawQueries) {
    const query = parseQuery(q);
    queries.push(query);
  }
  return queries;
}

export async function parseInput(input: string): Promise<Query[]> {
  const parsed = parseQueries(input);
  const expanded: Query[] = [];

  // if wildcards expand successfully, their originals will be thrown out
  for (const q of parsed) {
    if (hasWildcard(q) && !hasError(q)) {
      expanded.push(...(await expandWildcardQuery(q)));
    } else {
      expanded.push(q);
    }
  }

  // markDupeQueries(expanded);
  return expanded;
}

export function hasError(term: Term): boolean;
export function hasError(query: Query): boolean;
export function hasError(input: Term | Query): boolean {
  if ("terms" in input) {
    return (
      input.errors.some((e) => e.result === "error") ||
      input.terms.some((t) => t.errors.some((e) => e.result === "error"))
    );
  } else {
    return input.errors.some((e) => e.result === "error");
  }
}

export function hasWildcard(query: Query): boolean {
  return query.terms.some((t) => t.hasWildcard);
}

export function copyErr(e: QueryError): QueryError {
  return {
    message: e.message,
    result: e.result,
    ...(e.tokenIndex !== undefined && { tokenIndex: e.tokenIndex }),
  };
}
