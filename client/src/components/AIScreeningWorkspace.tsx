import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  FileSearch,
  ShieldAlert,
  Sparkles,
  Star,
} from "lucide-react";
import { logger } from "@lark-apaas/client-toolkit/logger";
import { screenResume } from "../api";
import { useHRStore } from "../context/HRStoreContext";
import { AIAnalysis, TerminationReasonCode } from "../types/hr";
import { formatNow } from "../utils/masking";
import {
  toResumeTextBlocks,
  type ResumeTextBlock,
} from "../utils/resume-plain-text";

const MATCH_LEVEL_LABELS: Record<string, AIAnalysis["matchLevel"]> = {
  high: "高匹配",
  mid_high: "中高匹配",
  mid: "中匹配",
  low: "低匹配",
  pending_review: "待人工复核",
};

const RESUME_BLOCK_CLASS: Record<ResumeTextBlock["kind"], string> = {
  heading: "pt-2 first:pt-0 text-sm font-semibold text-slate-900",
  paragraph: "",
  bullet: "flex gap-1.5 pl-1",
};

const EMPTY_DIMENSIONS: AIAnalysis["dimensions"] = {
  skill: 0,
  experience: 0,
  education: 0,
  portfolioPerformance: 0,
  industry: 0,
};

function resolveErrorMessage(err: unknown, fallback: string): string {
  const typed = err as {
    message?: string;
    response?: { data?: { message?: string } };
  };
  return typed?.response?.data?.message || typed?.message || fallback;
}

const DIM_LABELS: Array<{ key: keyof AIAnalysis["dimensions"]; label: string }> = [
  { key: "skill", label: "技能匹配" },
  { key: "experience", label: "经验匹配" },
  { key: "education", label: "学历匹配" },
  { key: "portfolioPerformance", label: "作品/业绩匹配" },
  { key: "industry", label: "行业匹配" },
];

