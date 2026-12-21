import type {
  Scale,
  Style,
  Smoother,
  Field,
  Params,
  UnitTime,
} from "@utils/types";
import {
  FIELDS,
  defaultField,
  defaultSmoother,
  defaultSmoothing,
} from "@utils/constants";
import { getSearchParams, getRandomSampleParams } from "@utils/urlparams";
import {
  fetchElems,
  shouldDisableSmoothing,
  getFieldsetValues,
} from "@utils/ui";

export const CONTROLLER_ELEMENTS = {
  searchBox: ["searchBox", HTMLInputElement],
  funcSelector: ["funcSelector", HTMLFieldSetElement],
  styleSelector: ["styleSelector", HTMLFieldSetElement],
  fieldSelector: ["fieldSelector", HTMLFieldSetElement],
  unitSelector: ["unitSelector", HTMLFieldSetElement],
  smootherDropdown: ["smootherDropdown", HTMLSelectElement],
  smoothingDropdown: ["smoothingDropdown", HTMLSelectElement],
  startDropdown: ["startDropdown", HTMLSelectElement],
  endDropdown: ["endDropdown", HTMLSelectElement],
  advancedButton: ["advancedButton", HTMLElement],
  sampleQueryButton: ["sampleQueryButton", HTMLElement],
  usageForm: ["usageForm", HTMLFormElement],
} as const;

export const $ = fetchElems(CONTROLLER_ELEMENTS);

interface ParamBinding<K extends keyof Params> {
  get: () => Params[K];
  set: (val: Params[K]) => void;
}

const PARAM_BINDINGS: { [K in keyof Params]: ParamBinding<K> } = {
  query: {
    get: () => $.searchBox.value,
    set: (v) => {
      $.searchBox.value = v;
    },
  },
  funcs: {
    get: () => getFieldsetValues<Scale>($.funcSelector),
    set: (v) => {
      $.funcSelector
        .querySelectorAll<HTMLInputElement>("input")
        .forEach((inp) => {
          inp.checked = v.includes(inp.value as Scale);
        });
    },
  },
  styles: {
    get: () => {
      const selected = getFieldsetValues<string>($.styleSelector)[0];
      return selected === "stack" ? (["stack", "area"] as Style[]) : [];
    },
    set: (v) => {
      const isStacked = v.includes("stack") || v.includes("area");
      const targetVal = isStacked ? "stack" : "line";
      $.styleSelector
        .querySelectorAll<HTMLInputElement>("input")
        .forEach((inp) => {
          inp.checked = inp.value === targetVal;
        });
    },
  },
  field: {
    get: () => getFieldsetValues<Field>($.fieldSelector)[0],
    set: (v) => {
      $.fieldSelector
        .querySelectorAll<HTMLInputElement>("input")
        .forEach((inp) => {
          inp.checked = inp.value === v;
        });
    },
  },
  smoother: {
    get: () => $.smootherDropdown.value as Smoother,
    set: (v) => {
      // @ts-expect-error: how can this possibly be undefined
      $.smootherDropdown.value = v;
    },
  },
  smoothing: {
    get: () => Number($.smoothingDropdown.value),
    set: (v) => {
      $.smoothingDropdown.value = String(v);
    },
  },
  start: {
    get: () => Number($.startDropdown.value),
    set: (v) => {
      $.startDropdown.value = String(v);
      $.startDropdown.dispatchEvent(new Event("change", { bubbles: true }));
    },
  },
  end: {
    get: () => Number($.endDropdown.value),
    set: (v) => {
      $.endDropdown.value = String(v);
      $.endDropdown.dispatchEvent(new Event("change", { bubbles: true }));
    },
  },
  unit: {
    get: () => getFieldsetValues<UnitTime>($.unitSelector)[0],
    set: (v) => {
      $.unitSelector
        .querySelectorAll<HTMLInputElement>("input")
        .forEach((inp) => {
          inp.checked = inp.value === v;
        });
    },
  },
};

export function getPageParams(): Params {
  const res = {} as Params;
  for (const key in PARAM_BINDINGS) {
    const k = key as keyof Params;
    // @ts-expect-error: i just don't get the types going on here
    res[k] = PARAM_BINDINGS[k].get();
  }
  return res;
}

export function setPageParams(params: Partial<Params>) {
  for (const key in params) {
    const k = key as keyof Params;
    if (params[k] !== undefined && PARAM_BINDINGS[k]) {
      // @ts-expect-error: ditto
      PARAM_BINDINGS[k].set(params[k]);
    }
  }
}

