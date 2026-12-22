import { htmlLegendPlugin, crossHairPlugin } from "@utils/plugins";
import { getChartStyles } from "@utils/ui.ts";
import { truncateLabel } from "@utils/other.ts";
import { parseInput, hasError, markDupeQueries } from "@utils/input";
import { resolveQuery } from "@utils/sqlite";
import type { FormatterFn, Field, Row, Query, Params } from "@utils/types";
import type { Tick } from "chart.js";
import type { ChartTypeRegistry, TooltipItem } from "chart.js/auto";
import Chart from "chart.js/auto";
import "chartjs-adapter-date-fns";
import { defaults } from "@utils/constants";

function makeParams(params: Partial<Params>): Params {
  const merged = { ...defaults, ...params };
  if (merged.query === undefined) {
    throw new Error("makeParams: query is required");
  }
  // @ts-expect-error: c'mon dude
  return merged;
}

export class UsageChart {
  private chart: Chart<keyof ChartTypeRegistry, Row[], unknown> | null = null;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  // it's caller's responsibility to ensure that Params is coherent
  async update(pParams: Partial<Params>): Promise<Query[]> {
    const params = makeParams(pParams);
    const styles = getChartStyles(params);

    const queries = await parseInput(params.query!);
    await Promise.all(queries.map((query) => resolveQuery(query, params)));
    markDupeQueries(queries);

    const graphable = queries.filter((q) => !hasError(q));
    // don't update the page if there are no graphable queries
    if (graphable.length === 0) {
      return queries;
    }

    let epsilon = 0;
    if (styles.axis === "logarithmic") {
      epsilon = adjustZeroLogScale(graphable, params.field!);
    }

    const datasets = await this.buildData(params, graphable);
    const options = await this.buildConfig(params, epsilon);

    if (!this.chart) {
      this.chart = new Chart(this.canvas, {
        type: "line",
        data: { datasets },
        // @ts-expect-error: it's more specific than string but Too Bad
        options,
        plugins: [htmlLegendPlugin, crossHairPlugin],
      });
      return queries;
    }

    this.chart.data.datasets = datasets;
    // @ts-expect-error: ditto
    this.chart.options = options;
    this.chart.update();

    return queries;
  }

  async buildData(params: Params, queries: Query[]) {
    const styles = getChartStyles(params);

    return queries.map((q, i) => {
      let fill = styles.fill;
      if (styles.stacked && i === 0 && fill === "-1") {
        fill = "origin";
      }
      return {
        label: q.repr,
        data: q.data,
        fill,
      };
    });
  }

