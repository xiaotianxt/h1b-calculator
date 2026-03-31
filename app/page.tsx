"use client";

import type { CSSProperties } from "react";
import { useState } from "react";

const REGULAR_CAP = 65000;
const ADVANCED_DEGREE_CAP = 20000;
const REGULAR_BAR_COLORS = ["#f2a47f", "#df825e", "#c76449", "#9d463b"];
const MASTER_BAR_COLORS = ["#9ad7cb", "#5fb8a4", "#2f8c8a", "#295e81"];

const WAGE_LEVELS = [
  {
    key: "level-1",
    name: "Level I",
    label: "Level I · Entry",
    multiplier: 1,
    accent: "#d46a3f",
    track: "#f0c4aa",
  },
  {
    key: "level-2",
    name: "Level II",
    label: "Level II · Qualified",
    multiplier: 2,
    accent: "#c88b2d",
    track: "#efd6a5",
  },
  {
    key: "level-3",
    name: "Level III",
    label: "Level III · Experienced",
    multiplier: 3,
    accent: "#2f7d73",
    track: "#b7ddd5",
  },
  {
    key: "level-4",
    name: "Level IV",
    label: "Level IV · Fully competent",
    multiplier: 4,
    accent: "#2d5f95",
    track: "#bed4ef",
  },
] as const;

type LevelOutcome = {
  key: string;
  name: string;
  label: string;
  multiplier: number;
  accent: string;
  share: number;
  applicants: number;
  bachelors: number;
  masters: number;
  bachelorProbability: number;
  masterProbability: number;
};

type ScenarioResult = {
  overallBachelorProbability: number;
  overallMasterProbability: number;
  levelOutcomes: LevelOutcome[];
};

function clampProbability(value: number) {
  return Math.min(1, Math.max(0, value));
}

function normalizeShares(values: number[]) {
  const safeValues = values.map((value) => Math.max(0, value));
  const total = safeValues.reduce((sum, value) => sum + value, 0);

  if (total === 0) {
    return safeValues.map(() => 1 / safeValues.length);
  }

  return safeValues.map((value) => value / total);
}