export function AIScreeningWorkspace() {
  const {
    jobs,
    candidates,
    applications,
    selectedApplicationId,
    setSelectedApplicationId,
    selectedJobId,
    setSelectedJobId,
    screeningFilter,
    setScreeningFilter,
    saveAIAnalysis,
    confirmReviewTermination,
    rejectReviewSuggestion,
    approveReviewAndSchedule,
    setActivePage,
    advanceApplicationStage,
    recordSkillExecution,
    terminationReasons,
    isDepartmentInScope,
    showToast,
  } = useHRStore();

  const scopedJobs = useMemo(
    () => jobs.filter((j) => isDepartmentInScope(j.departmentId)),
    [jobs, isDepartmentInScope]
  );

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [termModalOpen, setTermModalOpen] = useState(false);
  const [termReason, setTermReason] =
    useState<TerminationReasonCode>("硬性条件不符（经 HR 确认）");
  const [termNote, setTermNote] = useState("");
  const [rejectNote, setRejectNote] = useState("");
  const [rejectModalOpen, setRejectModalOpen] = useState(false);

  const activeJob = scopedJobs.find((j) => j.id === selectedJobId) || scopedJobs[0];

  const jobApplications = useMemo(() => {
    return applications.filter((a) => {
      if (!activeJob) return false;
      if (a.jobId !== activeJob.id) return false;
      if (screeningFilter === "待复核") return a.stage === "待复核";
      if (screeningFilter === "待筛选") return a.stage === "待筛选";
      if (screeningFilter === "高匹配")
        return (a.latestAnalysis?.weightedScore ?? 0) >= 85;
      return true;
    });
  }, [applications, activeJob, screeningFilter]);

  const filterCounts = useMemo(() => {
    const jobApps = activeJob
      ? applications.filter((a) => a.jobId === activeJob.id)
      : [];
    return {
      all: jobApps.length,
      待复核: jobApps.filter((a) => a.stage === "待复核").length,
      待筛选: jobApps.filter((a) => a.stage === "待筛选").length,
      高匹配: jobApps.filter(
        (a) => (a.latestAnalysis?.weightedScore ?? 0) >= 85
      ).length,
    };
  }, [applications, activeJob]);

  const currentApp =
    jobApplications.find((a) => a.id === selectedApplicationId) ||
    applications.find((a) => a.id === selectedApplicationId) ||
    jobApplications[0];

  const currentCandidate = candidates.find((c) => c.id === currentApp?.candidateId);

  const resumeBlocks = useMemo(
    () => toResumeTextBlocks(currentCandidate?.resumeText),
    [currentCandidate?.resumeText]
  );

  const runAIScreeningForApp = async () => {
    if (!activeJob || !currentApp || !currentCandidate) return;

    setAiLoading(true);
    setAiError(null);
    try {
      const { record } = await screenResume(currentApp.id);
      const requiresReview =
        record.reviewStatus === "pending" || record.matchLevel === "pending_review";
      const analysis: AIAnalysis = {
        id: record.id,
        applicationId: record.applicationId,
        dimensions: {
          skill: record.dimensions?.skill ?? 0,
          experience: record.dimensions?.experience ?? 0,
          education: record.dimensions?.education ?? 0,
          portfolioPerformance: record.dimensions?.portfolioPerformance ?? 0,
          industry: record.dimensions?.industry ?? 0,
        },
        weightedScore: record.weightedScore,
        matchLevel: MATCH_LEVEL_LABELS[record.matchLevel] ?? "待人工复核",
        requiresHumanReview: requiresReview,
        highlights: record.highlights,
        risks: record.risks,
        missingInfo: record.missingInfo,
        interviewSuggestions: record.interviewSuggestions,
        modelName: "gemini-4-hydrogen",
        promptVersion: "screen-v2",
        generatedAt: record.generatedAt || formatNow(),
      };

      saveAIAnalysis(currentApp.id, analysis);
      recordSkillExecution({
        taskType: "简历筛选",
        targetName: `${currentCandidate.name} → ${activeJob.title}`,
        model: analysis.modelName,
        promptVersion: analysis.promptVersion,
        status: requiresReview ? "等待人工确认" : "已完成",
      });
      showToast(
        requiresReview
          ? "AI 评估建议人工复核该候选人，已置为「待复核」（未自动淘汰）"
          : `AI 评估完成：综合得分 ${analysis.weightedScore} 分（${analysis.matchLevel}）`
      );
    } catch (err) {
      const errorMessage = resolveErrorMessage(err, "AI 简历筛选失败");
      logger.error(`AI 简历筛选失败: ${errorMessage}`);
      setAiError(errorMessage);
      recordSkillExecution({
        taskType: "简历筛选",
        targetName: `${currentCandidate.name} → ${activeJob.title}`,
        model: "gemini-4-hydrogen",
        promptVersion: "screen-v2",
        status: "已失败",
        errorMessage,
      });
    } finally {
      setAiLoading(false);
    }
  };

  const renderStars = (score: number) => (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`w-3.5 h-3.5 ${
            n <= score ? "fill-amber-400 text-amber-400" : "text-slate-200"
          }`}
        />
      ))}
      <span className="ml-1.5 text-xs font-mono-num text-slate-600">{score}/5</span>
    </div>
  );

  const portfolioLabel =
    activeJob?.jobType === "设计/创意" ? "作品集" : "作品/业绩匹配";

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">AI 简历筛选三栏工作区</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            结合岗位数据库后台评估标准完成五维评分 · 疑似关键门槛不符仅触发「待人工复核」（不自动淘汰）
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={activeJob?.id || ""}
            onChange={(e) => setSelectedJobId(e.target.value)}
            className="h-9 px-3 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-800 outline-none"
          >
            {scopedJobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} · {j.departments?.join("、") || j.departmentName}（{j.status}）
              </option>
            ))}
          </select>

          <button
            onClick={runAIScreeningForApp}
            disabled={aiLoading || !currentApp}
            className="h-9 px-4 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {aiLoading ? "AI 评估执行中…" : "AI 评估当前候选人"}
          </button>
        </div>
      </div>

      {/* Three-Column Linked Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[680px]">
        {/* Column 1: Candidate Queue */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200/80 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">候选人队列</span>
              <span className="font-mono-num text-slate-400">{jobApplications.length} 人</span>
            </div>
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg text-[11px]">
              {(["all", "待复核", "待筛选", "高匹配"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setScreeningFilter(tab)}
                  className={`py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                    screeningFilter === tab
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span className="block">{tab === "all" ? "全部" : tab}</span>
                  <span className="block text-[10px] tabular-nums text-slate-400">
                    {filterCounts[tab]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto thin-scrollbar divide-y divide-slate-100">
            {jobApplications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">当前筛选条件下暂无候选人</div>
            ) : (
              jobApplications.map((app) => {
                const cand = candidates.find((c) => c.id === app.candidateId);
                const selected = app.id === currentApp?.id;
                const score = app.latestAnalysis?.weightedScore;
                return (
                  <button
                    key={app.id}
                    onClick={() => setSelectedApplicationId(app.id)}
                    className={`w-full text-left p-3.5 transition-colors space-y-1.5 ${
                      selected ? "bg-blue-50/80" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {cand?.name || "未知候选人"}
                      </span>
                      <span className="text-xs font-mono-num font-semibold text-slate-700 shrink-0">
                        {app.stage === "待复核"
                          ? "待复核"
                          : score !== null && score !== undefined
                            ? `${score}分`
                            : "未评"}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {cand?.currentCompany} · {cand?.yearsOfExp}年
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span
                        className={
                          app.stage === "待复核"
                            ? "text-amber-600 font-medium"
                            : app.stage === "已终止"
                              ? "text-rose-600 font-medium"
                              : app.stage === "面试中"
                                ? "text-blue-600 font-medium"
                                : "text-slate-500"
                        }
                      >
                        {app.stage}
                      </span>
                      <span className="text-slate-400">
                        {app.latestAnalysis?.matchLevel || "待解析"}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Column 2: Resume & Evidence View */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/80 flex flex-col overflow-hidden">
          {!currentApp || !currentCandidate ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-slate-400">
              <FileSearch className="w-8 h-8 mb-2 text-slate-300" />
              请从左侧队列选择一位候选人查看简历与匹配详情
            </div>
          ) : (
            <>
              <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">{currentCandidate.name}</h2>
                    <span className="text-xs text-slate-500">
                      · {currentCandidate.city} · {currentCandidate.yearsOfExp}年经验
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {currentCandidate.highestEducation} · 来源：{currentCandidate.source}
                  </div>
                </div>
                <span className="text-xs font-medium text-blue-600 shrink-0">
                  {currentApp.stage}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-5">
                {aiError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    {aiError}
                  </div>
                )}

                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    简历正文（{currentCandidate.resumeFileName}）
                  </div>
                  <div className="text-[13px] leading-relaxed text-slate-700 bg-slate-50/90 border border-slate-200/70 rounded-xl p-4 space-y-1.5">
                    {resumeBlocks.length > 0 ? (
                      resumeBlocks.map((block, idx) => (
                        <div
                          key={`${block.kind}-${idx}`}
                          className={RESUME_BLOCK_CLASS[block.kind]}
                        >
                          {block.kind === "bullet" && (
                            <span className="text-slate-400 shrink-0">·</span>
                          )}
                          <span className="break-words">{block.text}</span>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-slate-400">暂无简历正文</div>
                    )}
                  </div>
                </div>

                {currentApp.latestAnalysis?.missingInfo &&
                  currentApp.latestAnalysis.missingInfo.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900 space-y-1">
                      <div className="font-semibold">简历缺失信息提示（AI 禁止脑补推断）：</div>
                      {currentApp.latestAnalysis.missingInfo.map((m, idx) => (
                        <div key={idx}>· {m}</div>
                      ))}
                    </div>
                  )}

                {/* Unified Timeline */}
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2.5">流转与操作时间线</div>
                  <div className="space-y-2.5">
                    {currentApp.timeline.map((tl) => (
                      <div
                        key={tl.id}
                        className="flex items-start justify-between gap-3 text-xs border-b border-slate-100 pb-2 last:border-0"
                      >
                        <div>
                          <div className="font-medium text-slate-800">
                            {tl.operator} · {tl.action}
                            {tl.isAI && <span className="text-indigo-600 ml-1.5">[AI]</span>}
                          </div>
                          <div className="text-slate-500 mt-0.5">{tl.detail}</div>
                        </div>
                        <span className="font-mono-num text-slate-400 shrink-0">{tl.time}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Column 3: Five-Dim Evaluation & Human Review Decision (Hidden DB Must rules never exposed) */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 flex flex-col overflow-hidden">
          {!currentApp ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
              暂无评估内容
            </div>
          ) : !currentApp.latestAnalysis ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <Sparkles className="w-8 h-8 text-indigo-400" />
              <div className="text-sm font-medium text-slate-800">尚未生成 AI 匹配评估</div>
              <p className="text-xs text-slate-500 leading-relaxed">
                将自动结合岗位库后台评估标准对脱敏后的简历进行五维匹配分析，并附上原文依据。
              </p>
              <button
                onClick={runAIScreeningForApp}
                disabled={aiLoading}
                className="px-4 py-2 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium"
              >
                {aiLoading ? "AI 评估中…" : "立即发起 AI 筛选"}
              </button>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto thin-scrollbar p-5 space-y-5">
              {/* Human Review Gate Banner (Natural HR summary only, no internal rule table) */}
              {currentApp.stage === "待复核" && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-amber-900">
                        AI 建议人工复核
                      </div>
                      <p className="text-[11px] text-amber-900/90 leading-relaxed">
                        {currentApp.latestAnalysis.reviewPrompt ||
                          "后台评估发现候选人部分经历或核心硬性条件与岗位要求存在偏差，系统禁止 AI 自动淘汰，请 HR 核对简历原文后决策。"}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => {
                        setTermReason("硬性条件不符（经 HR 确认）");
                        setTermModalOpen(true);
                      }}
                      className="flex-1 min-w-[100px] py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
                    >
                      确认淘汰
                    </button>
                    <button
                      onClick={() => setRejectModalOpen(true)}
                      className="flex-1 min-w-[100px] py-2 px-3 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium"
                    >
                      驳回建议并恢复待筛选
                    </button>
                    <button
                      onClick={() => {
                        approveReviewAndSchedule(
                          currentApp.id,
                          "人工复核通过，进入面试"
                        );
                        setSelectedApplicationId(currentApp.id);
                        setActivePage("rec_pipeline");
                      }}
                      className="flex-1 min-w-[100px] py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                    >
                      通过复核，安排面试
                    </button>
                  </div>
                </div>
              )}

              {/* Score Summary */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="text-xs text-slate-500">综合匹配得分</div>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                    {currentApp.latestAnalysis.weightedScore !== null
                      ? `${currentApp.latestAnalysis.weightedScore} 分`
                      : "待人工复核"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-blue-600">
                    {currentApp.latestAnalysis.matchLevel}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    已按岗位数据库评估标准加权
                  </div>
                </div>
              </div>

              {/* Five-Dimension Breakdown (Clean star ratings, hidden weights stay in DB) */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">五维匹配评估</div>
                {DIM_LABELS.map((d) => {
                  const starVal = currentApp.latestAnalysis!.dimensions[d.key];
                  const label = d.key === "portfolioPerformance" ? portfolioLabel : d.label;
                  return (
                    <div key={d.key} className="flex items-center justify-between text-xs">
                      <span className="text-slate-700">{label}</span>
                      {renderStars(starVal)}
                    </div>
                  );
                })}
              </div>

              {/* Highlights & Risks */}
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-slate-800">匹配亮点</div>
                {currentApp.latestAnalysis.highlights.map((h, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-100 text-slate-700"
                  >
                    <div className="font-medium text-emerald-900">· {h.point}</div>
                    <div className="text-[11px] text-emerald-800/80 mt-0.5">依据：{h.evidence}</div>
                  </div>
                ))}
              </div>

              {currentApp.latestAnalysis.risks.length > 0 && (
                <div className="space-y-2 text-xs">
                  <div className="font-semibold text-slate-800">风险提示</div>
                  {currentApp.latestAnalysis.risks.map((r, i) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-lg bg-rose-50/60 border border-rose-100 text-slate-700"
                    >
                      <div className="font-medium text-rose-900 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> {r.point}
                      </div>
                      <div className="text-[11px] text-rose-800/80 mt-0.5">依据：{r.evidence}</div>
                    </div>
                  ))}
                </div>
              )}

              {currentApp.latestAnalysis.interviewSuggestions.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-800">面试进一步核验建议</div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70 space-y-1 text-slate-600">
                    {currentApp.latestAnalysis.interviewSuggestions.map((s, i) => (
                      <div key={i}>· {s}</div>
                    ))}
                  </div>
                </div>
              )}

              {/* Decision Action Footer */}
              {currentApp.stage !== "待复核" && currentApp.stage !== "已终止" && (
                <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                  <button
                    onClick={() =>
                      advanceApplicationStage(
                        currentApp.id,
                        "面试中",
                        undefined,
                        "HR 复核 AI 评估后推进至面试中"
                      )
                    }
                    className="flex-1 py-2 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 text-white text-xs font-medium"
                  >
                    推进至面试中
                  </button>
                  <button
                    onClick={() => {
                      setTermReason("HR 淘汰");
                      setTermModalOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    淘汰
                  </button>
                </div>
              )}

              {/* Traceability metadata */}
              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400 space-y-0.5 font-mono-num">
                <div>
                  模型 {currentApp.latestAnalysis.modelName} · 提示词{" "}
                  {currentApp.latestAnalysis.promptVersion}
                </div>
                <div>生成时间 {currentApp.latestAnalysis.generatedAt}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirm Termination Modal */}
      {termModalOpen && currentApp && (
        <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">确认终止招聘流程</h3>
            <p className="text-xs text-slate-500">
              终止属于关键不可逆业务动作，必须选择标准终止原因码并填写判断依据。
            </p>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">终止原因码 *</span>
              <select
                value={termReason}
                onChange={(e) => setTermReason(e.target.value as TerminationReasonCode)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {terminationReasons.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700">HR 判断说明 *</span>
              <textarea
                rows={3}
                value={termNote}
                onChange={(e) => setTermNote(e.target.value)}
                placeholder="例如：已核对简历工作年限，确不符合 4 年以上核心开发要求"
                className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setTermModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600"
              >
                取消
              </button>
              <button
                onClick={() => {
                  if (currentApp.stage === "待复核") {
                    confirmReviewTermination(currentApp.id, termReason, termNote);
                  } else {
                    advanceApplicationStage(currentApp.id, "已终止", termReason, termNote);
                  }
                  setTermModalOpen(false);
                  setTermNote("");
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-medium"
              >
                确认终止流程
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject AI Review Suggestion Modal */}
      {rejectModalOpen && currentApp && (
        <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">驳回 AI 复核建议</h3>
            <p className="text-xs text-slate-500">
              驳回后候选人将恢复为「待筛选」状态，并永久保留本次人工驳回原因记录。
            </p>
            <textarea
              rows={3}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="说明为何保留推进资格（例如：候选人有等效大型项目经历）"
              className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRejectModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600"
              >
                取消
              </button>
              <button
                onClick={() => {
                  rejectReviewSuggestion(currentApp.id, rejectNote);
                  setRejectModalOpen(false);
                  setRejectNote("");
                }}
                className="px-4 py-2 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium"
              >
                确认驳回并恢复待筛选
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