export function setRandomQuery() {
  const sampleParams = getRandomSampleParams();
  setPageParams(sampleParams);
}

function getAdvancedElements(): HTMLElement[] {
  return [
    $.smootherDropdown,
    $.smoothingDropdown,
    ...Array.from(
      $.usageForm.querySelectorAll<HTMLElement>(".option.advanced"),
    ),
  ];
}

export function toggleAdvanced() {
  const elems = getAdvancedElements();
  // anything that will no longer be visible due to turning off Advanced
  const willHide = !elems[0]?.classList.contains("nodisplay");

  elems.forEach((el) => {
    el.classList.toggle("nodisplay");
  });

  if (willHide) {
    // non-exclusive options simply turn off
    $.usageForm
      .querySelectorAll<HTMLInputElement>(".option.advanced input:checked")
      .forEach((inp) => {
        inp.checked = false;
      });

    // exclusive options bounce back to their default
    PARAM_BINDINGS.field.set(defaultField as Field);
    // @ts-expect-error: how can smoother be undefined
    PARAM_BINDINGS.smoother.set(defaultSmoother as Smoother);
    // @ts-expect-error: ditto??
    PARAM_BINDINGS.smoothing.set(defaultSmoothing);

    controllerUpdated();
  }
}

export function showAdvanced() {
  getAdvancedElements().forEach((el) => {
    el.classList.remove("nodisplay");
  });
}

function boundDatePicker() {
  let start = Number($.startDropdown.value);
  let end = Number($.endDropdown.value);

  if (end < start) {
    [start, end] = [end, start];
    PARAM_BINDINGS.start.set(start);
    PARAM_BINDINGS.end.set(end);
  } else if (end === start) {
    const opts = Array.from($.startDropdown.options, (o) => Number(o.value));
    const idx = opts.indexOf(start);

    if (idx < opts.length - 1) {
      PARAM_BINDINGS.end.set(opts[idx + 1]);
    } else if (idx > 0) {
      PARAM_BINDINGS.start.set(opts[idx - 1]);
    }
  }
}

function updateSummableFunctions() {
  const selectedField = getFieldsetValues<Field>($.fieldSelector)[0];
  const selectedFuncs = getFieldsetValues<Scale>($.funcSelector);
  const fieldInfo = FIELDS[selectedField];
  const allowsSums = fieldInfo ? fieldInfo.sums : true;
  const isNormalized = selectedFuncs.includes("norm");

  const cmlInput =
    $.funcSelector.querySelector<HTMLInputElement>('input[value="cml"]');
  if (cmlInput) {
    if (!allowsSums && cmlInput.checked) {
      cmlInput.checked = false;
    }
    cmlInput.disabled = !allowsSums;
  }

  const stackInput = $.styleSelector.querySelector<HTMLInputElement>(
    'input[value="stack"]',
  );
  if (stackInput) {
    const disableStack = !allowsSums || isNormalized;
    if (disableStack && stackInput.checked) {
      // bounce back to line mode; stacking is summation
      PARAM_BINDINGS.styles.set([]);
    }
    stackInput.disabled = disableStack;
  }
}

export function controllerUpdated() {
  boundDatePicker();
  updateSummableFunctions();

  const funcs = getFieldsetValues<Scale>($.funcSelector);
  const unit = getFieldsetValues<UnitTime>($.unitSelector)[0];
  const disabled = !shouldDisableSmoothing(funcs, unit);
  $.smootherDropdown.disabled = disabled;
  $.smoothingDropdown.disabled = disabled;

  const params = getPageParams();
  document.dispatchEvent(
    new CustomEvent("chart-controller-updated", {
      detail: params,
      bubbles: true,
    }),
  );
}

export function initializeController() {
  const initialParams = getSearchParams();
  setPageParams(initialParams);

  const hasAdvancedParams =
    (initialParams.funcs && initialParams.funcs.includes("norm")) ||
    // (initialParams.styles && initialParams.styles.length > 0) ||
    initialParams.field === "hpa" ||
    (initialParams.smoother !== undefined &&
      initialParams.smoother !== defaultSmoother) ||
    (initialParams.smoothing !== undefined &&
      initialParams.smoothing !== defaultSmoothing);

  if (hasAdvancedParams) {
    showAdvanced();
  }

  $.advancedButton.addEventListener("click", toggleAdvanced);
  $.sampleQueryButton.addEventListener("click", () => {
    setRandomQuery();
    controllerUpdated();
  });
  $.usageForm.addEventListener("change", controllerUpdated);

  controllerUpdated();
}