function mergeRounds(roundOne: number, roundTwo: number) {
  return 1 - (1 - roundOne) * (1 - roundTwo);
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatSignedPercent(value: number) {
  const sign = value > 0 ? "+" : "";
  return `${sign}${(value * 100).toFixed(1)}%`;
}

function formatInteger(value: number) {
  return Math.round(value).toLocaleString();
}

function calculateCurrentScenario(
  totalApplicants: number,
  mastersPercent: number,
  levelShares: number[],
) {
  const normalizedShares = normalizeShares(levelShares);
  const mastersRatio = mastersPercent / 100;
  const mastersTotal = totalApplicants * mastersRatio;
  const bachelorsTotal = totalApplicants - mastersTotal;

  const regularRoundRate =
    totalApplicants > 0 ? clampProbability(REGULAR_CAP / totalApplicants) : 0;

  const remainingMasters = mastersTotal * (1 - regularRoundRate);
  const advancedDegreeRoundRate =
    remainingMasters > 0
      ? clampProbability(ADVANCED_DEGREE_CAP / remainingMasters)
      : 0;

  const masterProbability = mergeRounds(
    regularRoundRate,
    advancedDegreeRoundRate,
  );

  const levelOutcomes = WAGE_LEVELS.map((level, index) => {
    const share = normalizedShares[index];
    const applicants = totalApplicants * share;
    const bachelors = bachelorsTotal * share;
    const masters = mastersTotal * share;

    return {
      key: level.key,
      name: level.name,
      label: level.label,
      multiplier: level.multiplier,
      accent: level.accent,
      share,
      applicants,
      bachelors,
      masters,
      bachelorProbability: regularRoundRate,
      masterProbability,
    };
  });

  return {
    overallBachelorProbability: regularRoundRate,
    overallMasterProbability: masterProbability,
    levelOutcomes,
  } satisfies ScenarioResult;
}

function calculateWeightedScenario(
  totalApplicants: number,
  mastersPercent: number,
  levelShares: number[],
) {
  const normalizedShares = normalizeShares(levelShares);
  const mastersRatio = mastersPercent / 100;
  const mastersTotal = totalApplicants * mastersRatio;
  const bachelorsTotal = totalApplicants - mastersTotal;

  const groups = WAGE_LEVELS.map((level, index) => {
    const share = normalizedShares[index];
    return {
      ...level,
      share,
      applicants: totalApplicants * share,
      bachelors: bachelorsTotal * share,
      masters: mastersTotal * share,
    };
  });

  const roundOneTickets = groups.reduce(
    (sum, group) => sum + (group.bachelors + group.masters) * group.multiplier,
    0,
  );
  const roundOneBaseRate =
    roundOneTickets > 0 ? REGULAR_CAP / roundOneTickets : 0;

  const roundOneProbabilities = groups.map((group) =>
    clampProbability(roundOneBaseRate * group.multiplier),
  );

  const remainingMasters = groups.map((group, index) => ({
    ...group,
    remaining: group.masters * (1 - roundOneProbabilities[index]),
  }));

  const roundTwoTickets = remainingMasters.reduce(
    (sum, group) => sum + group.remaining * group.multiplier,
    0,
  );
  const roundTwoBaseRate =
    roundTwoTickets > 0 ? ADVANCED_DEGREE_CAP / roundTwoTickets : 0;

  const levelOutcomes = groups.map((group, index) => {
    const bachelorProbability = roundOneProbabilities[index];
    const secondRoundProbability = clampProbability(
      roundTwoBaseRate * group.multiplier,
    );
    const masterProbability = mergeRounds(
      bachelorProbability,
      secondRoundProbability,
    );

    return {
      key: group.key,
      name: group.name,
      label: group.label,
      multiplier: group.multiplier,
      accent: group.accent,
      share: group.share,
      applicants: group.applicants,
      bachelors: group.bachelors,
      masters: group.masters,
      bachelorProbability,
      masterProbability,
    };
  });

  const overallBachelorProbability =
    bachelorsTotal > 0
      ? levelOutcomes.reduce(
          (sum, group) => sum + group.bachelors * group.bachelorProbability,
          0,
        ) / bachelorsTotal
      : 0;

  const overallMasterProbability =
    mastersTotal > 0
      ? levelOutcomes.reduce(
          (sum, group) => sum + group.masters * group.masterProbability,
          0,
        ) / mastersTotal
      : 0;

  return {
    overallBachelorProbability,
    overallMasterProbability,
    levelOutcomes,
  } satisfies ScenarioResult;
}

function sliderStyle(accent: string, track: string) {
  return {
    "--thumb-color": accent,
    "--track-color": track,
  } as CSSProperties;
}

export default function Home() {
  const [totalApplicants, setTotalApplicants] = useState(340000);
  const [mastersPercent, setMastersPercent] = useState(38);
  const [levelShares, setLevelShares] = useState([48, 34, 12, 6]);

  const currentScenario = calculateCurrentScenario(
    totalApplicants,
    mastersPercent,
    levelShares,
  );
  const weightedScenario = calculateWeightedScenario(
    totalApplicants,
    mastersPercent,
    levelShares,
  );

  const normalizedShares = normalizeShares(levelShares);
  const chartBars = [
    ...weightedScenario.levelOutcomes.map((level, index) => ({
      key: `${level.key}-regular`,
      shortLabel: `R${index + 1}`,
      caption: `Regular · L${index + 1}`,
      probability: level.bachelorProbability,
      color: REGULAR_BAR_COLORS[index],
      family: "regular",
    })),
    ...weightedScenario.levelOutcomes.map((level, index) => ({
      key: `${level.key}-master`,
      shortLabel: `M${index + 1}`,
      caption: `Master · L${index + 1}`,
      probability: level.masterProbability,
      color: MASTER_BAR_COLORS[index],
      family: "master",
    })),
  ];

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-8 sm:px-6 lg:px-10">
      <section className="relative overflow-hidden rounded-[2rem] border border-black/10 bg-[rgba(255,252,247,0.88)] p-6 shadow-[0_24px_90px_rgba(34,34,34,0.12)] backdrop-blur md:p-10">
        <div className="absolute inset-x-0 top-0 h-36 bg-[linear-gradient(90deg,rgba(212,106,63,0.18),rgba(47,125,115,0.14),rgba(45,95,149,0.14))]" />
        <div className="relative grid gap-8 lg:grid-cols-[1.08fr_0.92fr]">
          <div className="space-y-5">
            <p className="inline-flex w-fit items-center rounded-full border border-black/10 bg-white/70 px-3 py-1 text-xs font-medium tracking-[0.2em] text-slate-600 uppercase">
              H-1B Selection Simulator
            </p>
            <div className="space-y-4">
              <h1 className="max-w-3xl text-4xl leading-tight font-semibold tracking-tight text-slate-950 md:text-6xl">
                H-1B 抽签情景计算器
              </h1>
              <p className="max-w-2xl text-base leading-7 text-slate-700 md:text-lg">
                对比当前 USCIS 的 beneficiary-centric
                随机抽签，与一个假设性的按 Wage Level 加权模型。它更适合做政策影响对比，而不是替代律师意见。
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-black/8 bg-white/80 p-4">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
                  Regular Cap
                </p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">
                  {formatInteger(REGULAR_CAP)}
                </p>
              </div>
              <div className="rounded-2xl border border-black/8 bg-white/80 p-4">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
                  Advanced Degree
                </p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">
                  {formatInteger(ADVANCED_DEGREE_CAP)}
                </p>
              </div>
              <div className="rounded-2xl border border-black/8 bg-white/80 p-4">
                <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
                  Weighted Tickets
                </p>
                <p className="mt-2 text-2xl font-semibold text-slate-950">
                  1x–4x
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[1.75rem] border border-black/8 bg-[linear-gradient(180deg,rgba(19,33,52,0.96),rgba(19,33,52,0.88))] p-6 text-slate-50 shadow-[0_18px_60px_rgba(15,23,42,0.24)]">
            <p className="text-sm uppercase tracking-[0.18em] text-slate-300">
              Current policy note
            </p>
            <h2 className="mt-3 text-2xl font-semibold">
              当前官方流程不是工资加权
            </h2>
            <p className="mt-4 text-sm leading-7 text-slate-200">
              当前 USCIS cap selection 仍然是按 beneficiary
              为中心的随机选择；按 Wage Level 排序或加权的规则并未生效。这里的加权结果是政策情景模拟，用来比较不同分布下谁受益、谁受损。
            </p>
            <div className="mt-6 space-y-3 text-sm text-slate-200">
              <a
                className="block rounded-2xl border border-white/12 bg-white/6 px-4 py-3 transition hover:border-white/25 hover:bg-white/10"
                href="https://www.uscis.gov/newsroom/alerts/uscis-announces-h-1b-cap-initial-registration-period-for-fy-2026"
                target="_blank"
                rel="noreferrer"
              >
                USCIS FY 2026 registration process
              </a>
              <a
                className="block rounded-2xl border border-white/12 bg-white/6 px-4 py-3 transition hover:border-white/25 hover:bg-white/10"
                href="https://www.federalregister.gov/documents/2021/12/22/2021-27825/modification-of-registration-requirement-for-petitioners-seeking-to-file-cap-subject-h-1b"
                target="_blank"
                rel="noreferrer"
              >
                2021 withdrawal of the wage-based selection rule
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-8 grid gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="rounded-[1.75rem] border border-black/10 bg-[rgba(255,250,243,0.82)] p-6 shadow-[0_20px_70px_rgba(47,34,23,0.08)] backdrop-blur">
          <div className="space-y-1">
            <p className="text-sm uppercase tracking-[0.2em] text-slate-500">
              Inputs
            </p>
            <h2 className="text-2xl font-semibold text-slate-950">参数设置</h2>
          </div>

          <div className="mt-8 space-y-7">
            <div>
              <div className="mb-3 flex items-end justify-between gap-4">
                <label
                  htmlFor="total-applicants"
                  className="text-sm font-medium text-slate-800"
                >
                  总注册人数
                </label>
                <span className="font-mono text-sm text-slate-600">
                  {formatInteger(totalApplicants)}
                </span>
              </div>
              <input
                id="total-applicants"
                className="calculator-range"
                style={sliderStyle("#d46a3f", "#f0c4aa")}
                type="range"
                min="150000"
                max="500000"
                step="5000"
                value={totalApplicants}
                onChange={(event) =>
                  setTotalApplicants(Number(event.currentTarget.value))
                }
              />
              <p className="mt-2 text-xs leading-6 text-slate-500">
                用唯一 beneficiary 规模做近似。默认区间覆盖常见预测范围。
              </p>
            </div>

            <div>
              <div className="mb-3 flex items-end justify-between gap-4">
                <label
                  htmlFor="masters-percent"
                  className="text-sm font-medium text-slate-800"
                >
                  美国硕士及以上占比
                </label>
                <span className="font-mono text-sm text-slate-600">
                  {mastersPercent}%
                </span>
              </div>
              <input
                id="masters-percent"
                className="calculator-range"
                style={sliderStyle("#2f7d73", "#b7ddd5")}
                type="range"
                min="10"
                max="80"
                step="1"
                value={mastersPercent}
                onChange={(event) =>
                  setMastersPercent(Number(event.currentTarget.value))
                }
              />
              <p className="mt-2 text-xs leading-6 text-slate-500">
                用于 advanced degree exemption 的双重抽签近似。
              </p>
            </div>

            <div className="border-t border-black/10 pt-6">
              <div className="mb-4 flex items-baseline justify-between gap-4">
                <p className="text-sm font-medium text-slate-800">
                  Wage Level 分布
                </p>
                <span className="text-xs text-slate-500">自动归一化到 100%</span>
              </div>

              <div className="space-y-4">
                {WAGE_LEVELS.map((level, index) => (
                  <div key={level.key}>
                    <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                      <label
                        htmlFor={level.key}
                        className="font-medium text-slate-800"
                      >
                        {level.label}
                      </label>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-slate-500">
                          {levelShares[index]}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: `${level.accent}16`,
                            color: level.accent,
                          }}
                        >
                          {(normalizedShares[index] * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <input
                      id={level.key}
                      className="calculator-range"
                      style={sliderStyle(level.accent, WAGE_LEVELS[index].track)}
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={levelShares[index]}
                      onChange={(event) => {
                        const next = [...levelShares];
                        next[index] = Number(event.currentTarget.value);
                        setLevelShares(next);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <section className="space-y-6">
          <div className="grid gap-4 xl:grid-cols-2">
            <article className="rounded-[1.75rem] border border-black/10 bg-white/82 p-6 shadow-[0_20px_70px_rgba(47,34,23,0.08)] backdrop-blur">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm uppercase tracking-[0.18em] text-slate-500">
                    Scenario A
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold text-slate-950">
                    当前 USCIS 随机模型
                  </h2>
                </div>
                <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white">
                  Official-style
                </span>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">普通学位申请人</p>
                  <p className="mt-2 text-3xl font-semibold text-slate-950">
                    {formatPercent(currentScenario.overallBachelorProbability)}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">
                    美国硕士及以上申请人
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-slate-950">
                    {formatPercent(currentScenario.overallMasterProbability)}
                  </p>
                </div>
              </div>

              <p className="mt-5 text-sm leading-7 text-slate-600">
                这里不区分 Wage Level。四个工资等级的概率一致，只有 advanced
                degree exemption 造成硕士群体的额外优势。
              </p>
            </article>

            <article className="rounded-[1.75rem] border border-black/10 bg-[linear-gradient(135deg,rgba(255,247,238,0.92),rgba(238,248,246,0.95))] p-6 shadow-[0_20px_70px_rgba(47,34,23,0.08)] backdrop-blur">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm uppercase tracking-[0.18em] text-slate-500">
                    Scenario B
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold text-slate-950">
                    假设的 Wage-Based 加权模型
                  </h2>
                </div>
                <span className="rounded-full bg-[#132134] px-3 py-1 text-xs font-medium text-white">
                  Policy simulation
                </span>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl bg-white/75 p-4">
                  <p className="text-sm text-slate-500">普通学位申请人</p>
                  <p className="mt-2 text-3xl font-semibold text-slate-950">
                    {formatPercent(weightedScenario.overallBachelorProbability)}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/75 p-4">
                  <p className="text-sm text-slate-500">
                    美国硕士及以上申请人
                  </p>
                  <p className="mt-2 text-3xl font-semibold text-slate-950">
                    {formatPercent(weightedScenario.overallMasterProbability)}
                  </p>
                </div>
              </div>

              <p className="mt-5 text-sm leading-7 text-slate-600">
                这里把 Level I / II / III / IV 分别视为 1x / 2x / 3x /
                4x 抽签权重。Wage Level 越高，常规池与硕士池的理论中签率越高。
              </p>
            </article>
          </div>

          <article className="rounded-[1.75rem] border border-black/10 bg-[rgba(255,253,249,0.88)] p-6 shadow-[0_20px_70px_rgba(47,34,23,0.08)] backdrop-blur">
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.18em] text-slate-500">
                  Chart
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-slate-950">
                  8 柱结果图
                </h2>
              </div>
              <p className="max-w-xl text-sm leading-7 text-slate-600">
                柱子显示加权模型下的八组结果：Regular / Master 各自对应 Level I-IV。
                背景虚线显示当前 USCIS 随机模型的基准概率，方便直接看出谁升、谁降。
              </p>
            </div>

            <div className="mt-6 rounded-[1.5rem] bg-[linear-gradient(180deg,#1d2735,#101722)] p-5 text-slate-50 shadow-[0_28px_70px_rgba(15,23,42,0.28)]">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                <span className="rounded-full border border-white/12 bg-white/8 px-3 py-1">
                  暖橙 = Regular
                </span>
                <span className="rounded-full border border-white/12 bg-white/8 px-3 py-1">
                  冷青 = Master
                </span>
                <span className="rounded-full border border-white/12 bg-white/8 px-3 py-1">
                  虚线 = 当前随机模型基准
                </span>
              </div>

              <div className="mt-5 overflow-x-auto pb-2">
                <div className="grid min-w-[760px] grid-cols-[44px_minmax(0,1fr)] gap-4">
                  <div className="relative h-[340px] text-[11px] text-slate-400">
                    {[100, 75, 50, 25, 0].map((tick) => (
                      <span
                        key={tick}
                        className="absolute left-0 -translate-y-1/2"
                        style={{ bottom: `${tick}%` }}
                      >
                        {tick}
                      </span>
                    ))}
                  </div>

                  <div className="relative h-[340px]">
                    {[100, 75, 50, 25, 0].map((tick) => (
                      <div
                        key={tick}
                        className="absolute inset-x-0 border-t border-white/8"
                        style={{ bottom: `${tick}%` }}
                      />
                    ))}

                    <div
                      className="absolute inset-x-0 border-t border-dashed border-[#f2a47f]/70"
                      style={{
                        bottom: `${currentScenario.overallBachelorProbability * 100}%`,
                      }}
                    />
                    <div
                      className="absolute inset-x-0 border-t border-dashed border-[#7dcac0]/70"
                      style={{
                        bottom: `${currentScenario.overallMasterProbability * 100}%`,
                      }}
                    />

                    <div className="absolute top-3 right-3 flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/6 px-3 py-2 text-[11px] text-slate-300 backdrop-blur">
                      <span>
                        当前 Regular:{" "}
                        <span className="font-mono text-white">
                          {formatPercent(currentScenario.overallBachelorProbability)}
                        </span>
                      </span>
                      <span>
                        当前 Master:{" "}
                        <span className="font-mono text-white">
                          {formatPercent(currentScenario.overallMasterProbability)}
                        </span>
                      </span>
                    </div>

                    <div className="absolute inset-x-0 bottom-0 flex h-full items-end gap-3">
                      {chartBars.map((bar) => (
                        <div
                          key={bar.key}
                          className="flex min-w-0 flex-1 flex-col items-center justify-end"
                        >
                          <span className="mb-2 font-mono text-[11px] font-semibold text-slate-100">
                            {formatPercent(bar.probability)}
                          </span>
                          <div
                            className="w-full max-w-[72px] rounded-t-[20px] shadow-[0_18px_40px_rgba(0,0,0,0.24)]"
                            style={{
                              height: `${Math.max(bar.probability * 100, 6)}%`,
                              background: `linear-gradient(180deg, color-mix(in srgb, ${bar.color} 74%, white), ${bar.color})`,
                            }}
                          />
                          <span className="mt-3 text-xs font-medium text-slate-100">
                            {bar.shortLabel}
                          </span>
                          <span className="mt-1 text-[10px] uppercase tracking-[0.14em] text-slate-400">
                            {bar.caption}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {weightedScenario.levelOutcomes.map((weightedLevel) => (
                <div
                  key={weightedLevel.key}
                  className="rounded-[1.35rem] border border-black/8 bg-white/80 p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex h-3 w-3 rounded-full"
                        style={{ backgroundColor: weightedLevel.accent }}
                      />
                      <h3 className="text-base font-semibold text-slate-950">
                        {weightedLevel.name}
                      </h3>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {(weightedLevel.share * 100).toFixed(1)}%
                    </span>
                  </div>

                  <div className="mt-4 space-y-3 text-sm text-slate-600">
                    <div className="flex items-center justify-between">
                      <span>Regular</span>
                      <span className="font-mono font-medium text-slate-950">
                        {formatPercent(weightedLevel.bachelorProbability)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>vs 当前</span>
                      <span
                        className={`font-mono font-medium ${
                          weightedLevel.bachelorProbability >=
                          currentScenario.overallBachelorProbability
                            ? "text-[#a34b33]"
                            : "text-slate-500"
                        }`}
                      >
                        {formatSignedPercent(
                          weightedLevel.bachelorProbability -
                            currentScenario.overallBachelorProbability,
                        )}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2">
                      <span>Master</span>
                      <span className="font-mono font-medium text-slate-950">
                        {formatPercent(weightedLevel.masterProbability)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>vs 当前</span>
                      <span
                        className={`font-mono font-medium ${
                          weightedLevel.masterProbability >=
                          currentScenario.overallMasterProbability
                            ? "text-[#2f7d73]"
                            : "text-slate-500"
                        }`}
                      >
                        {formatSignedPercent(
                          weightedLevel.masterProbability -
                            currentScenario.overallMasterProbability,
                        )}
                      </span>
                    </div>
                    <div className="pt-2 text-xs text-slate-500">
                      估算人数 {formatInteger(weightedLevel.applicants)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </article>

          <article className="rounded-[1.75rem] border border-black/10 bg-white/70 p-6 shadow-[0_20px_70px_rgba(47,34,23,0.08)] backdrop-blur">
            <p className="text-sm uppercase tracking-[0.18em] text-slate-500">
              Assumptions
            </p>
            <div className="mt-4 grid gap-3 text-sm leading-7 text-slate-600 md:grid-cols-2">
              <p>
                1. 当前 USCIS 模型近似为 65,000 regular cap + 20,000 advanced
                degree exemption 的两轮随机选择。
              </p>
              <p>
                2. 加权模型把四个 Wage Level 分别映射成 1x、2x、3x、4x
                票数，且常规池与硕士池都使用相同权重。
              </p>
              <p>
                3. 模型忽略撤回、拒签、补件、二抽和 sponsor 行为变化，因此更适合看相对变化，不适合做精确预测。
              </p>
              <p>
                4. 如果你希望进一步严谨，可以把不同学历群体的 Wage Level
                分布拆开建模，这会显著改变 Level III / IV 的硕士结果。
              </p>
            </div>
          </article>
        </section>
      </section>
    </main>
  );
}
