import React, { useEffect, useMemo, useState } from "react";
import { fetchAnalyticsSummary } from "../api";
import type { AnalyticsSummaryResponse } from "../types/api";
import bannerImage from "../assets/images/banner_soft_wave_1796472324620.jpg";
import {
  ArrowRight,
  BellRing,
  Briefcase,
  Calendar,
  FileText,
  Users,
} from "lucide-react";
import { useHRStore } from "../context/HRStoreContext";
import { Image } from "@client/src/components/ui/image";

function MiniSparkline({ points, stroke }: { points: number[]; stroke: string }) {
  const max = Math.max(...points);
  const min = Math.min(...points);
  const coords = points
    .map((v, i) => {
      const x = (i / (points.length - 1)) * 68 + 2;
      const y = 26 - ((v - min) / Math.max(1, max - min)) * 20;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg width="72" height="30" viewBox="0 0 72 30" className="shrink-0">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export function DashboardView() {
  const {
    departments,
    employees,
    jobs,
    candidates,
    applications,
    approvals,
    interviews,
    setActivePage,
    setScreeningFilter,
    setSelectedApplicationId,
    setSelectedJobId,
    isDepartmentInScope,
  } = useHRStore();

  const [hoveredPoint, setHoveredPoint] = useState<number | null>(null);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [summary, setSummary] = useState<AnalyticsSummaryResponse | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAnalyticsSummary()
      .then((data) => {
        if (alive) {
          setSummary(data);
        }
      })
      .catch(() => {
        if (alive) {
          setSummary(null);
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  const weekly = summary?.weeklyApplications ?? [];
  const series = {
    labels:
      weekly.length > 0
        ? weekly.map((item) => item.label)
        : ["第1周", "第2周", "第3周", "第4周", "本周"],
    demand: weekly.length > 0 ? weekly.map((item) => item.created) : [0, 0, 0, 0, 0],
    completed: weekly.length > 0 ? weekly.map((item) => item.advanced) : [0, 0, 0, 0, 0],
  };

  const hasWeeklyData =
    series.demand.some((value) => value > 0) ||
    series.completed.some((value) => value > 0);

  const scopedJobs = useMemo(
    () => jobs.filter((j) => isDepartmentInScope(j.departmentId) && j.status === "招聘中"),
    [jobs, isDepartmentInScope]
  );
  const scopedApps = useMemo(
    () => applications.filter((a) => isDepartmentInScope(a.departmentId)),
    [applications, isDepartmentInScope]
  );

  const pendingScreenCount = scopedApps.filter(
    (a) => a.stage === "待筛选" || a.stage === "待复核"
  ).length;

  // Dynamic todo list combining approvals, AI drafts, human reviews, and pending interviews
  const todoItems = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      subtitle: string;
      tag: string;
      urgent?: boolean;
      onClick: () => void;
    }> = [];

    approvals
      .filter((a) => a.status === "待审批")
      .forEach((ap) => {
        list.push({
          id: `todo-ap-${ap.id}`,
          title: ap.type === "招聘需求" ? "招聘需求审批" : "Offer 审批",
          subtitle: ap.title.replace(/^.*?·\s*/, ""),
          tag: "今天",
          urgent: true,
          onClick: () => setActivePage("workflow"),
        });
      });

    scopedApps
      .filter((a) => a.stage === "待复核")
      .forEach((a) => {
        const cand = candidates.find((c) => c.id === a.candidateId);
        list.push({
          id: `todo-review-${a.id}`,
          title: "AI 建议人工复核",
          subtitle: `${cand?.name || "候选人"} · ${a.jobTitle}`,
          tag: "今天",
          urgent: true,
          onClick: () => {
            setSelectedApplicationId(a.id);
            setScreeningFilter("待复核");
            setActivePage("rec_screening");
          },
        });
      });

    jobs
      .filter((j) => j.aiContentStatus === "AI 草稿" && isDepartmentInScope(j.departmentId))
      .forEach((j) => {
        list.push({
          id: `todo-jd-${j.id}`,
          title: "AI JD 草稿待确认",
          subtitle: `${j.departmentName} · ${j.title}`,
          tag: "今天",
          onClick: () => {
            setSelectedJobId(j.id);
            setActivePage("rec_jobs");
          },
        });
      });

    interviews
      .filter((i) => i.status === "待面试" || i.status === "待评价")
      .slice(0, 2)
      .forEach((inv) => {
        list.push({
          id: `todo-int-${inv.id}`,
          title: inv.status === "待评价" ? "面试评价待填写" : `待面试 · ${inv.round}`,
          subtitle: `${inv.candidateName} · ${inv.jobTitle}`,
          tag: "近期",
          onClick: () => setActivePage("rec_pipeline"),
        });
      });

    return list;
  }, [
    approvals,
    candidates,
    interviews,
    isDepartmentInScope,
    jobs,
    scopedApps,
    setActivePage,
    setSelectedApplicationId,
    setSelectedJobId,
  ]);

  const recentActivities = useMemo(() => {
    const list: Array<{ id: string; text: string; tag: string }> = [];
    interviews.slice(0, 2).forEach((item) => {
      list.push({
        id: `int-${item.id}`,
        text: `${item.candidateName} · ${item.jobTitle} ${item.round}${item.status}`,
        tag: item.scheduledTime?.replace("T", " ").slice(0, 16) ?? "",
      });
    });
    approvals
      .filter((item) => item.status === "待审批")
      .slice(0, 2)
      .forEach((item) => {
        list.push({
          id: `ap-${item.id}`,
          text: `${item.type} · ${item.title}`,
          tag: "待审批",
        });
      });
    return list.slice(0, 3);
  }, [interviews, approvals]);

  const totalHeadcount = summary?.totalEmployees ?? employees.length;
  const activeJobCount = summary?.activeJobs ?? scopedJobs.length;
  const pendingScreeningCount = summary?.pendingScreening ?? pendingScreenCount;
  const todoCount = todoItems.length;

  const completionPct =
    summary && summary.totalApplications > 0
      ? Math.round((summary.hiredCount / summary.totalApplications) * 100)
      : 0;
  const ringCircumference = 2 * Math.PI * 38;
  const ringOffset = ringCircumference * (1 - completionPct / 100);

  const DEPT_COLORS = ["#2E6CF6", "#8B5CF6", "#F59E0B", "#10B981"];
  const deptRows = summary?.departmentHeadcount ?? [];
  const deptTotal = deptRows.reduce((sum, item) => sum + item.count, 0);
  const topDepts = deptRows.slice(0, 3);
  const restCount = deptRows
    .slice(3)
    .reduce((sum, item) => sum + item.count, 0);
  const deptBreakdown = [
    ...topDepts.map((item, index) => ({
      name: item.departmentName,
      pct: deptTotal > 0 ? Math.round((item.count / deptTotal) * 100) : 0,
      color: DEPT_COLORS[index] ?? "#94A3B8",
    })),
    ...(restCount > 0
      ? [
          {
            name: "其他部门",
            pct: deptTotal > 0 ? Math.round((restCount / deptTotal) * 100) : 0,
            color: DEPT_COLORS[3],
          },
        ]
      : []),
  ];

  // Chart geometry
  const chartW = 540;
  const chartH = 190;
  const padL = 32;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const maxY = Math.max(...series.demand, 20);
  const toX = (i: number) =>
    padL + (i / (series.labels.length - 1)) * (chartW - padL - padR);
  const toY = (v: number) =>
    chartH - padB - (v / maxY) * (chartH - padT - padB);

  return (
    <div className="space-y-5">
      {/* Compact single-row Hero Banner (per V1.0 §3.4: compressed to 1 row) */}
      <div className="relative overflow-hidden rounded-xl border border-blue-100/80 bg-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 shadow-[0_1px_2px_#0F172A08]">
        {!bannerFailed && (
          <Image
            src={bannerImage}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
          />
        )}
        <div className="relative z-10 flex items-baseline gap-3 flex-wrap">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">HR 工作台</h1>
          <span className="text-xs text-slate-600">
            企业人员动态、招聘进展与待办工作集中管理
          </span>
        </div>
        <div className="relative z-10 flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg bg-white/85 backdrop-blur border border-slate-200/80 text-xs font-medium text-slate-600 whitespace-nowrap">
            近 5 周
          </span>
          <button
            onClick={() => setActivePage("analytics")}
            title="前往招聘分析"
            className="h-8 px-3 rounded-lg bg-white/90 border border-slate-200/80 text-xs font-medium text-slate-700 hover:bg-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <Calendar className="w-3.5 h-3.5 text-blue-600" />
            报表分析
          </button>
        </div>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => setActivePage("org_employees")}
          className="text-left bg-white rounded-xl border border-slate-200/80 p-5 flex items-center justify-between gap-3 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                {totalHeadcount}
              </div>
              <div className="text-xs text-slate-500 mt-1.5">在职员工</div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">实时在册</div>
            </div>
          </div>
          <MiniSparkline points={series.demand} stroke="#2E6CF6" />
        </button>

        <button
          onClick={() => setActivePage("rec_jobs")}
          className="text-left bg-white rounded-xl border border-slate-200/80 p-5 flex items-center justify-between gap-3 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Briefcase className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                {activeJobCount}
              </div>
              <div className="text-xs text-slate-500 mt-1.5">招聘中岗位</div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">来自岗位发布状态</div>
            </div>
          </div>
          <MiniSparkline points={series.completed} stroke="#7C3AED" />
        </button>

        <button
          onClick={() => setActivePage("rec_screening")}
          className="text-left bg-white rounded-xl border border-slate-200/80 p-5 flex items-center justify-between gap-3 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                {pendingScreeningCount}
              </div>
              <div className="text-xs text-slate-500 mt-1.5">待筛选简历</div>
              <div className="text-[11px] text-emerald-600 mt-1 tabular-nums">待筛选 + 筛选中</div>
            </div>
          </div>
          <MiniSparkline points={series.demand} stroke="#10B981" />
        </button>

        <button
          onClick={() => setActivePage("workflow")}
          className="text-left bg-white rounded-xl border border-slate-200/80 p-5 flex items-center justify-between gap-3 hover:border-blue-300 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                {todoCount}
              </div>
              <div className="text-xs text-slate-500 mt-1.5">待处理事项</div>
              <div className="text-[11px] text-amber-600 mt-1 tabular-nums">实时待办</div>
            </div>
          </div>
          <MiniSparkline points={[6, 9, 7, 8, todoCount]} stroke="#F59E0B" />
        </button>
      </div>

      {/* Middle Row: My Todos + Recruitment Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* My Todos */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/80 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold text-slate-900">我的待办</h2>
              <span className="text-xs font-semibold text-blue-600 tabular-nums">({todoCount})</span>
            </div>
            <button
              onClick={() => setActivePage("workflow")}
              className="text-xs text-slate-500 hover:text-blue-600 flex items-center gap-1"
            >
              查看全部 <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {todoItems.slice(0, 5).map((item) => (
              <button
                key={item.id}
                onClick={item.onClick}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 px-2 -mx-2 rounded-lg transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium text-slate-800 truncate">{item.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5 truncate">{item.subtitle}</div>
                </div>
                <span
                  className={`text-xs font-medium shrink-0 whitespace-nowrap ${
                    item.urgent ? "text-rose-600" : "text-slate-500"
                  }`}
                >
                  {item.tag}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Recruitment Progress Dual-Line Chart */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/80 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-3 flex-wrap">
            <h2 className="text-[15px] font-semibold text-slate-900">招聘进度趋势</h2>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#2E6CF6] inline-block" />
                新增申请
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#8B5CF6] inline-block" />
                进入面试及以后
              </span>
              <span className="text-slate-400">· 近 5 周</span>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center">
            {!hasWeeklyData && (
              <div className="py-16 text-center text-xs text-slate-400">
                近 5 周暂无新增申请，有新申请后自动更新
              </div>
            )}
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className={`w-full h-52 overflow-visible ${hasWeeklyData ? "" : "hidden"}`}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const y = chartH - padB - ratio * (chartH - padT - padB);
                const val = Math.round(maxY * ratio);
                return (
                  <g key={idx}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono-num"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Demand Line */}
              <polyline
                fill="none"
                stroke="#2E6CF6"
                strokeWidth="2.2"
                points={series.demand.map((v, i) => `${toX(i)},${toY(v)}`).join(" ")}
              />
              {/* Completed Line */}
              <polyline
                fill="none"
                stroke="#8B5CF6"
                strokeWidth="2.2"
                points={series.completed.map((v, i) => `${toX(i)},${toY(v)}`).join(" ")}
              />

              {/* Interactive points & X labels */}
              {series.labels.map((lbl, i) => {
                const x = toX(i);
                const yD = toY(series.demand[i]);
                const yC = toY(series.completed[i]);
                const isHov = hoveredPoint === i;
                return (
                  <g
                    key={lbl}
                    onMouseEnter={() => setHoveredPoint(i)}
                    onMouseLeave={() => setHoveredPoint(null)}
                    className="cursor-pointer"
                  >
                    {isHov && (
                      <line x1={x} y1={padT} x2={x} y2={chartH - padB} stroke="#CBD5E1" />
                    )}
                    <circle cx={x} cy={yD} r={isHov ? 5 : 3.5} fill="#2E6CF6" />
                    <circle cx={x} cy={yC} r={isHov ? 5 : 3.5} fill="#8B5CF6" />
                    <text
                      x={x}
                      y={chartH - 6}
                      textAnchor="middle"
                      className="fill-slate-500 text-[11px]"
                    >
                      {lbl}
                    </text>
                    {isHov && (
                      <g transform={`translate(${Math.min(x - 44, chartW - 110)}, ${Math.max(yD - 44, 4)})`}>
                        <rect width="100" height="36" rx="6" fill="#1E293B" />
                        <text x="8" y="15" className="fill-white text-[10px] font-mono-num">
                          新增 {series.demand[i]} / 推进 {series.completed[i]}
                        </text>
                        <text x="8" y="28" className="fill-slate-300 text-[10px]">
                          {lbl} · 点击看报表
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Bottom 3-Card Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Recruitment Completion Progress */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">招聘完成进度</div>
            <div className="text-3xl font-bold text-slate-900 tabular-nums pt-1">
              {activeJobCount}
            </div>
            <div className="text-xs text-slate-500">当前在招岗位</div>
            <div className="text-xs text-emerald-600 font-medium tabular-nums pt-1">
              已录用 {summary?.hiredCount ?? 0} 人 / 总申请 {summary?.totalApplications ?? 0} 人
            </div>
            <button
              onClick={() => setActivePage("analytics")}
              className="text-xs text-blue-600 hover:underline flex items-center gap-1 pt-2"
            >
              按部门查看 <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
              <circle cx="48" cy="48" r="38" fill="none" stroke="#E2E8F0" strokeWidth="8" />
              <circle
                cx="48"
                cy="48"
                r="38"
                fill="none"
                stroke="#10B981"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute text-base font-bold text-slate-900 tabular-nums">
              {completionPct}%
            </span>
          </div>
        </div>

        {/* Personnel Structure */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900">人员结构</div>
            <div className="text-3xl font-bold text-slate-900 tabular-nums pt-1">
              {totalHeadcount}
            </div>
            <div className="text-xs text-slate-500">当前在职人数</div>
            <div className="text-xs text-emerald-600 font-medium tabular-nums pt-1">
              试用期 {summary?.probation ?? 0} 人 · 待离职 {summary?.leaving ?? 0} 人
            </div>
            <button
              onClick={() => setActivePage("org_tree")}
              className="text-xs text-blue-600 hover:underline flex items-center gap-1 pt-2"
            >
              查看详情 <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <svg viewBox="0 0 96 96" className="w-20 h-20 -rotate-90">
              {deptBreakdown.map((item, index) => {
                const circumference = 2 * Math.PI * 34;
                const ratio = item.pct / 100;
                const offsetRatio = deptBreakdown
                  .slice(0, index)
                  .reduce((sum, prev) => sum + prev.pct / 100, 0);
                return (
                  <circle
                    key={item.name}
                    cx="48"
                    cy="48"
                    r="34"
                    fill="none"
                    stroke={item.color}
                    strokeWidth="12"
                    strokeDasharray={`${circumference * ratio} ${circumference}`}
                    strokeDashoffset={-circumference * offsetRatio}
                  />
                );
              })}
            </svg>
            <div className="space-y-1.5 text-xs">
              {deptBreakdown.map((item) => (
                <div key={item.name} className="flex items-center gap-1.5 text-slate-600 whitespace-nowrap">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.name}</span>
                  <span className="font-mono-num text-slate-800 font-medium">{item.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Latest Activity (with explicit 示例数据 label for unbuilt Employee Relations module items per V1.0 §3.4) */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">最新动态</h2>
            <span className="text-[11px] text-slate-400">面试与审批实时同步</span>
          </div>
          <div className="space-y-2.5 text-xs flex-1">
            {recentActivities.length > 0 ? (
              recentActivities.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-slate-700 truncate">{item.text}</span>
                  <span className="text-slate-400 shrink-0">{item.tag}</span>
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-slate-400">暂无最新动态</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
