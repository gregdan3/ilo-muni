import { createDbWorker } from "sql.js-httpvfs";
import type { WorkerHttpvfs } from "sql.js-httpvfs";
import {
  BASE_URL,
  DB_URL_PREFIX,
  LATEST_TIMESTAMP,
  EARLIEST_TIMESTAMP,
  UNIT_TIMES,
  FIELDS,
  defaultSmoother,
} from "@utils/constants";
import type {
  Length,
  Term,
  Query,
  Row,
  Params,
  AttributeId,
  Stringable,
} from "@utils/types";
import { anyNameCase } from "@utils/other";
import { hasError, queryRepr } from "@utils/input";
import { getScalingFunction } from "@utils/post_processing/scaling";
import { smootherFunctions } from "@utils/post_processing/smoothing";
import { consoleLogAsync } from "@utils/debug";
import { makeError } from "@utils/errors";
import { WILDCARD_QUERY } from "@utils/queries";
import { areFuncsSmoothable, doFuncsSum } from "@utils/ui";

let workerPromise: Promise<WorkerHttpvfs> | null = null;

export async function initDB(dbUrlPrefix: string): Promise<WorkerHttpvfs> {
  const worker = await createDbWorker(
    [
      {
        from: "inline",
        config: {
          serverMode: "chunked",
          requestChunkSize: 1024,
          databaseLengthBytes: 851628032,
          serverChunkSize: 26214400,
          urlPrefix: dbUrlPrefix,
          suffixLength: 3,
        },
      },
    ],
    `${BASE_URL}/ext/sqlite.worker.js`,
    `${BASE_URL}/ext/sql-wasm.wasm`,
  );
  return worker;
}

