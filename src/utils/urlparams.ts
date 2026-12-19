import {
  SMOOTHERS,
  SMOOTHINGS,
  SAMPLE_SEARCHES,
  SAMPLE_PARAMETERS,
  FIELDS,
  UNIT_TIMES,
  FUNCS,
  STYLES,
  defaultStart,
  defaultEnd,
  defaultField,
  defaultFuncs,
  defaultStyles,
  defaultSmoother,
  defaultSmoothing,
  defaultUnit,
} from "@utils/constants";
import type {
  Scale,
  Style,
  Field,
  Params,
  UnitTime,
  Smoother,
  Smoothing,
} from "@utils/types";
import { createEnumValidator, createEnumListValidator } from "@utils/types";
import { randomElem, isValidTimestamp } from "@utils/other";

const validateField = createEnumValidator(Object.keys(FIELDS));
const validateFuncs = createEnumListValidator(Object.keys(FUNCS));
const validateStyles = createEnumListValidator(Object.keys(STYLES));
const validateUnit = createEnumValidator(Object.keys(UNIT_TIMES));
const validateSmoother = createEnumValidator(Object.keys(SMOOTHERS));
const validateSmoothing = createEnumValidator(
  SMOOTHINGS.map((n) => n.toString()),
);

function mapScaleToFuncs(scale: string | null): Scale[] {
  if (!scale) return defaultFuncs as Scale[];
  switch (scale) {
    case "abs":
      return [];
    case "rel":
      return ["rel"];
    case "cmsum":
    case "cml":
      return ["cml"];
    case "cmrel":
      return ["rel", "cml"];
    case "logabs":
      return ["log"];
    case "logrel":
      return ["rel", "log"];
    case "logcm":
      return ["cml", "log"];
    case "normabs":
      return ["norm"];
    case "normrel":
      return ["rel", "norm"];
    case "normcm":
      return ["cml", "norm"];
    default:
      return defaultFuncs as Scale[];
  }
}

function parseTimestampParam(val: string | null, fallback: number): number {
  if (val === null) return fallback;
  if (isValidTimestamp(val)) {
    return Number(val);
  }
  return fallback;
}

export function getRandomSampleParams(): Partial<Params> {
  const sample = randomElem(SAMPLE_SEARCHES);
  const baseParams = typeof sample === "string" ? { query: sample } : { ...sample };
  const randomParams = randomElem(SAMPLE_PARAMETERS);

  return {
    ...baseParams,
    ...randomParams,
  };
}

export function getSearchParams(): Params {
  const url = new URLSearchParams(window.location.search);
  const sampleParams = url.has("query") ? {} : getRandomSampleParams();

  let funcs: Scale[];
  if (url.has("funcs")) {
    const rawFuncs = url.get("funcs");
    if (rawFuncs === "" || rawFuncs === null) {
      funcs = [];
    } else {
      funcs = (validateFuncs(rawFuncs) ?? defaultFuncs) as Scale[];
    }
  } else if (url.has("scale")) {
    funcs = mapScaleToFuncs(url.get("scale"));
  } else {
    funcs = (sampleParams.funcs ?? defaultFuncs) as Scale[];
  }

  let styles: Style[];
  if (url.has("styles")) {
    const rawStyles = url.get("styles");
    if (rawStyles === "" || rawStyles === null) {
      styles = [];
    } else {
      styles = (validateStyles(rawStyles) ?? defaultStyles) as Style[];
    }
  } else {
    styles = (sampleParams.styles ?? defaultStyles) as Style[];
  }

  return {
    query:
      url.get("query") ?? sampleParams.query ?? (randomElem(SAMPLE_SEARCHES) as string),
    field: (validateField(url.get("field")) ??
      sampleParams.field ??
      defaultField) as Field,
    funcs,
    styles,
    unit: (validateUnit(url.get("unit")) ??
      sampleParams.unit ??
      defaultUnit) as UnitTime,
    smoother: (validateSmoother(url.get("smoother")) ??
      sampleParams.smoother ??
      defaultSmoother) as Smoother,
    smoothing: Number(
      validateSmoothing(url.get("smoothing")) ??
        (sampleParams.smoothing ?? defaultSmoothing).toString(),
    ) as Smoothing,
    start: parseTimestampParam(
      url.get("start"),
      sampleParams.start ?? defaultStart,
    ),
    end: parseTimestampParam(
      url.get("end"),
      sampleParams.end ?? defaultEnd,
    ),
  };
}

export function toURLParams(params: Params) {
  const urlParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined) continue;
    urlParams.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }

  const newUrl = `${window.location.pathname}?${urlParams.toString()}`;
  window.history.replaceState({}, "", newUrl);
}