  async buildConfig(params: Params, epsilon: number) {
    const field = params.field;
    const styles = getChartStyles(params);
    const useHtmlLegend = !!document.getElementById("usageLegend");

    const config = {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      line: {
        datasets: { normalized: true },
      },
      scales: {
        x: {
          type: "time",
          axis: "x",
          time: {
            unit: "month",
            round: "month",
            tooltipFormat: "MMM yyyy",
          },
          grid: {
            drawOnChartArea: true,
            color: "#EAEAEA",
            tickColor: "#9e9e9e",
            lineWidth: 2,
          },
          ticks: {
            major: { enabled: true },
            padding: 1,
            callback: function (
              value: string | number,
              index: number,
              ticks: Tick[],
            ) {
              const tick = ticks[index];
              const date = new Date(tick.value);
              return tick.major ? date.getFullYear() : null;
            },
          },
          border: {
            width: 2,
            color: "#9e9e9e",
          },
        },
        y: {
          type: styles.axis,
          axis: "y",
          stacked: styles.stacked,
          suggestedMin: 0,
          grid: {
            color: "#EAEAEA",
            lineWidth: 2,
            tickColor: "#9e9e9e",
            tickLength: 6,
          },
          border: {
            display: false,
          },
          ticks: {
            callback: styles.chartFormatter,
          },
        },
      },
      elements: {
        point: { radius: 1, hoverRadius: 5 },
        line: { tension: 0.4 },
      },
      parsing: {
        xAxisKey: "day",
        yAxisKey: field,
      },
      hover: {
        mode: "nearest",
        axis: "x",
        intersect: false,
      },
      plugins: {
        legend: {
          display: !useHtmlLegend,
        },
        htmlLegend: {
          containerID: "usageLegend",
        },
        tooltip: {
          mode: "nearest",
          axis: "x",
          intersect: false,
          position: "cursor",
          animation: false,
          yAlign: "center",
          itemSort: function (
            a: TooltipItem<keyof ChartTypeRegistry>,
            b: TooltipItem<keyof ChartTypeRegistry>,
          ): number {
            if (styles.stacked) {
              return b.datasetIndex - a.datasetIndex;
            }
            // @ts-expect-error: illegal
            const key = a.chart.config._config!.options.parsing.yAxisKey;
            // @ts-expect-error: illegal
            return b.raw[key] - a.raw[key];
          },
          callbacks: {
            label: (ctx: TooltipItem<keyof ChartTypeRegistry>) =>
              formatLabel(ctx, styles.tooltipFormatter, epsilon),
            footer: (items: TooltipItem<keyof ChartTypeRegistry>[]) => {
              if (!styles.stacked || items.length === 0) return "";
              const key: Field =
                // @ts-expect-error: accessing _config is unintended but Too Bad
                items[0].chart.config._config!.options.parsing.yAxisKey;
              // const field: string = FIELDS[key]["label"].toLowerCase();
              let sum = 0;
              for (const item of items) {
                // @ts-expect-error: accessing raw is illegal but Too Bad
                sum += item.raw[key] - epsilon;
              }
              const formattedSum = styles.tooltipFormatter(sum);
              // return `Total: ${formattedSum} ${field}`;
              return `Total: ${formattedSum}`;
            },
          },
        },
      },
    };
    return config;
  }
}

function adjustZeroLogScale(queries: Query[], field: Field) {
  const allWholeNumbers = queries.every((q) =>
    q.data.every((d) => Number.isInteger(d[field])),
  );

  const allStrictlyPos = queries
    .flatMap((q) => q.data.map((d) => d[field]))
    .filter((v) => v > 0);

  let epsilon: number;
  if (allWholeNumbers) {
    epsilon = 1;
  } else if (allStrictlyPos.length > 0) {
    epsilon = Math.min(...allStrictlyPos) * 0.5;
  } else {
    epsilon = 1e-9;
  }

  // push all queries' data up by epsilon
  for (const query of queries) {
    query.data = query.data.map((d) => ({
      ...d,
      [field]: d[field] + epsilon,
    }));
  }
  return epsilon;
}

function formatLabel(
  ctx: TooltipItem<keyof ChartTypeRegistry>,
  format: FormatterFn,
  epsilon: number,
): string {
  // @ts-expect-error: accessing _config is unintended but Too Bad
  const key: Field = ctx.chart.config._config!.options.parsing.yAxisKey;
  // const field: string = FIELDS[key]["label"].toLowerCase();
  // @ts-expect-error: illegal
  const formattedData = format(ctx.raw[key] - epsilon);
  const truncLabel = truncateLabel(ctx.dataset.label!);
  // const label = `${truncLabel}: ${formattedData} ${field}`;
  const label = `${truncLabel}: ${formattedData}`;
  return label;
}

export class UsageChartElem extends HTMLElement {
  chart: UsageChart | null = null;

  async connectedCallback() {
    const params: Params = JSON.parse(this.dataset.params!);
    const canvas = this.querySelector("canvas") as HTMLCanvasElement;
    this.chart = new UsageChart(canvas);

    // chart was constructed with a Params
    // set up initial query
    if (params.query) {
      await this.chart.update(params);
    }
  }
}
