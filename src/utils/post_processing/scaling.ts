import type { Field, Row, Params } from "@utils/types.ts";

type ScalerFn = (rows: Row[], totals: Row[], key: Field) => Row[];
const absoluteScale: ScalerFn = (
  rows: Row[],
  totals: Row[],
  key: Field,
): Row[] => rows;

const relativeScale: ScalerFn = (
  rows: Row[],
  totals: Row[],
  key: Field,
): Row[] =>
  rows.map((row: Row, i: number): Row => {
    const total = totals[i][key];
    const percentage = total > 0 ? row[key] / total : 0;

    return {
      ...row,
      [key]: percentage,
    };
  });

const normalizedScale: ScalerFn = (
  rows: Row[],
  totals: Row[],
  key: Field,
): Row[] => {
  const min = Math.min(...rows.map((row: Row) => row[key]));
  const max = Math.max(...rows.map((row: Row) => row[key]));

  if (min === max) {
    return rows.map((row: Row): Row => ({ ...row, [key]: 0 }));
  }

  return rows.map((row: Row): Row => ({
    ...row,
    [key]: (row[key] - min) / (max - min),
  }));
};

const normalizedRelativeScale: ScalerFn = (
  rows: Row[],
  totals: Row[],
  key: Field,
): Row[] => normalizedScale(relativeScale(rows, totals, key), totals, key);

const normalizedCumulativeScale: ScalerFn = (rows, totals, key) =>
  normalizedScale(cumulativeScale(rows, totals, key), totals, key);

const cumulativeScale: ScalerFn = (
  rows: Row[],
  totals: Row[],
  key: Field,
): Row[] => {
  let cumSum = 0;

  return rows.map((row: Row): Row => {
    cumSum += row[key];

    return {
      ...row,
      [key]: cumSum,
    };
  });
};

const relativeCumulativeScale: ScalerFn = (
  rows: Row[],
  totals: Row[],
  key: Field,
): Row[] =>
  relativeScale(
    cumulativeScale(rows, totals, key),
    cumulativeScale(totals, totals, key),
    key,
  );

const normalizedRelativeCumulativeScale: ScalerFn = (
  rows: Row[],
  totals: Row[],
  key: Field,
): Row[] =>
  normalizedScale(relativeCumulativeScale(rows, totals, key), totals, key);

export const scalingFunctions: { [key: string]: ScalerFn } = {
  "": absoluteScale,
  rel: relativeScale,
  cml: cumulativeScale,
  norm: normalizedScale,
  "rel,cml": relativeCumulativeScale,
  "rel,norm": normalizedRelativeScale,
  "cml,norm": normalizedCumulativeScale,
  "rel,cml,norm": normalizedRelativeCumulativeScale,
};

export function getScalingFunction(params: Params): ScalerFn {
  const items = params.funcs.filter((i) => i !== "log");
  const key = items.join(",");
  return scalingFunctions[key];
}