export async function queryDb(
  query: string,
  params: Stringable[],
): Promise<any[]> {
  if (!workerPromise) {
    workerPromise = initDB(DB_URL_PREFIX);
  }
  const worker = await workerPromise;
  await consoleLogAsync(query, params);
  const result = await worker.db.query(query, params);
  await consoleLogAsync("Query result", result);
  return result;
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const timezoneOffset = new Date().getTimezoneOffset() * 60 * 1000;

function localizeTimestamp(timestamp: number): number {
  return timestamp * 1000 + DAY_IN_MS;
}

function evaluateExpression(tokens: (number | string)[]): number {
  const values: number[] = [];
  const operators: string[] = [];

  const precedence = (op: string) => {
    if (op === "/") return 2;
    if (op === "+" || op === "-") return 1;
    return 0;
  };

  const applyOp = () => {
    if (values.length < 2 || operators.length === 0) return;
    const b = values.pop()!;
    const a = values.pop()!;
    const op = operators.pop()!;
    if (op === "+") values.push(a + b);
    else if (op === "-") values.push(a - b);
    else if (op === "/") values.push(b === 0 ? 0 : a / b);
  };

  for (const token of tokens) {
    if (typeof token === "number") {
      values.push(token);
    } else if (token === "(") {
      operators.push(token);
    } else if (token === ")") {
      while (operators.length > 0 && operators[operators.length - 1] !== "(") {
        applyOp();
      }
      operators.pop(); // Pop '('
    } else if (token === "+" || token === "-" || token === "/") {
      while (
        operators.length > 0 &&
        precedence(operators[operators.length - 1]) >= precedence(token)
      ) {
        applyOp();
      }
      operators.push(token);
    }
  }

  while (operators.length > 0) {
    applyOp();
  }

  const finalVal = values.length > 0 ? values[0] : 0;
  return Number.isFinite(finalVal) ? finalVal : 0;
}

function sumTerms(query: Query, params: Params) {
  const terms = query.terms;
  const nonEmpty = terms.filter((t) => t.data.length > 0);
  if (nonEmpty.length === 0) {
    query.data = [];
    return;
  }

  const expectedLen = nonEmpty[0].data.length;
  const validTerms = nonEmpty.filter(
    (t) => t.data!.length === expectedLen && !hasError(t),
  );

  if (validTerms.length === 0) {
    query.data = [];
    return;
  }

  if (
    validTerms.length === 1 &&
    validTerms[0].openParens === 0 &&
    validTerms[0].closeParens === 0 &&
    !validTerms[0].isConstant
  ) {
    query.data = validTerms[0].data;
    return;
  }

  const result: Row[] = [];

  for (let i = 0; i < expectedLen; i++) {
    const day = validTerms[0].data[i].day;
    const tokens: (number | string)[] = [];

    for (let tIdx = 0; tIdx < validTerms.length; tIdx++) {
      const term = validTerms[tIdx];
      const hitsVal = term.isConstant
        ? (term.constantValue ?? 0)
        : (term.data[i]?.hits ?? 0);

      if (tIdx > 0 && term.operator) {
        tokens.push(term.operator);
      } else if (tIdx === 0 && term.operator === "-") {
        // minus at start of query
        tokens.push(0);
        tokens.push("-");
      }

      for (let p = 0; p < (term.openParens || 0); p++) {
        tokens.push("(");
      }

      tokens.push(hitsVal);

      for (let p = 0; p < (term.closeParens || 0); p++) {
        tokens.push(")");
      }
    }

    const totalHits = evaluateExpression(tokens);
    result.push({ day, hits: totalHits, authors: NaN, hpa: NaN });
  }

  if (!doFuncsSum(params.funcs) && !FIELDS[params.field]?.sums) {
    query.errors.push(makeError("NoSetMath", {}));
  }

  query.data = result;
}

async function resolveTerm(term: Term, params: Params) {
  if (term.isTotals) {
    term.data = await fetchTotals(term.len, term.attrId, params);
    return;
  }

  const totals = await fetchTotals(1, 0, params);

  if (term.isConstant) {
    const val = term.constantValue ?? 0;
    term.data = totals.map((t) => ({
      day: t.day,
      hits: val,
      authors: val,
      hpa: val,
    }));
    return;
  }

  let resp = await queryDb(UNIT_TIMES[params.unit].dataQuery, [
    term.text,
    term.attrId,
    params.start,
    params.end,
  ]);

  if (resp.length === 0 && anyNameCase(term.text)) {
    const lowerText = term.text.toLowerCase();
    term.errors.push(
      makeError("CapitalizedFallback", {
        term: term.repr,
        fallback: lowerText,
      }),
    );
    term.repr = term.repr.replace(term.text, lowerText);
    term.text = lowerText;

    resp = await queryDb(UNIT_TIMES[params.unit].dataQuery, [
      lowerText,
      term.attrId,
      params.start,
      params.end,
    ]);
  }

  if (resp.length === 0) {
    const error = makeError("NoResultsTerm", { term: term.repr });
    term.errors.push(error);
    term.data = [];
    return;
  }

  resp = resp.map((row: Row): Row => ({
    day: localizeTimestamp(row.day),
    hits: row.hits,
    authors: row.authors,
    hpa: row.authors ? row.hits / row.authors : 0,
  }));

  const result: Row[] = [];
  let iResult = 0;
  let iCompare = 0;

  // may be missing some periods - insert them
  while (iCompare < totals.length) {
    const comparisonDay = totals[iCompare].day;

    if (iResult < resp.length) {
      const resultDay = resp[iResult].day;

      if (resultDay < comparisonDay) {
        iResult++;
      } else if (resultDay > comparisonDay) {
        result.push({ day: comparisonDay, hits: 0, authors: 0, hpa: 0 });
        iCompare++;
      } else {
        result.push(resp[iResult]);
        iResult++;
        iCompare++;
      }
    } else {
      result.push({ day: comparisonDay, hits: 0, authors: 0, hpa: 0 });
      iCompare++;
    }
  }

  term.data = result;
}

export async function resolveQuery(query: Query, params: Params) {
  if (params.start < EARLIEST_TIMESTAMP) {
    params.start = EARLIEST_TIMESTAMP;
  }
  if (params.end > LATEST_TIMESTAMP) {
    params.end = LATEST_TIMESTAMP;
  }

  if (hasError(query)) {
    return;
  }

  const termDataPromises = query.terms.map(async (term: Term) => {
    await resolveTerm(term, params);
  });
  await Promise.all(termDataPromises);

  // a few terms can get fallback searches, so rebuild query repr
  query.repr = queryRepr(query);

  sumTerms(query, params);

  const totals = await fetchTotals(1, 0, params);

  const scaleFunc = getScalingFunction(params);
  query.data = scaleFunc(query.data, totals, params.field);

  if (
    !!params.smoothing &&
    params.smoothing > 0 &&
    areFuncsSmoothable(params.funcs) &&
    UNIT_TIMES[params.unit].smoothable
  ) {
    const smootherFunction = params.smoother
      ? smootherFunctions[params.smoother]
      : smootherFunctions[defaultSmoother];
    query.data = smootherFunction(query.data, params.smoothing, params.field);
  }
}

async function fetchTotals(
  termLen: Length,
  attrId: AttributeId,
  params: Params,
): Promise<Row[]> {
  let result = await queryDb(UNIT_TIMES[params.unit].totalQuery, [
    termLen,
    attrId,
    params.start,
    params.end,
  ]);
  result = result.map((row: Row): Row => ({
    day: localizeTimestamp(row.day),
    hits: row.hits,
    authors: row.authors,
    hpa: row.authors ? row.hits / row.authors : 0,
  }));
  return result as Row[];
}

export async function fetchTopTerms(term: Term): Promise<string[]> {
  const result = await queryDb(WILDCARD_QUERY, [
    term.len,
    term.attrId,
    term.text,
  ]);
  return result.map((term: { term: string }) => term.term);
}
