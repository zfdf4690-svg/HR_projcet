import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Columns3,
  Copy,
  FileText,
  List,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useHRStore } from "../context/HRStoreContext";
import { authFetch } from "../lib/authFetch";
import {
  Application,
  ApplicationStage,
  JobPosting,
  JobTypeKey,
  TerminationReasonCode,
} from "../types/hr";
import { maskPhone, maskSalary } from "../utils/masking";
import { JDChatAssistant } from "./JDChatAssistant";

const ALL_STAGES: ApplicationStage[] = [
  "待筛选",
  "筛选中",
  "待复核",
  "面试中",
  "待决策",
  "Offer中",
  "已录用",
  "已终止",
];

export function RecruitmentCoreView({
  mode,
}: {
  mode:
    | "rec_workbench"
    | "rec_requisitions"
    | "rec_jobs"
    | "rec_talent"
    | "rec_pipeline"
    | "rec_interviews"
    | "rec_offers";
}) {
  const {
    enterprise,
    departments,
    requisitions,
    jobs,
    candidates,
    applications,
    questions,
    interviews,
    offers,
    templates,
    terminationReasons,
    selectedJobId,
    setSelectedJobId,
    setSelectedApplicationId,
    setActivePage,
    isDepartmentInScope,
    canViewSalary,
    canViewContact,
    createRequisition,
    saveJobToDB,
    updateJobInDB,
    deleteJobFromDB,
    confirmJobJD,
    addCandidateAndApply,
    confirmCandidateAttribution,
    advanceApplicationStage,
    addQuestionToBank,
    confirmQuestionStatus,
    scheduleInterview,
    submitInterviewEval,
    createOffer,
    updateOfferStatus,
    recordSkillExecution,
    showToast,
  } = useHRStore();

  const scopedReqs = useMemo(
    () => requisitions.filter((r) => isDepartmentInScope(r.departmentId)),
    [requisitions, isDepartmentInScope]
  );
  const scopedJobs = useMemo(
    () => jobs.filter((j) => isDepartmentInScope(j.departmentId)),
    [jobs, isDepartmentInScope]
  );
  const scopedApps = useMemo(
    () => applications.filter((a) => isDepartmentInScope(a.departmentId)),
    [applications, isDepartmentInScope]
  );
  const scopedInterviews = useMemo(
    () => interviews.filter((i) => isDepartmentInScope(i.departmentId)),
    [interviews, isDepartmentInScope]
  );

  // Requisition Form State
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [reqForm, setReqForm] = useState({
    title: "",
    departmentId: "dept-rd",
    jobType: "技术研发" as JobTypeKey,
    headcount: 1,
    urgency: "普通" as "紧急" | "普通",
    expectedOnboardDate: "2025-07-15",
    requester: "周明哲",
    reason: "",
  });

  // Jobs & Explicit JD Editor State
  const activeJob = scopedJobs.find((j) => j.id === selectedJobId) || scopedJobs[0];
  const [jobDraft, setJobDraft] = useState<JobPosting | null>(activeJob || null);
  const [savingJob, setSavingJob] = useState(false);
  const [mdModalOpen, setMdModalOpen] = useState(false);
  const [deleteConfirmJob, setDeleteConfirmJob] = useState<JobPosting | null>(null);
  const [deletingJob, setDeletingJob] = useState(false);

  useEffect(() => {
    setJobDraft(activeJob ? { ...activeJob } : null);
  }, [activeJob]);

  // Talent Pool State
  const [candModalOpen, setCandModalOpen] = useState(false);
  const [candSearch, setCandSearch] = useState("");
  const [candForm, setCandForm] = useState({
    name: "",
    phone: "",
    email: "",
    city: "杭州",
    currentCompany: "",
    currentTitle: "",
    yearsOfExp: 3,
    highestEducation: "本科",
    school: "",
    expectedSalary: "25k",
    source: "BOSS直聘" as const,
    resumeText: "",
    jobId: scopedJobs[0]?.id || "",
  });
  const [attributionMap, setAttributionMap] = useState<Record<string, string>>({});

  // Pipeline View State
  const [pipelineView, setPipelineView] = useState<"board" | "list">("board");
  const [termTargetApp, setTermTargetApp] = useState<Application | null>(null);
  const [termReason, setTermReason] = useState<TerminationReasonCode>("HR 淘汰");
  const [termNote, setTermNote] = useState("");

  // Interviews & Question Bank State
  const [intTab, setIntTab] = useState<"list" | "bank">("list");
  const [evalTargetId, setEvalTargetId] = useState<string | null>(null);
  const [evalForm, setEvalForm] = useState({
    rating: 4,
    practiceScore: 4,
    result: "通过" as "通过" | "不通过" | "待定",
    feedback: "",
  });
  const [qGenOpen, setQGenOpen] = useState(false);
  const [qGenAppId, setQGenAppId] = useState(scopedApps[0]?.id || "");
  const [qGenRound, setQGenRound] = useState<"初面" | "复面" | "终面" | "实操评测">("初面");
  const [qGenLoading, setQGenLoading] = useState(false);
  const [generatedQuestions, setGeneratedQuestions] = useState<
    Array<{ category: string; question: string; focusPoint: string; followUpHint: string }>
  >([]);
  const [generatedPractice, setGeneratedPractice] = useState<{
    title: string;
    format: string;
    prompt: string;
    evaluationCriteria: string;
  } | null>(null);
  const [schedOpen, setSchedOpen] = useState(false);
  const [schedForm, setSchedForm] = useState({
    applicationId: scopedApps[0]?.id || "",
    round: "初面" as "初面" | "复面" | "终面" | "实操评测",
    format: "视频面试" as "视频面试" | "现场面试" | "实操评测",
    interviewerName: "赵子昂",
    scheduledTime: "2025-06-10 14:00",
  });

  // Offer Create State
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [offerForm, setOfferForm] = useState({
    applicationId: scopedApps.find((a) => a.stage === "待决策")?.id || scopedApps[0]?.id || "",
    monthlySalary: 32000,
    months: 14,
    onboardDate: "2025-07-01",
  });

  // 1. Recruitment Workbench
  if (mode === "rec_workbench") {
    const mustPending = scopedApps.filter((a) => a.stage === "待复核");
    const aiDraftJobs = scopedJobs.filter((j) => j.aiContentStatus === "AI 草稿");
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">招聘工作台</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              聚合当前负责岗位的招聘漏斗、AI 待复核建议与草稿确认入口
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActivePage("rec_screening")}
              className="px-3.5 py-2 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium"
            >
              进入 AI 筛选工作区
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "招聘中岗位", val: scopedJobs.filter((j) => j.status === "招聘中").length, action: () => setActivePage("rec_jobs") },
            { label: "待人工复核", val: mustPending.length, action: () => setActivePage("rec_screening") },
            { label: "AI JD 草稿待确认", val: aiDraftJobs.length, action: () => setActivePage("rec_jobs") },
            { label: "待执行面试", val: scopedInterviews.filter((i) => i.status !== "已评价").length, action: () => setActivePage("rec_interviews") },
          ].map((c) => (
            <button
              key={c.label}
              onClick={c.action}
              className="text-left bg-white rounded-xl border border-slate-200/80 p-4 hover:border-blue-300 transition-colors"
            >
              <div className="text-xs text-slate-500">{c.label}</div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{c.val}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">在招岗位推进概览</h2>
              <button onClick={() => setActivePage("rec_jobs")} className="text-xs text-blue-600">
                管理岗位
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {scopedJobs.map((j) => {
                const count = scopedApps.filter((a) => a.jobId === j.id).length;
                return (
                  <div key={j.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-slate-900">
                        {j.title}{" "}
                        <span className="text-slate-400">· {j.aiContentStatus}</span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {j.departments?.join("、") || j.departmentName} · {j.location} · {j.status}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedJobId(j.id);
                        setActivePage("rec_screening");
                      }}
                      className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-blue-50 hover:text-blue-700 font-medium text-slate-700 tabular-nums"
                    >
                      {count} 份申请 →
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">待 HR 人工复核队列</h2>
              <button onClick={() => setActivePage("rec_screening")} className="text-xs text-blue-600">
                前往复核
              </button>
            </div>
            {mustPending.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">当前无待人工复核的候选人</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {mustPending.map((a) => {
                  const cand = candidates.find((c) => c.id === a.candidateId);
                  return (
                    <div key={a.id} className="py-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-medium text-slate-900">
                          {cand?.name} · {a.jobTitle}
                        </div>
                        <div className="text-amber-700 mt-0.5">
                          AI 建议人工复核候选人核心匹配条件，等待 HR 确认或驳回
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setSelectedJobId(a.jobId);
                          setSelectedApplicationId(a.id);
                          setActivePage("rec_screening");
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-medium"
                      >
                        去复核
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. Recruitment Requisitions
  if (mode === "rec_requisitions") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">招聘需求</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              用人部门发起编制与用人需求，经审批流通过后关联开放岗位与 JD
            </p>
          </div>
          <button
            onClick={() => setReqModalOpen(true)}
            className="px-4 py-2 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            发起招聘需求
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                <th className="py-3 px-4">需求单号</th>
                <th className="py-3 px-4">岗位名称 · 部门</th>
                <th className="py-3 px-4">岗位类型</th>
                <th className="py-3 px-4 text-right">编制 / 已录</th>
                <th className="py-3 px-4">期望到岗</th>
                <th className="py-3 px-4">申请人</th>
                <th className="py-3 px-4">审批状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {scopedReqs.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/80">
                  <td className="py-3 px-4 font-mono-num text-xs text-slate-500">{r.code}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">
                      {r.title}
                      {r.urgency === "紧急" && (
                        <span className="ml-2 text-[11px] text-rose-600 font-medium">· 紧急</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">{r.departmentName}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{r.jobType}</td>
                  <td className="py-3 px-4 text-right font-mono-num">
                    {r.filledCount} / {r.headcount}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-xs text-slate-600">
                    {r.expectedOnboardDate}
                  </td>
                  <td className="py-3 px-4 text-slate-700">{r.requester}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-xs font-medium ${
                        r.approvalStatus === "已通过"
                          ? "text-emerald-600"
                          : r.approvalStatus === "审批中"
                            ? "text-amber-600"
                            : "text-rose-600"
                      }`}
                    >
                      {r.approvalStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {reqModalOpen && (
          <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const dept = departments.find((d) => d.id === reqForm.departmentId);
                createRequisition({
                  ...reqForm,
                  departmentName: dept?.name || "产品研发部",
                });
                setReqModalOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">新建招聘需求</h3>
                <button type="button" onClick={() => setReqModalOpen(false)} className="text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="col-span-2 space-y-1">
                  <span className="font-medium text-slate-700">岗位名称 *</span>
                  <input
                    required
                    value={reqForm.title}
                    onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })}
                    placeholder="例如：前端架构师"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">用人部门</span>
                  <select
                    value={reqForm.departmentId}
                    onChange={(e) => setReqForm({ ...reqForm, departmentId: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    {departments
                      .filter((d) => d.parentId !== null)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">岗位类型模板</span>
                  <select
                    value={reqForm.jobType}
                    onChange={(e) => setReqForm({ ...reqForm, jobType: e.target.value as JobTypeKey })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    {templates.map((t) => (
                      <option key={t.type} value={t.type}>
                        {t.type}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">需求人数</span>
                  <input
                    type="number"
                    min={1}
                    value={reqForm.headcount}
                    onChange={(e) => setReqForm({ ...reqForm, headcount: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">期望到岗日期</span>
                  <input
                    type="date"
                    value={reqForm.expectedOnboardDate}
                    onChange={(e) => setReqForm({ ...reqForm, expectedOnboardDate: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                </label>
                <label className="col-span-2 space-y-1">
                  <span className="font-medium text-slate-700">用人原因说明 *</span>
                  <textarea
                    required
                    rows={2}
                    value={reqForm.reason}
                    onChange={(e) => setReqForm({ ...reqForm, reason: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setReqModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs">
                  取消
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium">
                  提交并进入审批流
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 3. Jobs & JD + Conversational AI Recruit-JD Assistant (Explicit JD Only; Implicit/Must Hidden in DB)
  if (mode === "rec_jobs") {
    const enabledDepts = departments.filter((d) => d.parentId !== null && d.status === "启用");

    const handleSaveExplicitJob = async () => {
      if (!jobDraft) return;
      setSavingJob(true);
      try {
        const primaryDeptName = jobDraft.departments?.[0] || jobDraft.departmentName;
        const matchedDept = departments.find((d) => d.name === primaryDeptName);
        const updated = await updateJobInDB(jobDraft.id, {
          ...jobDraft,
          departmentId: matchedDept?.id || jobDraft.departmentId,
          departmentName: primaryDeptName,
        });
        if (updated) {
          showToast(`已保存岗位「${updated.title}」的显性 JD 修改`);
        }
      } finally {
        setSavingJob(false);
      }
    };

    const handleCopyPlainText = async () => {
      if (!activeJob) return;
      try {
        const r = await authFetch(`/api/jobs/${activeJob.id}/plain-text`);
        if (r.ok) {
          const data = await r.json();
          if (data.plainText) {
            navigator.clipboard?.writeText(data.plainText);
            showToast("已复制纯文本对外发布版 JD");
            return;
          }
        }
      } catch {
        // fallback below
      }
      const fallback = `【招聘职位】${activeJob.title}\n【工作地点】${activeJob.location}｜${activeJob.employmentType}｜招 ${activeJob.headcount} 人\n【薪资范围】${activeJob.salaryRange}\n\n【职位简介】\n${activeJob.summary}\n\n【岗位职责】\n${activeJob.responsibilities.map((r, i) => `${i + 1}. ${r}`).join("\n")}\n\n【任职要求 - 必须条件】\n${activeJob.mustRequirements.map((r, i) => `${i + 1}. ${r}`).join("\n")}`;
      navigator.clipboard?.writeText(fallback);
      showToast("已复制纯文本对外发布版 JD");
    };

    const handleQuickCreateBlankJob = async () => {
      const created = await saveJobToDB({
        title: "待完善新岗位",
        departments: [enabledDepts[0]?.name || "产品研发部"],
        departmentId: enabledDepts[0]?.id || "dept-rd",
        departmentName: enabledDepts[0]?.name || "产品研发部",
        jobType: "产品/运营",
        location: "杭州",
        employmentType: "全职",
        headcount: 1,
        reportTo: "部门负责人",
        salaryRange: "面议",
        summary: "请通过右侧「对话式 AI 招聘助理」或直接编辑完善本岗位职责与要求。",
        responsibilities: ["请补充核心工作职责"],
        mustRequirements: ["请补充必须条件"],
        preferredRequirements: [],
        companyIntro: enterprise.fields.find((f) => f.key === "mainBusiness")?.value || "",
        benefits: "六险一金、年度体检、带薪年假",
        status: "待发布",
        aiContentStatus: "人工创建",
      });
      if (created) {
        showToast("已新增岗位草稿，可立即编辑或通过右侧对话完善");
      }
    };

    // Strip internal section II (implicit rules) if viewing explicit markdown preview
    const explicitMarkdownOnly = (activeJob?.jdMarkdownDoc || "").split(
      /\n---\s*\n+##\s*二、隐性规则/
    )[0];

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">岗位与 JD</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              右侧支持基于企业画像与 6 类模板的对话式 AI 建岗与 JD 维护，确认后写入岗位库；后台隐性评估规则加密存库不在页面展示
            </p>
          </div>
          <button
            type="button"
            onClick={handleQuickCreateBlankJob}
            className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            快速新建空白岗位
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Job List */}
          <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
            {scopedJobs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">暂无岗位，可点击右上角快速新建或通过右侧对话开岗</div>
            ) : (
              scopedJobs.map((j) => (
                <div
                  key={j.id}
                  onClick={() => setSelectedJobId(j.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setSelectedJobId(j.id);
                  }}
                  className={`group w-full text-left p-4 transition-colors space-y-1.5 cursor-pointer ${
                    j.id === activeJob?.id ? "bg-blue-50/80" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">{j.title}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[11px] font-medium ${
                          j.status === "招聘中"
                            ? "text-emerald-600"
                            : j.status === "暂停招聘"
                              ? "text-amber-600"
                              : "text-slate-400"
                        }`}
                      >
                        {j.status}
                      </span>
                      <button
                        type="button"
                        title="删除该岗位 JD"
                        aria-label={`删除岗位 ${j.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirmJob(j);
                        }}
                        className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {(j.departments || [j.departmentName]).join("、")} · {j.jobType}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{j.location} · 招 {j.headcount} 人</span>
                    <span className={j.aiContentStatus === "AI 草稿" ? "text-amber-600" : ""}>
                      {j.aiContentStatus}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Center Explicit JD Editor */}
          {jobDraft && activeJob && (
            <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/80 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900 truncate">
                      {jobDraft.title}
                    </h2>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        activeJob.aiContentStatus === "AI 草稿" ? "text-amber-600" : "text-emerald-600"
                      }`}
                    >
                      · {activeJob.aiContentStatus}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 font-mono-num">
                    {activeJob.jdVersion} · 上下文快照 {activeJob.contextSnapshotVersion} · 更新于{" "}
                    {activeJob.updatedAt}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyPlainText}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" /> 导出纯文本
                  </button>
                  {explicitMarkdownOnly && (
                    <button
                      type="button"
                      onClick={() => setMdModalOpen(true)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                    >
                      <FileText className="w-3.5 h-3.5" /> 需求文档
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmJob(activeJob)}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 删除
                  </button>
                  <button
                    type="button"
                    disabled={savingJob}
                    onClick={handleSaveExplicitJob}
                    className="px-3 py-1.5 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingJob ? "保存中…" : "保存修改"}
                  </button>
                  {activeJob.aiContentStatus === "AI 草稿" && (
                    <button
                      type="button"
                      onClick={() => confirmJobJD(activeJob.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> 确认发布
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">岗位名称</span>
                    <input
                      value={jobDraft.title}
                      onChange={(e) => setJobDraft({ ...jobDraft, title: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">岗位类型</span>
                    <select
                      value={jobDraft.jobType}
                      onChange={(e) =>
                        setJobDraft({ ...jobDraft, jobType: e.target.value as JobTypeKey })
                      }
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs bg-white"
                    >
                      {templates.map((t) => (
                        <option key={t.type} value={t.type}>
                          {t.type}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Multi-select Departments */}
                <div className="space-y-1.5">
                  <span className="font-medium text-slate-700 block">所属部门（可多选）</span>
                  <div className="flex flex-wrap gap-1.5">
                    {enabledDepts.map((dept) => {
                      const active = (jobDraft.departments || []).includes(dept.name);
                      return (
                        <button
                          key={dept.id}
                          type="button"
                          onClick={() => {
                            const curr = jobDraft.departments || [];
                            const next = active
                              ? curr.length > 1
                                ? curr.filter((n) => n !== dept.name)
                                : curr
                              : [...curr, dept.name];
                            setJobDraft({
                              ...jobDraft,
                              departments: next,
                              departmentName: next[0] || jobDraft.departmentName,
                            });
                          }}
                          className={`px-2.5 py-1 rounded-md border text-[11px] transition-colors ${
                            active
                              ? "bg-blue-50 border-blue-300 text-blue-700 font-medium"
                              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {dept.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">工作城市</span>
                    <input
                      value={jobDraft.location}
                      onChange={(e) => setJobDraft({ ...jobDraft, location: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">用工类型</span>
                    <select
                      value={jobDraft.employmentType}
                      onChange={(e) =>
                        setJobDraft({
                          ...jobDraft,
                          employmentType: e.target.value as JobPosting["employmentType"],
                        })
                      }
                      className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs bg-white"
                    >
                      <option value="全职">全职</option>
                      <option value="兼职">兼职</option>
                      <option value="实习">实习</option>
                      <option value="外包">外包</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">招聘人数</span>
                    <input
                      type="number"
                      min={1}
                      value={jobDraft.headcount}
                      onChange={(e) =>
                        setJobDraft({ ...jobDraft, headcount: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-mono-num"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">汇报对象</span>
                    <input
                      value={jobDraft.reportTo}
                      onChange={(e) => setJobDraft({ ...jobDraft, reportTo: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">薪资范围</span>
                    <input
                      value={canViewSalary ? jobDraft.salaryRange : maskSalary(jobDraft.salaryRange)}
                      disabled={!canViewSalary}
                      onChange={(e) => setJobDraft({ ...jobDraft, salaryRange: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg border border-slate-200 text-xs disabled:bg-slate-50"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-slate-700">招聘状态</span>
                    <select
                      value={jobDraft.status}
                      onChange={(e) =>
                        setJobDraft({
                          ...jobDraft,
                          status: e.target.value as JobPosting["status"],
                        })
                      }
                      className="w-full h-8 px-2 rounded-lg border border-slate-200 text-xs bg-white"
                    >
                      <option value="待发布">待发布</option>
                      <option value="招聘中">招聘中</option>
                      <option value="暂停招聘">暂停招聘</option>
                      <option value="已完成">已完成</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">职位简介</span>
                  <textarea
                    rows={2}
                    value={jobDraft.summary}
                    onChange={(e) => setJobDraft({ ...jobDraft, summary: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-200 text-xs leading-relaxed"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">岗位职责（每行一条，建议 5–8 条）</span>
                  <textarea
                    rows={5}
                    value={(jobDraft.responsibilities || []).join("\n")}
                    onChange={(e) =>
                      setJobDraft({
                        ...jobDraft,
                        responsibilities: e.target.value
                          .split("\n")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-200 text-xs leading-relaxed"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">必须条件（每行一条）</span>
                    <textarea
                      rows={4}
                      value={(jobDraft.mustRequirements || []).join("\n")}
                      onChange={(e) =>
                        setJobDraft({
                          ...jobDraft,
                          mustRequirements: e.target.value
                            .split("\n")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-200 text-xs leading-relaxed"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">优先加分项（每行一条）</span>
                    <textarea
                      rows={4}
                      value={(jobDraft.preferredRequirements || []).join("\n")}
                      onChange={(e) =>
                        setJobDraft({
                          ...jobDraft,
                          preferredRequirements: e.target.value
                            .split("\n")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-200 text-xs leading-relaxed"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">公司简介</span>
                    <textarea
                      rows={2}
                      value={jobDraft.companyIntro}
                      onChange={(e) => setJobDraft({ ...jobDraft, companyIntro: e.target.value })}
                      className="w-full p-2 rounded-lg border border-slate-200 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">福利待遇</span>
                    <textarea
                      rows={2}
                      value={jobDraft.benefits}
                      onChange={(e) => setJobDraft({ ...jobDraft, benefits: e.target.value })}
                      className="w-full p-2 rounded-lg border border-slate-200 text-xs"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Right Conversational AI JD Assistant (Recruit-JD Skill) */}
          <div className="lg:col-span-4">
            <JDChatAssistant activeJob={activeJob} />
          </div>
        </div>

        {/* Explicit-only Requirement Document Modal */}
        {mdModalOpen && activeJob && (
          <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">
                  对外招聘需求文档 · {activeJob.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setMdModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <pre className="flex-1 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg p-4">
                {explicitMarkdownOnly}
              </pre>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(explicitMarkdownOnly);
                    showToast("已复制需求文档内容");
                  }}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> 复制文档
                </button>
                <button
                  type="button"
                  onClick={() => setMdModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium"
                >
                  关闭
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Job Confirmation Modal */}
        {deleteConfirmJob && (
          <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">确认删除岗位与 JD</h3>
                <button
                  type="button"
                  onClick={() => setDeleteConfirmJob(null)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                确定要从岗位库中删除「<strong className="text-slate-900">{deleteConfirmJob.title}</strong>」吗？删除后将同步移除该岗位的显性 JD 与后台筛选配置，且不可恢复。
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deletingJob}
                  onClick={() => setDeleteConfirmJob(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={deletingJob}
                  onClick={async () => {
                    setDeletingJob(true);
                    try {
                      const ok = await deleteJobFromDB(deleteConfirmJob.id);
                      if (ok) setDeleteConfirmJob(null);
                    } finally {
                      setDeletingJob(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-medium"
                >
                  {deletingJob ? "删除中…" : "确认删除"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 4. Talent Pool (Duplicate warning + manual job attribution confirmation)
  if (mode === "rec_talent") {
    const filteredCands = candidates.filter((c) => {
      const q = candSearch.trim().toLowerCase();
      return (
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.currentCompany.toLowerCase().includes(q) ||
        c.currentTitle.toLowerCase().includes(q)
      );
    });

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">人才库（含简历解析与去重）</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              支持简历入库解析、手机号/邮箱自动判重、及多岗位归属人工确认
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <input
              value={candSearch}
              onChange={(e) => setCandSearch(e.target.value)}
              placeholder="搜索候选人姓名、公司…"
              className="h-9 px-3 rounded-lg bg-white border border-slate-200 text-xs w-56 outline-none"
            />
            <button
              onClick={() => setCandModalOpen(true)}
              className="h-9 px-4 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              录入 / 上传简历
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                <th className="py-3 px-4">候选人</th>
                <th className="py-3 px-4">当前公司 · 职位</th>
                <th className="py-3 px-4">学历 / 年限</th>
                <th className="py-3 px-4">期望薪资 / 联系方式</th>
                <th className="py-3 px-4">解析状态 / 去重提示</th>
                <th className="py-3 px-4">岗位归属操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {filteredCands.map((cand) => {
                const candApps = applications.filter((a) => a.candidateId === cand.id);
                const selectedAttrJob = attributionMap[cand.id] || scopedJobs[0]?.id || "";
                return (
                  <tr key={cand.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{cand.name}</div>
                      <div className="text-xs text-slate-500">
                        {cand.city} · {cand.source}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{cand.currentTitle}</div>
                      <div className="text-xs text-slate-500">{cand.currentCompany}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{cand.highestEducation}</div>
                      <div className="font-mono-num text-slate-400 mt-0.5">{cand.yearsOfExp} 年经验</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-num text-slate-700">
                      <div>{canViewSalary ? cand.expectedSalary : "**k (受限)"}</div>
                      <div className="text-slate-400 mt-0.5">
                        {canViewContact ? maskPhone(cand.phone) : "无联系权限"}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className={cand.parseStatus === "已核验" ? "text-emerald-600 font-medium" : "text-amber-600 font-medium"}>
                        {cand.parseStatus}
                      </div>
                      {cand.duplicateOfId && (
                        <div className="text-rose-600 flex items-center gap-1 mt-0.5">
                          <AlertCircle className="w-3 h-3" /> 疑似重复候选人
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={selectedAttrJob}
                          onChange={(e) =>
                            setAttributionMap((prev) => ({ ...prev, [cand.id]: e.target.value }))
                          }
                          className="h-7 px-2 rounded border border-slate-200 bg-white max-w-[130px]"
                        >
                          {scopedJobs.map((j) => (
                            <option key={j.id} value={j.id}>
                              {j.title}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => confirmCandidateAttribution(cand.id, selectedAttrJob)}
                          className="px-2.5 h-7 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium whitespace-nowrap"
                        >
                          确认归属
                        </button>
                      </div>
                      {candApps.length > 0 && (
                        <div className="text-[11px] text-slate-400 mt-1">
                          已关联：{candApps.map((a) => `${a.jobTitle}(${a.stage})`).join("、")}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {candModalOpen && (
          <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCandidateAndApply(
                  {
                    name: candForm.name,
                    phone: candForm.phone,
                    email: candForm.email,
                    city: candForm.city,
                    currentCompany: candForm.currentCompany,
                    currentTitle: candForm.currentTitle,
                    yearsOfExp: Number(candForm.yearsOfExp),
                    highestEducation: candForm.highestEducation,
                    school: candForm.school,
                    expectedSalary: candForm.expectedSalary,
                    source: candForm.source,
                    resumeFileName: `${candForm.name}_简历.pdf`,
                    resumeText: candForm.resumeText,
                    parsedHighlights: ["人工录入/上传待 AI 进一步评估"],
                    parseStatus: "待核验",
                  },
                  candForm.jobId || undefined
                );
                setCandModalOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">录入候选人简历（自动去重检测）</h3>
                <button type="button" onClick={() => setCandModalOpen(false)} className="text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">姓名 *</span>
                  <input required value={candForm.name} onChange={(e) => setCandForm({ ...candForm, name: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">手机号 *</span>
                  <input required value={candForm.phone} onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">邮箱</span>
                  <input value={candForm.email} onChange={(e) => setCandForm({ ...candForm, email: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">所在城市</span>
                  <input value={candForm.city} onChange={(e) => setCandForm({ ...candForm, city: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">当前公司</span>
                  <input value={candForm.currentCompany} onChange={(e) => setCandForm({ ...candForm, currentCompany: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">当前职位</span>
                  <input value={candForm.currentTitle} onChange={(e) => setCandForm({ ...candForm, currentTitle: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm" />
                </label>
                <label className="col-span-2 space-y-1">
                  <span className="font-medium text-slate-700">人工确认归属岗位</span>
                  <select value={candForm.jobId} onChange={(e) => setCandForm({ ...candForm, jobId: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm bg-white">
                    {scopedJobs.map((j) => (
                      <option key={j.id} value={j.id}>{j.title}（{j.departmentName}）</option>
                    ))}
                  </select>
                </label>
                <label className="col-span-2 space-y-1">
                  <span className="font-medium text-slate-700">简历正文 *</span>
                  <textarea required rows={4} value={candForm.resumeText} onChange={(e) => setCandForm({ ...candForm, resumeText: e.target.value })} placeholder="粘贴简历内容，供 AI 筛选引擎核验原文证据" className="w-full p-2.5 rounded-lg border border-slate-200 text-sm" />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCandModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs">取消</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium">保存并入库</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 5. Recruitment Pipeline (9-stage Kanban + list toggle)
  if (mode === "rec_pipeline") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">招聘流程看板</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              统一 9 阶段 Application 状态机 · 终止流程强制选择标准原因码并留痕
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg text-xs">
            <button
              onClick={() => setPipelineView("board")}
              className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1 ${
                pipelineView === "board" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" /> 看板视图
            </button>
            <button
              onClick={() => setPipelineView("list")}
              className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1 ${
                pipelineView === "list" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              <List className="w-3.5 h-3.5" /> 列表视图
            </button>
          </div>
        </div>

        {pipelineView === "board" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {ALL_STAGES.map((stage) => {
              const items = scopedApps.filter((a) => a.stage === stage);
              return (
                <div key={stage} className="bg-white rounded-xl border border-slate-200/80 p-3.5 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-semibold text-slate-800">{stage}</span>
                    <span className="text-xs font-mono-num text-slate-400">{items.length}</span>
                  </div>
                  <div className="space-y-2.5 min-h-[120px]">
                    {items.length === 0 ? (
                      <div className="text-[11px] text-slate-400 py-6 text-center">暂无申请</div>
                    ) : (
                      items.map((a) => {
                        const cand = candidates.find((c) => c.id === a.candidateId);
                        return (
                          <div key={a.id} className="p-3 rounded-lg bg-slate-50/90 border border-slate-200/70 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-900">{cand?.name}</span>
                              {a.latestAnalysis?.weightedScore && (
                                <span className="font-mono-num text-blue-600 font-semibold">
                                  {a.latestAnalysis.weightedScore}分
                                </span>
                              )}
                            </div>
                            <div className="text-slate-500">{a.jobTitle}</div>
                            {a.terminationReason && (
                              <div className="text-[11px] text-rose-600">原因：{a.terminationReason}</div>
                            )}
                            <div className="flex items-center justify-between pt-1">
                              <button
                                onClick={() => {
                                  setSelectedJobId(a.jobId);
                                  setSelectedApplicationId(a.id);
                                  setActivePage("rec_screening");
                                }}
                                className="text-blue-600 hover:underline"
                              >
                                查看评估
                              </button>
                              {stage !== "已终止" && stage !== "已录用" && (
                                <select
                                  value=""
                                  onChange={(e) => {
                                    const next = e.target.value as ApplicationStage;
                                    if (!next) return;
                                    if (next === "已终止") {
                                      setTermTargetApp(a);
                                    } else {
                                      advanceApplicationStage(a.id, next);
                                    }
                                  }}
                                  className="h-6 px-1.5 rounded border border-slate-200 bg-white text-[11px]"
                                >
                                  <option value="">流转…</option>
                                  {ALL_STAGES.filter((s) => s !== stage).map((s) => (
                                    <option key={s} value={s}>
                                      → {s}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                  <th className="py-3 px-4">候选人</th>
                  <th className="py-3 px-4">应聘岗位</th>
                  <th className="py-3 px-4">当前阶段</th>
                  <th className="py-3 px-4">AI 综合分</th>
                  <th className="py-3 px-4">更新时间</th>
                  <th className="py-3 px-4">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {scopedApps.map((a) => {
                  const cand = candidates.find((c) => c.id === a.candidateId);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">{cand?.name}</td>
                      <td className="py-3 px-4 text-slate-700">{a.jobTitle}</td>
                      <td className="py-3 px-4 text-xs font-medium text-blue-600">{a.stage}</td>
                      <td className="py-3 px-4 font-mono-num">
                        {a.latestAnalysis?.weightedScore ?? "—"}
                      </td>
                      <td className="py-3 px-4 font-mono-num text-xs text-slate-500">{a.updatedAt}</td>
                      <td className="py-3 px-4 text-xs">
                        <button
                          onClick={() => {
                            setSelectedJobId(a.jobId);
                            setSelectedApplicationId(a.id);
                            setActivePage("rec_screening");
                          }}
                          className="text-blue-600 hover:underline mr-3"
                        >
                          评估详情
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {termTargetApp && (
          <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900">终止流程原因确认</h3>
              <select
                value={termReason}
                onChange={(e) => setTermReason(e.target.value as TerminationReasonCode)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                {terminationReasons.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <textarea
                rows={3}
                value={termNote}
                onChange={(e) => setTermNote(e.target.value)}
                placeholder="填写终止原因备注"
                className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setTermTargetApp(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs">取消</button>
                <button
                  onClick={() => {
                    advanceApplicationStage(termTargetApp.id, "已终止", termReason, termNote);
                    setTermTargetApp(null);
                    setTermNote("");
                  }}
                  className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-medium"
                >
                  确认终止
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 6. Interviews & Question Bank + Practical Task + AI Question Generation
  if (mode === "rec_interviews") {
    const handleGenerateQuestions = async () => {
      const app = applications.find((a) => a.id === qGenAppId);
      const cand = candidates.find((c) => c.id === app?.candidateId);
      const job = jobs.find((j) => j.id === app?.jobId);
      if (!app || !cand || !job) return;

      setQGenLoading(true);
      try {
        const risks = app.latestAnalysis?.risks.map((r) => r.point) || [];
        const lowDims = app.latestAnalysis
          ? Object.entries(app.latestAnalysis.dimensions)
              .filter(([, v]) => v < 3)
              .map(([k]) => k)
          : [];

        const resp = await authFetch("/api/ai/generate-questions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobId: job.id,
            jobTitle: job.title,
            jobType: job.jobType,
            round: qGenRound,
            candidateSummary: `${cand.currentCompany} ${cand.currentTitle}，${cand.yearsOfExp}年经验。亮点：${cand.parsedHighlights.join("；")}`,
            risks,
            lowDims,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          showToast(data.error || "AI 生成面试题失败", "error");
          return;
        }
        setGeneratedQuestions(data.questions || []);
        setGeneratedPractice(data.practiceTask || null);
        recordSkillExecution({
          taskType: "面试题生成",
          targetName: `${cand.name} · ${job.title}（${qGenRound}）`,
          model: data.meta?.model || "gemini-4-hydrogen",
          promptVersion: data.meta?.promptVersion || "interview-q-v1.1",
          status: "等待人工确认",
        });
        showToast("已生成针对性面试题与实操方案，请面试官确认后入库");
      } catch {
        showToast("网络请求异常", "error");
      } finally {
        setQGenLoading(false);
      }
    };

    const evalTarget = scopedInterviews.find((i) => i.id === evalTargetId);

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">面试管理与题库（含实操环节）</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              支持「实操评测」轮次 · AI 依据候选人风险点与低分维度出题，经面试官确认后入库复用
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setQGenOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" /> AI 面试题生成
            </button>
            <button
              onClick={() => setSchedOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5" /> 安排面试
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit text-xs">
          <button
            onClick={() => setIntTab("list")}
            className={`px-3.5 py-1.5 rounded-md font-medium flex items-center gap-1.5 ${
              intTab === "list" ? "bg-slate-900 text-white" : "text-slate-600"
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" /> 面试安排与评价 ({scopedInterviews.length})
          </button>
          <button
            onClick={() => setIntTab("bank")}
            className={`px-3.5 py-1.5 rounded-md font-medium flex items-center gap-1.5 ${
              intTab === "bank" ? "bg-slate-900 text-white" : "text-slate-600"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" /> 企业题库 ({questions.length})
          </button>
        </div>

        {intTab === "list" ? (
          <div className="space-y-3">
            {scopedInterviews.map((inv) => (
              <div key={inv.id} className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-semibold text-slate-900">{inv.candidateName}</span>
                      <span className="text-xs text-slate-500">· {inv.jobTitle}</span>
                      <span className="text-xs font-medium text-blue-600">· {inv.round}（{inv.format}）</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1 font-mono-num">
                      面试官：{inv.interviewerName} · 预约时间：{inv.scheduledTime}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-medium ${
                        inv.status === "已评价" ? "text-emerald-600" : "text-amber-600"
                      }`}
                    >
                      {inv.status}
                      {inv.result ? `（${inv.result} · ${inv.rating}星）` : ""}
                    </span>
                    <button
                      onClick={() => {
                        setEvalTargetId(inv.id);
                        setEvalForm({
                          rating: inv.rating || 4,
                          practiceScore: inv.practiceScore || 4,
                          result: inv.result || "通过",
                          feedback: inv.feedback || "",
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                    >
                      {inv.status === "已评价" ? "补充/修改评价" : "填写评价"}
                    </button>
                  </div>
                </div>

                {inv.practiceTaskTitle && (
                  <div className="p-3 rounded-lg bg-indigo-50/60 border border-indigo-100 text-xs">
                    <div className="font-semibold text-indigo-900">实操评测：{inv.practiceTaskTitle}</div>
                    <div className="text-indigo-800 mt-0.5">{inv.practiceTaskPrompt}</div>
                  </div>
                )}

                {inv.feedback && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-700">
                    评价反馈：{inv.feedback}（历史记录共 {inv.evaluationHistory.length} 版）
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200/80 divide-y divide-slate-100">
            {questions.map((q) => (
              <div key={q.id} className="p-5 flex items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-blue-600">{q.category}</span>
                    <span>· 适用：{q.jobTypes.join("、")}</span>
                    <span>· {q.round}</span>
                    <span className="font-mono-num">· 已使用 {q.usageCount} 次</span>
                  </div>
                  <div className="text-sm font-medium text-slate-900">{q.question}</div>
                  <div className="text-xs text-slate-600">考察点：{q.focusPoint}</div>
                  <div className="text-xs text-slate-500">追问建议：{q.followUpHint}</div>
                </div>
                <button
                  onClick={() => confirmQuestionStatus(q.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 ${
                    q.status === "已入库"
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-[#2E6CF6] text-white"
                  }`}
                >
                  {q.status === "已入库" ? "已入库 (+1使用)" : "确认入库"}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Evaluation Modal */}
        {evalTarget && (
          <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900">
                面试评价 · {evalTarget.candidateName}（{evalTarget.round}）
              </h3>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">综合评分 (1-5)</span>
                  <input type="number" min={1} max={5} value={evalForm.rating} onChange={(e) => setEvalForm({ ...evalForm, rating: Number(e.target.value) })} className="w-full h-9 px-2.5 rounded-lg border border-slate-200" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">实操评分 (1-5)</span>
                  <input type="number" min={1} max={5} value={evalForm.practiceScore} onChange={(e) => setEvalForm({ ...evalForm, practiceScore: Number(e.target.value) })} className="w-full h-9 px-2.5 rounded-lg border border-slate-200" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">面试结论</span>
                  <select value={evalForm.result} onChange={(e) => setEvalForm({ ...evalForm, result: e.target.value as "通过" | "不通过" | "待定" })} className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white">
                    <option value="通过">通过</option>
                    <option value="待定">待定</option>
                    <option value="不通过">不通过</option>
                  </select>
                </label>
              </div>
              <textarea
                rows={4}
                value={evalForm.feedback}
                onChange={(e) => setEvalForm({ ...evalForm, feedback: e.target.value })}
                placeholder="填写客观评估依据与实操表现（修改将保留原始记录历史）"
                className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setEvalTargetId(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs">取消</button>
                <button
                  onClick={() => {
                    submitInterviewEval(evalTarget.id, evalForm.rating, evalForm.practiceScore, evalForm.result, evalForm.feedback);
                    setEvalTargetId(null);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium"
                >
                  提交评价
                </button>
              </div>
            </div>
          </div>
        )}

        {/* AI Question Generator Modal */}
        {qGenOpen && (
          <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-2xl w-full p-6 space-y-4 max-h-[88vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">AI 针对性面试题与实操生成</h3>
                <button onClick={() => setQGenOpen(false)} className="text-slate-400"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <label className="col-span-2 space-y-1">
                  <span className="font-medium text-slate-700">目标候选人申请</span>
                  <select value={qGenAppId} onChange={(e) => setQGenAppId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white">
                    {scopedApps.map((a) => {
                      const c = candidates.find((x) => x.id === a.candidateId);
                      return <option key={a.id} value={a.id}>{c?.name} · {a.jobTitle}</option>;
                    })}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">轮次</span>
                  <select value={qGenRound} onChange={(e) => setQGenRound(e.target.value as typeof qGenRound)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white">
                    <option value="初面">初面</option>
                    <option value="复面">复面</option>
                    <option value="终面">终面</option>
                    <option value="实操评测">实操评测</option>
                  </select>
                </label>
              </div>
              <button
                onClick={handleGenerateQuestions}
                disabled={qGenLoading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {qGenLoading ? "AI 出题中…" : "生成面试题与实操题目"}
              </button>

              {generatedPractice && (
                <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs space-y-1">
                  <div className="font-semibold text-indigo-900">实操任务：{generatedPractice.title}（{generatedPractice.format}）</div>
                  <div className="text-indigo-800">{generatedPractice.prompt}</div>
                  <div className="text-indigo-700/80">评分要点：{generatedPractice.evaluationCriteria}</div>
                </div>
              )}

              {generatedQuestions.map((gq, idx) => (
                <div key={idx} className="p-3.5 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-blue-600">{gq.category}</span>
                    <button
                      onClick={() => {
                        const app = applications.find((a) => a.id === qGenAppId);
                        const job = jobs.find((j) => j.id === app?.jobId);
                        addQuestionToBank({
                          category: gq.category as "能力验证题" | "经历深挖题" | "通用能力题",
                          question: gq.question,
                          focusPoint: gq.focusPoint,
                          followUpHint: gq.followUpHint,
                          jobTypes: job ? [job.jobType] : ["产品/运营"],
                          round: qGenRound,
                          status: "已入库",
                        });
                      }}
                      className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" /> 确认入库
                    </button>
                  </div>
                  <div className="text-sm font-medium text-slate-900">{gq.question}</div>
                  <div className="text-slate-600">考察点：{gq.focusPoint}</div>
                  <div className="text-slate-500">追问方向：{gq.followUpHint}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Schedule Interview Modal */}
        {schedOpen && (
          <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const app = applications.find((a) => a.id === schedForm.applicationId);
                const cand = candidates.find((c) => c.id === app?.candidateId);
                if (!app || !cand) return;
                scheduleInterview({
                  applicationId: app.id,
                  candidateId: cand.id,
                  candidateName: cand.name,
                  jobId: app.jobId,
                  jobTitle: app.jobTitle,
                  departmentId: app.departmentId,
                  round: schedForm.round,
                  format: schedForm.format,
                  interviewerName: schedForm.interviewerName,
                  scheduledTime: schedForm.scheduledTime,
                  questionsUsed: [],
                });
                setSchedOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 text-xs"
            >
              <h3 className="text-base font-semibold text-slate-900">安排面试 / 实操评测</h3>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">候选人申请</span>
                <select value={schedForm.applicationId} onChange={(e) => setSchedForm({ ...schedForm, applicationId: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white">
                  {scopedApps.map((a) => {
                    const c = candidates.find((x) => x.id === a.candidateId);
                    return <option key={a.id} value={a.id}>{c?.name} · {a.jobTitle}</option>;
                  })}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">轮次</span>
                  <select value={schedForm.round} onChange={(e) => setSchedForm({ ...schedForm, round: e.target.value as typeof schedForm.round })} className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white">
                    <option value="初面">初面</option>
                    <option value="复面">复面</option>
                    <option value="实操评测">实操评测</option>
                    <option value="终面">终面</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">面试官</span>
                  <input value={schedForm.interviewerName} onChange={(e) => setSchedForm({ ...schedForm, interviewerName: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700">预约时间</span>
                <input value={schedForm.scheduledTime} onChange={(e) => setSchedForm({ ...schedForm, scheduledTime: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSchedOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">取消</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#2E6CF6] text-white font-medium">确认安排</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 7. Offer Management
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Offer 管理</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Offer 薪资字段严格按角色权限控制展示 · 审批通过后可发送并追踪接受结果
          </p>
        </div>
        <button
          onClick={() => setOfferModalOpen(true)}
          className="px-4 py-2 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> 发起 Offer
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
              <th className="py-3 px-4">候选人</th>
              <th className="py-3 px-4">录用岗位 · 部门</th>
              <th className="py-3 px-4">定薪方案</th>
              <th className="py-3 px-4">预计入职</th>
              <th className="py-3 px-4">审批 / 发放状态</th>
              <th className="py-3 px-4">流转操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[13px]">
            {offers.map((off) => (
              <tr key={off.id} className="hover:bg-slate-50/70">
                <td className="py-3 px-4 font-medium text-slate-900">{off.candidateName}</td>
                <td className="py-3 px-4">
                  <div className="text-slate-800">{off.jobTitle}</div>
                  <div className="text-xs text-slate-500">{off.departmentName}</div>
                </td>
                <td className="py-3 px-4 font-mono-num text-xs text-slate-800">
                  {canViewSalary ? `¥ ${off.monthlySalary.toLocaleString()} × ${off.months}薪` : maskSalary(off.monthlySalary)}
                </td>
                <td className="py-3 px-4 font-mono-num text-xs text-slate-600">{off.onboardDate}</td>
                <td className="py-3 px-4 text-xs font-medium text-blue-600">{off.approvalStatus}</td>
                <td className="py-3 px-4 text-xs">
                  <div className="flex items-center gap-2">
                    {off.approvalStatus === "待发送" && (
                      <button onClick={() => updateOfferStatus(off.id, "已发送")} className="text-blue-600 hover:underline">
                        发送 Offer
                      </button>
                    )}
                    {off.approvalStatus === "已发送" && (
                      <>
                        <button onClick={() => updateOfferStatus(off.id, "已接受")} className="text-emerald-600 hover:underline">
                          标记已接受
                        </button>
                        <button onClick={() => updateOfferStatus(off.id, "已拒绝")} className="text-rose-600 hover:underline">
                          标记被拒
                        </button>
                      </>
                    )}
                    {off.approvalStatus === "审批中" && (
                      <button onClick={() => setActivePage("workflow")} className="text-amber-600 hover:underline">
                        前往审批中心
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {offerModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const app = applications.find((a) => a.id === offerForm.applicationId);
              const cand = candidates.find((c) => c.id === app?.candidateId);
              if (!app || !cand) return;
              createOffer({
                applicationId: app.id,
                candidateName: cand.name,
                jobTitle: app.jobTitle,
                departmentName: app.departmentName,
                monthlySalary: Number(offerForm.monthlySalary),
                months: Number(offerForm.months),
                onboardDate: offerForm.onboardDate,
                ownerName: "张晓萌",
              });
              setOfferModalOpen(false);
            }}
            className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <h3 className="text-base font-semibold text-slate-900">发起录用 Offer</h3>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">候选人申请</span>
              <select value={offerForm.applicationId} onChange={(e) => setOfferForm({ ...offerForm, applicationId: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white">
                {scopedApps.map((a) => {
                  const c = candidates.find((x) => x.id === a.candidateId);
                  return <option key={a.id} value={a.id}>{c?.name} · {a.jobTitle}</option>;
                })}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">月薪（元）</span>
                <input type="number" value={offerForm.monthlySalary} onChange={(e) => setOfferForm({ ...offerForm, monthlySalary: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">年薪月数</span>
                <input type="number" value={offerForm.months} onChange={(e) => setOfferForm({ ...offerForm, months: Number(e.target.value) })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">预计入职日期</span>
              <input type="date" value={offerForm.onboardDate} onChange={(e) => setOfferForm({ ...offerForm, onboardDate: e.target.value })} className="w-full h-9 px-3 rounded-lg border border-slate-200" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOfferModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200">取消</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#2E6CF6] text-white font-medium">提交审批</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
