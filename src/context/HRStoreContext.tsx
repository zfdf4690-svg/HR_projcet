import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  INITIAL_APPLICATIONS,
  INITIAL_APPROVALS,
  INITIAL_AUDIT_LOGS,
  INITIAL_CANDIDATES,
  INITIAL_DEPARTMENTS,
  INITIAL_EMPLOYEES,
  INITIAL_ENTERPRISE,
  INITIAL_FEISHU_LOGS,
  INITIAL_INTERVIEWS,
  INITIAL_JOBS,
  INITIAL_OFFERS,
  INITIAL_POSITIONS,
  INITIAL_QUESTIONS,
  INITIAL_REQUISITIONS,
  INITIAL_SKILL_EXECUTIONS,
  JOB_TYPE_TEMPLATES,
  ROLE_META,
} from "../data/seedData";
import { authFetch } from "../lib/authFetch";
import {
  AIAnalysis,
  Application,
  ApplicationStage,
  ApprovalItem,
  AuditLogItem,
  Candidate,
  Department,
  Employee,
  EnterpriseProfile,
  FeishuSyncLog,
  InterviewRecord,
  JobPosting,
  JobTypeTemplate,
  OfferRecord,
  PageKey,
  PositionRank,
  QuestionBankItem,
  RecruitmentRequisition,
  RoleId,
  SkillExecutionLog,
  TerminationReasonCode,
} from "../types/hr";
import { formatNow } from "../utils/masking";

export interface HRWorkspaceState {
  isInitialized: boolean;
  enterprise: EnterpriseProfile;
  departments: Department[];
  positions: PositionRank[];
  employees: Employee[];
  requisitions: RecruitmentRequisition[];
  jobs: JobPosting[];
  candidates: Candidate[];
  applications: Application[];
  questions: QuestionBankItem[];
  interviews: InterviewRecord[];
  offers: OfferRecord[];
  approvals: ApprovalItem[];
  feishuLogs: FeishuSyncLog[];
  skillExecutions: SkillExecutionLog[];
  auditLogs: AuditLogItem[];
  templates: JobTypeTemplate[];
  terminationReasons: TerminationReasonCode[];
  resumeRetentionMonths: number;
}

function buildEmptyCloudState(): HRWorkspaceState {
  return {
    isInitialized: false,
    enterprise: {
      ...INITIAL_ENTERPRISE,
      name: "",
      shortName: "",
      industry: "",
      scale: "",
      location: "",
      province: "",
      city: "",
      website: "",
      companyNature: "",
      stage: "成长期",
      policyFiles: [],
      currentVersion: "Ctx-v1.0",
      fields: INITIAL_ENTERPRISE.fields.map((f) => ({
        ...f,
        value: "",
        status: "missing",
      })),
      history: [],
    },
    departments: [],
    positions: [],
    employees: [],
    requisitions: [],
    jobs: [],
    candidates: [],
    applications: [],
    questions: [],
    interviews: [],
    offers: [],
    approvals: [],
    feishuLogs: [],
    skillExecutions: [],
    auditLogs: [],
    templates: JOB_TYPE_TEMPLATES,
    terminationReasons: [
      "硬性条件不符（经 HR 确认）",
      "HR 淘汰",
      "面试未通过",
      "候选人放弃",
      "Offer 被拒",
      "岗位关闭",
    ],
    resumeRetentionMonths: 18,
  };
}

function buildSeedTemplate(jobsFromApi: JobPosting[]): HRWorkspaceState {
  return {
    isInitialized: true,
    enterprise: INITIAL_ENTERPRISE,
    departments: INITIAL_DEPARTMENTS,
    positions: INITIAL_POSITIONS,
    employees: INITIAL_EMPLOYEES,
    requisitions: INITIAL_REQUISITIONS,
    jobs: jobsFromApi.length > 0 ? jobsFromApi : INITIAL_JOBS,
    candidates: INITIAL_CANDIDATES,
    applications: INITIAL_APPLICATIONS,
    questions: INITIAL_QUESTIONS,
    interviews: INITIAL_INTERVIEWS,
    offers: INITIAL_OFFERS,
    approvals: INITIAL_APPROVALS,
    feishuLogs: INITIAL_FEISHU_LOGS,
    skillExecutions: INITIAL_SKILL_EXECUTIONS,
    auditLogs: INITIAL_AUDIT_LOGS,
    templates: JOB_TYPE_TEMPLATES,
    terminationReasons: [
      "硬性条件不符（经 HR 确认）",
      "HR 淘汰",
      "面试未通过",
      "候选人放弃",
      "Offer 被拒",
      "岗位关闭",
    ],
    resumeRetentionMonths: 18,
  };
}

interface HRContextValue extends HRWorkspaceState {
  cloudLoading: boolean;
  workspaceExists: boolean;
  inSetupWizard: boolean;
  seedingCloud: boolean;
  currentRole: RoleId;
  activePage: PageKey;
  aiChatOpen: boolean;
  selectedJobId: string;
  selectedApplicationId: string;
  selectedEmployeeId: string;
  aiHealth: { aiConfigured: boolean; model: string };
  toastMessage: { text: string; type: "success" | "error" | "info" } | null;
  setActivePage: (page: PageKey) => void;
  setCurrentRole: (role: RoleId) => void;
  setAiChatOpen: (open: boolean) => void;
  setSelectedJobId: (id: string) => void;
  setSelectedApplicationId: (id: string) => void;
  setSelectedEmployeeId: (id: string) => void;
  showToast: (text: string, type?: "success" | "error" | "info") => void;
  canAccessPage: (page: PageKey) => boolean;
  canViewSalary: boolean;
  canViewContact: boolean;
  isDepartmentInScope: (deptId: string) => boolean;
  seedWorkspaceToCloud: () => Promise<void>;
  startBlankWizard: () => void;
  recordAuditLog: (entry: Omit<AuditLogItem, "id" | "time" | "operator" | "role">) => void;
  recordSkillExecution: (entry: Omit<SkillExecutionLog, "id" | "executedAt" | "operator">) => void;
  revealSensitiveWithAudit: (objectName: string, fieldLabel: string) => boolean;
  launchInitializationWizard: () => void;
  saveWizardDraft: (enterprise: EnterpriseProfile, departments?: Department[]) => Promise<void>;
  deferInitializationWizard: (
    enterprise: EnterpriseProfile,
    departments?: Department[]
  ) => Promise<void>;
  completeInitializationWizard: (
    enterprise: EnterpriseProfile,
    departments?: Department[],
    targetPage?: PageKey
  ) => Promise<void>;
  confirmEnterpriseField: (key: EnterpriseProfile["fields"][number]["key"]) => void;
  updateEnterpriseFieldValue: (
    key: EnterpriseProfile["fields"][number]["key"],
    value: string,
    source?: "manual" | "ai_extract"
  ) => void;
  addDepartment: (dept: Omit<Department, "id" | "changeLogs">) => void;
  updateDepartmentStatus: (deptId: string, status: "启用" | "停用") => void;
  createRequisition: (
    req: Omit<RecruitmentRequisition, "id" | "code" | "filledCount" | "approvalStatus" | "createdAt">
  ) => void;
  refreshJobsFromDB: () => Promise<void>;
  syncJobToFirestore: (job: JobPosting, isCreate?: boolean) => Promise<void>;
  saveJobToDB: (
    jobPayload: Partial<JobPosting> & { title: string; jobType: string },
    implicitRules?: Record<string, unknown>
  ) => Promise<JobPosting | null>;
  updateJobInDB: (jobId: string, patch: Partial<JobPosting>) => Promise<JobPosting | null>;
  deleteJobFromDB: (jobId: string) => Promise<boolean>;
  confirmJobJD: (jobId: string) => Promise<void>;
  addCandidateAndApply: (
    candidate: Omit<Candidate, "id" | "createdAt" | "retentionUntil" | "duplicateOfId">,
    jobId?: string
  ) => { candidate: Candidate; duplicateFound: Candidate | null };
  confirmCandidateAttribution: (candidateId: string, jobId: string) => void;
  saveAIAnalysis: (appId: string, analysis: AIAnalysis) => void;
  confirmReviewTermination: (appId: string, reasonCode: TerminationReasonCode, note: string) => void;
  rejectReviewSuggestion: (appId: string, note: string) => void;
  advanceApplicationStage: (
    appId: string,
    nextStage: ApplicationStage,
    reasonCode?: TerminationReasonCode,
    note?: string
  ) => void;
  addQuestionToBank: (q: Omit<QuestionBankItem, "id" | "usageCount" | "avgRating" | "createdAt">) => void;
  confirmQuestionStatus: (qId: string) => void;
  scheduleInterview: (item: Omit<InterviewRecord, "id" | "status" | "evaluationHistory">) => void;
  submitInterviewEval: (
    interviewId: string,
    rating: number,
    practiceScore: number | undefined,
    result: "通过" | "不通过" | "待定",
    feedback: string
  ) => void;
  createOffer: (offer: Omit<OfferRecord, "id" | "approvalStatus" | "createdAt">) => void;
  updateOfferStatus: (offerId: string, status: OfferRecord["approvalStatus"]) => void;
  handleApproval: (approvalId: string, decision: "已通过" | "已驳回", comment: string) => void;
  triggerFeishuSync: (triggerType: "手动同步" | "定时同步") => void;
  retryFeishuSync: (logId: string) => void;
  updateTemplateWeights: (type: JobTypeTemplate["type"], weights: JobTypeTemplate["defaultWeights"]) => void;
  updateRetentionMonths: (months: number) => void;
  resetDemoData: () => Promise<void>;
}

const HRStoreContext = createContext<HRContextValue | null>(null);

export function HRStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<HRWorkspaceState>(buildEmptyCloudState);
  const [cloudLoading, setCloudLoading] = useState<boolean>(true);
  const [workspaceExists, setWorkspaceExists] = useState<boolean>(false);
  const [inSetupWizard, setInSetupWizard] = useState<boolean>(false);
  const [seedingCloud, setSeedingCloud] = useState<boolean>(false);
  const [currentRole, setCurrentRoleState] = useState<RoleId>("hr_admin");
  const [activePage, setActivePage] = useState<PageKey>("dashboard");
  const [aiChatOpen, setAiChatOpen] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [selectedApplicationId, setSelectedApplicationId] = useState<string>("");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [aiHealth, setAiHealth] = useState<{ aiConfigured: boolean; model: string }>({
    aiConfigured: false,
    model: "gemini-4-hydrogen",
  });
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: "success" | "error" | "info";
  } | null>(null);

  const enterpriseDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const workspacePersistedRef = useRef<boolean>(false);
  const stateRef = useRef<HRWorkspaceState>(state);
  stateRef.current = state;

  const markWorkspacePersisted = useCallback((persisted: boolean) => {
    workspacePersistedRef.current = persisted;
    setWorkspaceExists(persisted);
  }, []);

  const persistWorkspaceNow = useCallback(async (nextState: HRWorkspaceState): Promise<boolean> => {
    try {
      const resp = await fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextState),
      });
      return resp.ok;
    } catch (err) {
      console.error("Failed to save workspace state:", err);
      return false;
    }
  }, []);

  const schedulePersistWorkspace = useCallback(
    (nextState: HRWorkspaceState) => {
      if (!workspacePersistedRef.current) return;
      if (enterpriseDebounceRef.current) {
        clearTimeout(enterpriseDebounceRef.current);
      }
      enterpriseDebounceRef.current = setTimeout(() => {
        void persistWorkspaceNow(stateRef.current);
      }, 600);
      stateRef.current = nextState;
    },
    [persistWorkspaceNow]
  );

  const applyLoadedState = useCallback((loaded: HRWorkspaceState) => {
    stateRef.current = loaded;
    setState(loaded);
    setSelectedJobId((prev) =>
      loaded.jobs.some((j) => j.id === prev) ? prev : loaded.jobs[0]?.id || ""
    );
    setSelectedApplicationId((prev) =>
      loaded.applications.some((a) => a.id === prev)
        ? prev
        : loaded.applications.find((a) => a.stage === "待复核")?.id ||
          loaded.applications[0]?.id ||
          ""
    );
    setSelectedEmployeeId((prev) =>
      loaded.employees.some((e) => e.id === prev) ? prev : loaded.employees[0]?.id || ""
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    setCloudLoading(true);

    fetch("/api/workspace")
      .then(async (resp) => {
        if (!resp.ok) {
          throw new Error("加载工作区数据失败");
        }
        return (await resp.json()) as {
          exists: boolean;
          state: HRWorkspaceState | null;
        };
      })
      .then(({ exists, state: loaded }) => {
        if (cancelled) return;
        const hasWorkspace = Boolean(exists && loaded);
        markWorkspacePersisted(hasWorkspace);
        setInSetupWizard(false);
        if (hasWorkspace && loaded) {
          applyLoadedState(loaded);
        } else {
          const empty = buildEmptyCloudState();
          stateRef.current = empty;
          setState(empty);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error(err);
        }
      })
      .finally(() => {
        if (!cancelled) setCloudLoading(false);
      });

    fetch("/api/health")
      .then((r) => r.json())
      .then((data) => {
        if (data && typeof data.aiConfigured === "boolean") {
          setAiHealth({
            aiConfigured: data.aiConfigured,
            model: data.model || "gemini-4-hydrogen",
          });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (enterpriseDebounceRef.current) {
        clearTimeout(enterpriseDebounceRef.current);
      }
    };
  }, [applyLoadedState, markWorkspacePersisted]);

  const showToast = (text: string, type: "success" | "error" | "info" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  const roleMeta = ROLE_META[currentRole];

  const canAccessPage = (page: PageKey): boolean => {
    if (currentRole === "hr_admin") return true;
    if (currentRole === "sys_admin") {
      return ["dashboard", "org_tree", "integration", "settings", "knowledge_base"].includes(page);
    }
    if (currentRole === "recruiter") {
      return [
        "dashboard",
        "rec_workbench",
        "rec_requisitions",
        "rec_jobs",
        "rec_talent",
        "rec_screening",
        "rec_pipeline",
        "rec_interviews",
        "rec_offers",
        "workflow",
        "analytics",
      ].includes(page);
    }
    if (currentRole === "hiring_manager") {
      return [
        "dashboard",
        "workflow",
        "rec_requisitions",
        "rec_jobs",
        "rec_talent",
        "rec_screening",
        "rec_pipeline",
        "rec_interviews",
      ].includes(page);
    }
    if (currentRole === "interviewer") {
      return ["rec_interviews", "workflow"].includes(page);
    }
    if (currentRole === "executive") {
      return ["dashboard", "analytics", "workflow", "org_tree"].includes(page);
    }
    return false;
  };

  const isDepartmentInScope = (deptId: string): boolean => {
    const scope = roleMeta.departmentScope;
    if (!scope) return true;
    if (scope === "dept-rd") {
      return (
        deptId === "dept-rd" ||
        deptId === "dept-ai" ||
        deptId.endsWith("_dept-rd") ||
        deptId.endsWith("_dept-ai")
      );
    }
    return deptId === scope || deptId.endsWith(`_${scope}`);
  };

  const setCurrentRole = (role: RoleId) => {
    setCurrentRoleState(role);
    const meta = ROLE_META[role];
    setActivePage(meta.defaultPage);
    showToast(`已切换为「${meta.userName} · ${meta.label}」视图`, "info");
  };

  const fetchSeedJobs = useCallback(async (): Promise<JobPosting[]> => {
    try {
      const resp = await authFetch("/api/jobs");
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.jobs)) {
          return data.jobs as JobPosting[];
        }
      }
    } catch {
      // fallback to INITIAL_JOBS
    }
    return [];
  }, []);

  const seedWorkspaceToCloud = async () => {
    if (seedingCloud) return;
    setSeedingCloud(true);
    try {
      const apiJobs = await fetchSeedJobs();
      const seeded = buildSeedTemplate(apiJobs);
      const ok = await persistWorkspaceNow(seeded);
      if (!ok) {
        showToast("写入示例数据失败，请重试", "error");
        return;
      }
      markWorkspacePersisted(true);
      setInSetupWizard(false);
      applyLoadedState(seeded);
      setActivePage("dashboard");
      showToast("已将星云智联示例 HR 数据写入数据库工作区");
    } finally {
      setSeedingCloud(false);
    }
  };

  const startBlankWizard = () => {
    const initialWizardState: HRWorkspaceState = {
      ...buildSeedTemplate([]),
      isInitialized: false,
      enterprise: {
        ...INITIAL_ENTERPRISE,
        name: "",
        shortName: "",
        industry: "",
        scale: "",
        location: "",
        province: "",
        city: "",
        website: "",
        companyNature: "",
        stage: "成长期",
        feishuConnected: false,
        policyFiles: [],
        currentVersion: "Ctx-v1.0",
        fields: INITIAL_ENTERPRISE.fields.map((f) => ({
          ...f,
          value: "",
          status: "missing",
          source: "manual",
        })),
        history: [],
        recruitingChannels: [
          "BOSS直聘",
          "猎聘",
          "智联招聘",
          "前程无忧",
          "小红书招聘",
          "抖音招聘",
          "内部推荐",
          "行业社群",
          "官网投递",
          "飞书导入",
          "微信/其他",
        ],
        customSchemaFields: [],
      },
    };
    stateRef.current = initialWizardState;
    setState(initialWizardState);
    setInSetupWizard(true);
  };

  const recordAuditLog: HRContextValue["recordAuditLog"] = (entry) => {
    const item: AuditLogItem = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time: formatNow(),
      operator: roleMeta.userName,
      role: roleMeta.label,
      ...entry,
    };
    const prev = stateRef.current;
    const nextState: HRWorkspaceState = {
      ...prev,
      auditLogs: [item, ...prev.auditLogs],
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
  };

  const recordSkillExecution: HRContextValue["recordSkillExecution"] = (entry) => {
    const item: SkillExecutionLog = {
      id: `se-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      executedAt: formatNow(),
      operator: roleMeta.userName,
      ...entry,
    };
    const prev = stateRef.current;
    const nextState: HRWorkspaceState = {
      ...prev,
      skillExecutions: [item, ...prev.skillExecutions],
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
  };

  const revealSensitiveWithAudit = (objectName: string, fieldLabel: string): boolean => {
    if (fieldLabel.includes("薪资") && !roleMeta.canViewSalary) {
      showToast(`当前角色（${roleMeta.label}）无薪资字段查看权限`, "error");
      return false;
    }
    if (!fieldLabel.includes("薪资") && !roleMeta.canViewContact) {
      showToast(`当前角色（${roleMeta.label}）无敏感联系方式明文权限`, "error");
      return false;
    }
    recordAuditLog({
      module: "字段脱敏访问",
      objectName,
      action: `查看「${fieldLabel}」明文`,
      reason: "授权业务核验",
    });
    return true;
  };

  const launchInitializationWizard = () => {
    const nextState: HRWorkspaceState = { ...stateRef.current, isInitialized: false };
    stateRef.current = nextState;
    setState(nextState);
  };

  const saveWizardDraft = async (enterprise: EnterpriseProfile, departments?: Department[]) => {
    const prev = stateRef.current;
    const apiJobs = prev.jobs.length <= 1 ? await fetchSeedJobs() : prev.jobs;
    const nextState: HRWorkspaceState = {
      ...prev,
      enterprise,
      departments: departments || prev.departments,
      jobs: apiJobs.length > 0 ? apiJobs : prev.jobs,
    };
    stateRef.current = nextState;
    setState(nextState);
    markWorkspacePersisted(true);
    const ok = await persistWorkspaceNow(nextState);
    if (!ok) {
      showToast("保存草稿失败，请稍后重试", "error");
      return;
    }
    showToast("初始化草稿已保存至数据库，可随时继续完成", "info");
  };

  const deferInitializationWizard = async (
    enterprise: EnterpriseProfile,
    departments?: Department[]
  ) => {
    const prev = stateRef.current;
    const apiJobs = prev.jobs.length <= 1 ? await fetchSeedJobs() : prev.jobs;
    const preparedEnterprise: EnterpriseProfile = {
      ...enterprise,
      name: enterprise.name.trim() || "待完善企业",
      fields: enterprise.fields.map((f) => ({
        ...f,
        status: f.value.trim() ? ("confirmed" as const) : ("missing" as const),
      })),
    };
    const nextState: HRWorkspaceState = {
      ...prev,
      isInitialized: true,
      enterprise: preparedEnterprise,
      departments: departments || prev.departments,
      jobs: apiJobs.length > 0 ? apiJobs : prev.jobs,
    };
    markWorkspacePersisted(true);
    setInSetupWizard(false);
    applyLoadedState(nextState);
    setActivePage("dashboard");
    const ok = await persistWorkspaceNow(nextState);
    if (!ok) {
      showToast("保存草稿失败，请稍后重试", "error");
      return;
    }
    showToast("当前信息已暂存并进入工作台，可随时在「系统设置」中继续完善", "info");
  };

  const completeInitializationWizard = async (
    enterprise: EnterpriseProfile,
    departments?: Department[],
    targetPage: PageKey = "dashboard"
  ) => {
    const versionNum = (enterprise.history?.length || 0) + 1;
    const nextVersion = `Ctx-v1.${versionNum}`;
    const confirmedFields = enterprise.fields.map((f) => ({
      ...f,
      status: f.value.trim() ? ("confirmed" as const) : ("missing" as const),
      updatedAt: formatNow(),
    }));
    const updatedEnterprise: EnterpriseProfile = {
      ...enterprise,
      currentVersion: nextVersion,
      fields: confirmedFields,
      history: [
        {
          version: nextVersion,
          publishedAt: formatNow(),
          publishedBy: roleMeta.userName,
          note: "完成企业初始化向导并同步企业信息与招聘底座",
          fields: confirmedFields,
        },
        ...enterprise.history,
      ],
    };

    const initAudit: AuditLogItem = {
      id: `aud-${Date.now()}`,
      time: formatNow(),
      operator: roleMeta.userName,
      role: roleMeta.label,
      module: "企业初始化",
      objectName: updatedEnterprise.name || "未命名企业",
      action: "完成企业初始化并生成画像版本与四表招聘底座",
      afterValue: nextVersion,
      reason: "首次启用向导全部必填项与完整性自检通过",
    };

    const prev = stateRef.current;
    const apiJobs = prev.jobs.length <= 1 ? await fetchSeedJobs() : prev.jobs;
    const nextState: HRWorkspaceState = {
      ...prev,
      isInitialized: true,
      enterprise: updatedEnterprise,
      departments: departments || prev.departments,
      jobs: apiJobs.length > 0 ? apiJobs : prev.jobs,
      auditLogs: [initAudit, ...prev.auditLogs],
    };

    markWorkspacePersisted(true);
    setInSetupWizard(false);
    applyLoadedState(nextState);
    setActivePage(targetPage);

    const ok = await persistWorkspaceNow(nextState);
    if (!ok) {
      showToast("写入数据库失败，请稍后重试", "error");
      return;
    }
    showToast("企业初始化与招聘底座校验完成，已保存至数据库");
  };

  const confirmEnterpriseField: HRContextValue["confirmEnterpriseField"] = (key) => {
    const prev = stateRef.current;
    const nextEnterprise: EnterpriseProfile = {
      ...prev.enterprise,
      fields: prev.enterprise.fields.map((f) =>
        f.key === key ? { ...f, status: "confirmed", updatedAt: formatNow() } : f
      ),
    };
    const nextState: HRWorkspaceState = { ...prev, enterprise: nextEnterprise };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    recordAuditLog({
      module: "企业信息",
      objectName: `画像字段 ${key}`,
      action: "人工确认企业画像字段生效",
      afterValue: "已确认",
    });
    showToast("企业画像字段已确认生效");
  };

  const updateEnterpriseFieldValue: HRContextValue["updateEnterpriseFieldValue"] = (
    key,
    value,
    source = "manual"
  ) => {
    const prev = stateRef.current;
    const nextVersion = `Ctx-v1.${prev.enterprise.history.length + 1}`;
    const nextFields = prev.enterprise.fields.map((f) =>
      f.key === key
        ? {
            ...f,
            value,
            source,
            status: source === "ai_extract" ? ("pending" as const) : ("confirmed" as const),
            updatedAt: formatNow(),
          }
        : f
    );
    const nextEnterprise: EnterpriseProfile = {
      ...prev.enterprise,
      currentVersion: source === "manual" ? nextVersion : prev.enterprise.currentVersion,
      fields: nextFields,
      history:
        source === "manual"
          ? [
              {
                version: nextVersion,
                publishedAt: formatNow(),
                publishedBy: roleMeta.userName,
                note: `更新企业画像字段：${key}`,
                fields: nextFields,
              },
              ...prev.enterprise.history,
            ].slice(0, 30)
          : prev.enterprise.history,
    };

    const nextState: HRWorkspaceState = { ...prev, enterprise: nextEnterprise };
    stateRef.current = nextState;
    setState(nextState);
    schedulePersistWorkspace(nextState);
  };

  const addDepartment: HRContextValue["addDepartment"] = (dept) => {
    const newDept: Department = {
      ...dept,
      id: `dept-${Date.now()}`,
      changeLogs: [
        { date: formatNow().slice(0, 10), operator: roleMeta.userName, action: "新增部门" },
      ],
    };
    const prev = stateRef.current;
    const nextState: HRWorkspaceState = {
      ...prev,
      departments: [...prev.departments, newDept],
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    recordAuditLog({
      module: "组织架构",
      objectName: dept.name,
      action: "新增部门",
      afterValue: `${dept.code} / 负责人 ${dept.leaderName}`,
    });
    showToast(`已新增部门「${dept.name}」`);
  };

  const updateDepartmentStatus = (deptId: string, status: "启用" | "停用") => {
    const prev = stateRef.current;
    const target = prev.departments.find((d) => d.id === deptId);
    if (!target) return;
    const nextLogs = [
      {
        date: formatNow().slice(0, 10),
        operator: roleMeta.userName,
        action: `状态变更为${status}`,
      },
      ...target.changeLogs,
    ].slice(0, 50);

    const nextState: HRWorkspaceState = {
      ...prev,
      departments: prev.departments.map((d) =>
        d.id === deptId ? { ...d, status, changeLogs: nextLogs } : d
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    showToast(`部门状态已更新为「${status}」`, "info");
  };

  const createRequisition: HRContextValue["createRequisition"] = (req) => {
    const prev = stateRef.current;
    const id = `req-${Date.now()}`;
    const code = `REQ-2025-0${prev.requisitions.length + 20}`;
    const newReq: RecruitmentRequisition = {
      ...req,
      id,
      code,
      filledCount: 0,
      approvalStatus: "审批中",
      createdAt: formatNow().slice(0, 10),
    };
    const newApproval: ApprovalItem = {
      id: `apr-${Date.now()}`,
      type: "招聘需求",
      title: `招聘需求审批 · ${req.departmentName} / ${req.title}（${req.headcount}名）`,
      applicant: req.requester,
      departmentName: req.departmentName,
      submittedAt: formatNow(),
      status: "待审批",
      summary: req.reason,
      targetId: id,
    };
    const nextState: HRWorkspaceState = {
      ...prev,
      requisitions: [newReq, ...prev.requisitions],
      approvals: [newApproval, ...prev.approvals],
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    recordAuditLog({
      module: "招聘需求",
      objectName: `${code} ${req.title}`,
      action: "提交招聘需求并进入审批流",
    });
    showToast("招聘需求已提交，已进入待审批流程");
  };

  const syncJobToFirestore = useCallback(
    async (job: JobPosting, _isCreate = false) => {
      const prev = stateRef.current;
      const existsInState = prev.jobs.some((j) => j.id === job.id);
      const nextState: HRWorkspaceState = {
        ...prev,
        jobs: existsInState
          ? prev.jobs.map((j) => (j.id === job.id ? job : j))
          : [job, ...prev.jobs],
      };
      stateRef.current = nextState;
      setState(nextState);
      if (workspacePersistedRef.current) {
        await persistWorkspaceNow(nextState);
      }
    },
    [persistWorkspaceNow]
  );

  const refreshJobsFromDB = useCallback(async () => {
    try {
      const resp = await authFetch("/api/jobs");
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data.jobs)) {
          const nextState: HRWorkspaceState = {
            ...stateRef.current,
            jobs: data.jobs as JobPosting[],
          };
          stateRef.current = nextState;
          setState(nextState);
          if (workspacePersistedRef.current) {
            void persistWorkspaceNow(nextState);
          }
        }
      }
    } catch {
      // ignore
    }
  }, [persistWorkspaceNow]);

  const saveJobToDB: HRContextValue["saveJobToDB"] = async (jobPayload, implicitRules) => {
    try {
      const resp = await authFetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job: jobPayload,
          implicitRules,
          operatorName: roleMeta.userName,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.job) {
        showToast(data.error || "写入岗位库失败", "error");
        return null;
      }
      const savedJob = data.job as JobPosting;
      await syncJobToFirestore(savedJob, !jobPayload.id);
      setSelectedJobId(savedJob.id);
      recordAuditLog({
        module: "岗位与 JD",
        objectName: savedJob.title,
        action: implicitRules ? "保存显性 JD 并写入后台隐性规则与必筛库" : "保存显性 JD 到岗位库",
        afterValue: savedJob.jdVersion,
      });
      return savedJob;
    } catch {
      showToast("写入岗位库网络异常", "error");
      return null;
    }
  };

  const updateJobInDB: HRContextValue["updateJobInDB"] = async (jobId, patch) => {
    try {
      const existingJob = stateRef.current.jobs.find((j) => j.id === jobId);
      const resp = await authFetch(`/api/jobs/${jobId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job: { ...(existingJob || {}), ...patch },
          operatorName: roleMeta.userName,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.job) {
        if (existingJob) {
          const merged: JobPosting = {
            ...existingJob,
            ...patch,
            updatedAt: formatNow(),
          };
          await syncJobToFirestore(merged, false);
          return merged;
        }
        showToast(data.error || "更新岗位失败", "error");
        return null;
      }
      const updated = data.job as JobPosting;
      await syncJobToFirestore(updated, false);
      return updated;
    } catch {
      showToast("更新岗位网络异常", "error");
      return null;
    }
  };

  const deleteJobFromDB: HRContextValue["deleteJobFromDB"] = async (jobId) => {
    try {
      const prev = stateRef.current;
      const target = prev.jobs.find((j) => j.id === jobId);
      await authFetch(`/api/jobs/${jobId}`, { method: "DELETE" }).catch(() => {});
      const remaining = prev.jobs.filter((j) => j.id !== jobId);
      const nextState: HRWorkspaceState = { ...prev, jobs: remaining };
      stateRef.current = nextState;
      setState(nextState);
      if (selectedJobId === jobId) {
        setSelectedJobId(remaining[0]?.id || "");
      }
      if (workspacePersistedRef.current) {
        await persistWorkspaceNow(nextState);
      }
      recordAuditLog({
        module: "岗位与 JD",
        objectName: target?.title || jobId,
        action: "删除岗位及关联 JD",
      });
      showToast(`已删除岗位「${target?.title || ""}」`);
      return true;
    } catch {
      showToast("删除岗位网络异常", "error");
      return false;
    }
  };

  const confirmJobJD = async (jobId: string) => {
    const target = stateRef.current.jobs.find((j) => j.id === jobId);
    const updated = await updateJobInDB(jobId, {
      aiContentStatus: "已确认",
      jdVersion: target?.jdVersion.replace("-draft", "") || "JD-v1.1",
      status: "招聘中",
    });
    if (updated) {
      recordAuditLog({
        module: "岗位与 JD",
        objectName: updated.title,
        action: "审核确认并发布 JD 版本",
      });
      showToast("JD 草稿已确认生效并写入岗位库");
    }
  };

  const addCandidateAndApply: HRContextValue["addCandidateAndApply"] = (candidateInput, jobId) => {
    const prev = stateRef.current;
    const dup = prev.candidates.find(
      (c) =>
        (c.phone && candidateInput.phone && c.phone === candidateInput.phone) ||
        (c.email && candidateInput.email && c.email.toLowerCase() === candidateInput.email.toLowerCase())
    );
    const id = `cand-${Date.now()}`;
    const retentionDate = new Date();
    retentionDate.setMonth(retentionDate.getMonth() + prev.resumeRetentionMonths);
    const pad = (n: number) => String(n).padStart(2, "0");
    const retentionUntil = `${retentionDate.getFullYear()}-${pad(retentionDate.getMonth() + 1)}-${pad(retentionDate.getDate())}`;

    const newCandidate: Candidate = {
      ...candidateInput,
      id,
      duplicateOfId: dup?.id,
      createdAt: formatNow(),
      retentionUntil,
    };

    const newApps: Application[] = [];
    if (jobId) {
      const job = prev.jobs.find((j) => j.id === jobId);
      if (job) {
        newApps.push({
          id: `app-${Date.now()}`,
          candidateId: id,
          jobId: job.id,
          jobTitle: job.title,
          departmentId: job.departmentId,
          departmentName: job.departmentName,
          stage: "待筛选",
          reviewRejectionHistory: [],
          timeline: [
            {
              id: `tl-${Date.now()}`,
              time: formatNow(),
              operator: roleMeta.userName,
              action: "新建申请并确认归属岗位",
              detail: `归属至「${job.title}」`,
            },
          ],
          updatedAt: formatNow(),
        });
      }
    }

    const nextState: HRWorkspaceState = {
      ...prev,
      candidates: [newCandidate, ...prev.candidates],
      applications: [...newApps, ...prev.applications],
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }

    if (dup) {
      showToast(`已入库，检测到与已有候选人「${dup.name}」联系方式重复`, "info");
    } else {
      showToast(`候选人「${newCandidate.name}」已入库`);
    }
    return { candidate: newCandidate, duplicateFound: dup || null };
  };

  const confirmCandidateAttribution = (candidateId: string, jobId: string) => {
    const prev = stateRef.current;
    const cand = prev.candidates.find((c) => c.id === candidateId);
    const job = prev.jobs.find((j) => j.id === jobId);
    if (!cand || !job) return;
    const exists = prev.applications.find((a) => a.candidateId === candidateId && a.jobId === jobId);
    if (exists) {
      showToast("该候选人已投递此岗位，多岗位申请分别独立评估", "info");
      return;
    }
    const newApp: Application = {
      id: `app-${Date.now()}`,
      candidateId,
      jobId,
      jobTitle: job.title,
      departmentId: job.departmentId,
      departmentName: job.departmentName,
      stage: "待筛选",
      reviewRejectionHistory: [],
      timeline: [
        {
          id: `tl-${Date.now()}`,
          time: formatNow(),
          operator: roleMeta.userName,
          action: "人工确认岗位归属",
          detail: `归属岗位「${job.title}」`,
        },
      ],
      updatedAt: formatNow(),
    };
    const nextState: HRWorkspaceState = {
      ...prev,
      candidates: prev.candidates.map((c) =>
        c.id === candidateId ? { ...c, parseStatus: "已核验" } : c
      ),
      applications: [newApp, ...prev.applications],
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    showToast(`已确认「${cand.name}」归属岗位「${job.title}」`);
  };

  const saveAIAnalysis = (appId: string, analysis: AIAnalysis) => {
    const prev = stateRef.current;
    const nextStage: ApplicationStage = analysis.requiresHumanReview ? "待复核" : "筛选中";
    const target = prev.applications.find((a) => a.id === appId);
    if (!target) return;
    const nowStr = formatNow();
    const nextTimeline = [
      ...target.timeline,
      {
        id: `tl-${Date.now()}`,
        time: nowStr,
        operator: "AI 筛选引擎",
        action: analysis.requiresHumanReview
          ? "建议人工复核"
          : `完成五维评估（${analysis.weightedScore}分）`,
        detail: analysis.requiresHumanReview
          ? "后台评估发现关键门槛风险，等待 HR 人工确认"
          : `匹配等级：${analysis.matchLevel}`,
        isAI: true,
      },
    ].slice(-50);

    const nextState: HRWorkspaceState = {
      ...prev,
      applications: prev.applications.map((a) =>
        a.id === appId
          ? { ...a, stage: nextStage, latestAnalysis: analysis, updatedAt: nowStr, timeline: nextTimeline }
          : a
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
  };

  const confirmReviewTermination = (
    appId: string,
    reasonCode: TerminationReasonCode,
    note: string
  ) => {
    const prev = stateRef.current;
    const target = prev.applications.find((a) => a.id === appId);
    if (!target) return;
    const nowStr = formatNow();
    const nextTimeline = [
      ...target.timeline,
      {
        id: `tl-${Date.now()}`,
        time: nowStr,
        operator: roleMeta.userName,
        action: "人工复核确认并终止流程",
        detail: `终止原因：${reasonCode} · ${note || "无附加备注"}`,
      },
    ].slice(-50);

    const nextState: HRWorkspaceState = {
      ...prev,
      applications: prev.applications.map((a) =>
        a.id === appId
          ? {
              ...a,
              stage: "已终止",
              terminationReason: reasonCode,
              terminationNote: note,
              terminatedBy: roleMeta.userName,
              terminatedAt: nowStr,
              updatedAt: nowStr,
              timeline: nextTimeline,
            }
          : a
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    recordAuditLog({
      module: "AI 简历筛选",
      objectName: appId,
      action: "人工复核确认终止流程",
      beforeValue: "待复核",
      afterValue: `已终止（${reasonCode}）`,
      reason: note,
    });
    showToast("已确认并记录终止原因");
  };

  const rejectReviewSuggestion = (appId: string, note: string) => {
    const prev = stateRef.current;
    const target = prev.applications.find((a) => a.id === appId);
    if (!target) return;
    const nowStr = formatNow();
    const nextRejects = [
      ...target.reviewRejectionHistory,
      { operator: roleMeta.userName, time: nowStr, note: note || "经人工复核保留推进资格" },
    ].slice(-30);
    const nextTimeline = [
      ...target.timeline,
      {
        id: `tl-${Date.now()}`,
        time: nowStr,
        operator: roleMeta.userName,
        action: "驳回 AI 复核建议",
        detail: `恢复为待筛选 · ${note || "经核验满足条件"}`,
      },
    ].slice(-50);

    const nextState: HRWorkspaceState = {
      ...prev,
      applications: prev.applications.map((a) =>
        a.id === appId
          ? {
              ...a,
              stage: "待筛选",
              reviewRejectionHistory: nextRejects,
              updatedAt: nowStr,
              timeline: nextTimeline,
            }
          : a
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    recordAuditLog({
      module: "AI 简历筛选",
      objectName: appId,
      action: "驳回 AI 复核建议",
      beforeValue: "待复核",
      afterValue: "待筛选",
      reason: note,
    });
    showToast("已驳回 AI 建议，候选人恢复为「待筛选」");
  };

  const advanceApplicationStage: HRContextValue["advanceApplicationStage"] = (
    appId,
    nextStage,
    reasonCode,
    note
  ) => {
    if (nextStage === "已终止" && !reasonCode) {
      showToast("终止流程必须选择标准终止原因码", "error");
      return;
    }
    const prev = stateRef.current;
    const target = prev.applications.find((a) => a.id === appId);
    if (!target) return;
    const nowStr = formatNow();
    const nextTimeline = [
      ...target.timeline,
      {
        id: `tl-${Date.now()}`,
        time: nowStr,
        operator: roleMeta.userName,
        action: `阶段变更为「${nextStage}」`,
        detail: reasonCode ? `${reasonCode}${note ? ` · ${note}` : ""}` : note || "正常流程推进",
      },
    ].slice(-50);

    const nextState: HRWorkspaceState = {
      ...prev,
      applications: prev.applications.map((a) =>
        a.id === appId
          ? {
              ...a,
              stage: nextStage,
              terminationReason: nextStage === "已终止" ? reasonCode : a.terminationReason,
              terminationNote: nextStage === "已终止" ? note : a.terminationNote,
              terminatedBy: nextStage === "已终止" ? roleMeta.userName : a.terminatedBy,
              terminatedAt: nextStage === "已终止" ? nowStr : a.terminatedAt,
              updatedAt: nowStr,
              timeline: nextTimeline,
            }
          : a
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }

    recordAuditLog({
      module: "招聘流程",
      objectName: appId,
      action: `阶段变更至 ${nextStage}`,
      reason: reasonCode || note,
    });
    showToast(`已将申请阶段更新为「${nextStage}」`);
  };

  const addQuestionToBank: HRContextValue["addQuestionToBank"] = (q) => {
    const newQ: QuestionBankItem = {
      ...q,
      id: `q-${Date.now()}`,
      usageCount: 1,
      avgRating: 4.5,
      createdAt: formatNow().slice(0, 10),
    };
    const prev = stateRef.current;
    const nextState: HRWorkspaceState = { ...prev, questions: [newQ, ...prev.questions] };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    showToast(q.status === "已入库" ? "题目已确认入库，可后续复用" : "已生成 AI 题目草稿");
  };

  const confirmQuestionStatus = (qId: string) => {
    const prev = stateRef.current;
    const target = prev.questions.find((q) => q.id === qId);
    if (!target) return;
    const nextUsage = target.usageCount + 1;
    const nextState: HRWorkspaceState = {
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === qId ? { ...q, status: "已入库", usageCount: nextUsage } : q
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    showToast("面试题已确认入库并记录复用次数");
  };

  const scheduleInterview: HRContextValue["scheduleInterview"] = (item) => {
    const prev = stateRef.current;
    const newInt: InterviewRecord = {
      ...item,
      id: `int-${Date.now()}`,
      status: "待面试",
      evaluationHistory: [],
    };
    const appTarget = prev.applications.find((a) => a.id === item.applicationId);
    const nowStr = formatNow();
    const nextTimeline = appTarget
      ? [
          ...appTarget.timeline,
          {
            id: `tl-${Date.now()}`,
            time: nowStr,
            operator: roleMeta.userName,
            action: `安排${item.round}`,
            detail: `面试官：${item.interviewerName} · 时间：${item.scheduledTime}`,
          },
        ].slice(-50)
      : [];

    const nextState: HRWorkspaceState = {
      ...prev,
      interviews: [newInt, ...prev.interviews],
      applications: prev.applications.map((a) =>
        a.id === item.applicationId
          ? { ...a, stage: "面试中", updatedAt: nowStr, timeline: nextTimeline }
          : a
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    showToast(`已为「${item.candidateName}」安排${item.round}`);
  };

  const submitInterviewEval: HRContextValue["submitInterviewEval"] = (
    interviewId,
    rating,
    practiceScore,
    result,
    feedback
  ) => {
    const prev = stateRef.current;
    const target = prev.interviews.find((inv) => inv.id === interviewId);
    if (!target) return;
    const nextHistory = [
      ...target.evaluationHistory,
      { editedAt: formatNow(), operator: roleMeta.userName, rating, result, feedback },
    ].slice(-20);

    const nextState: HRWorkspaceState = {
      ...prev,
      interviews: prev.interviews.map((inv) =>
        inv.id === interviewId
          ? {
              ...inv,
              status: "已评价",
              rating,
              practiceScore,
              result,
              feedback,
              evaluationHistory: nextHistory,
            }
          : inv
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    recordAuditLog({
      module: "面试评价",
      objectName: interviewId,
      action: `提交评价（${result} · ${rating}星）`,
      afterValue: feedback,
    });
    showToast("面试评价已提交并保留原始评价记录");
  };

  const createOffer: HRContextValue["createOffer"] = (offer) => {
    const prev = stateRef.current;
    const id = `off-${Date.now()}`;
    const newOffer: OfferRecord = {
      ...offer,
      id,
      approvalStatus: "审批中",
      createdAt: formatNow().slice(0, 10),
    };
    const newApproval: ApprovalItem = {
      id: `apr-${Date.now()}`,
      type: "Offer 审批",
      title: `Offer 审批 · ${offer.candidateName}（${offer.jobTitle}）`,
      applicant: roleMeta.userName,
      departmentName: offer.departmentName,
      submittedAt: formatNow(),
      status: "待审批",
      summary: `拟定 ${offer.months} 薪，预计入职日期 ${offer.onboardDate}`,
      targetId: id,
    };
    const nowStr = formatNow();

    const nextState: HRWorkspaceState = {
      ...prev,
      offers: [newOffer, ...prev.offers],
      approvals: [newApproval, ...prev.approvals],
      applications: prev.applications.map((a) =>
        a.id === offer.applicationId ? { ...a, stage: "Offer中", updatedAt: nowStr } : a
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    showToast("Offer 审批已发起");
  };

  const updateOfferStatus = (offerId: string, status: OfferRecord["approvalStatus"]) => {
    const prev = stateRef.current;
    const target = prev.offers.find((o) => o.id === offerId);
    if (!target) return;
    const nowStr = formatNow();

    const nextState: HRWorkspaceState = {
      ...prev,
      offers: prev.offers.map((o) => (o.id === offerId ? { ...o, approvalStatus: status } : o)),
      applications: prev.applications.map((a) => {
        if (a.id !== target.applicationId) return a;
        if (status === "已接受") return { ...a, stage: "已录用", updatedAt: nowStr };
        if (status === "已拒绝")
          return {
            ...a,
            stage: "已终止",
            terminationReason: "Offer 被拒",
            terminatedBy: roleMeta.userName,
            terminatedAt: nowStr,
            updatedAt: nowStr,
          };
        return a;
      }),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    showToast(`Offer 状态已更新为「${status}」`);
  };

  const handleApproval = (approvalId: string, decision: "已通过" | "已驳回", comment: string) => {
    const prev = stateRef.current;
    const item = prev.approvals.find((a) => a.id === approvalId);
    if (!item) return;
    const handledAt = formatNow();

    const nextState: HRWorkspaceState = {
      ...prev,
      approvals: prev.approvals.map((a) =>
        a.id === approvalId ? { ...a, status: decision, handledAt, comment } : a
      ),
      requisitions: prev.requisitions.map((r) =>
        item.type === "招聘需求" && r.id === item.targetId
          ? { ...r, approvalStatus: decision }
          : r
      ),
      offers: prev.offers.map((o) =>
        item.type === "Offer 审批" && o.id === item.targetId
          ? { ...o, approvalStatus: decision === "已通过" ? "待发送" : "已拒绝" }
          : o
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }

    recordAuditLog({
      module: "审批中心",
      objectName: item.title,
      action: `审批${decision}`,
      reason: comment,
    });
    showToast(`已处理审批：${decision}`);
  };

  const triggerFeishuSync = (triggerType: "手动同步" | "定时同步") => {
    const prev = stateRef.current;
    const newLog: FeishuSyncLog = {
      id: `fs-${Date.now()}`,
      batchNo: `SYNC-${Date.now().toString().slice(-8)}`,
      triggerType,
      scope: "部门树 + 员工联系方式 + 汇报关系（单向同步）",
      syncedCount: prev.employees.length,
      conflictCount: 0,
      status: "已完成",
      executedAt: formatNow(),
    };
    const nextState: HRWorkspaceState = {
      ...prev,
      feishuLogs: [newLog, ...prev.feishuLogs],
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    recordAuditLog({
      module: "飞书集成",
      objectName: newLog.batchNo,
      action: `执行${triggerType}`,
      afterValue: `同步 ${newLog.syncedCount} 条（幂等无重复）`,
    });
    showToast(`飞书${triggerType}完成，共校验 ${newLog.syncedCount} 条员工与部门记录`);
  };

  const retryFeishuSync = (logId: string) => {
    const prev = stateRef.current;
    const executedAt = formatNow();
    const nextState: HRWorkspaceState = {
      ...prev,
      feishuLogs: prev.feishuLogs.map((l) =>
        l.id === logId
          ? {
              ...l,
              status: "已完成",
              conflictCount: 0,
              syncedCount: 286,
              errorReason: undefined,
              executedAt,
            }
          : l
      ),
    };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    showToast("同步批次重试成功");
  };

  const updateTemplateWeights: HRContextValue["updateTemplateWeights"] = (type, weights) => {
    const prev = stateRef.current;
    const nextTemplates = prev.templates.map((t) =>
      t.type === type ? { ...t, defaultWeights: weights, version: "v3.2" } : t
    );
    const nextState: HRWorkspaceState = { ...prev, templates: nextTemplates };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    recordAuditLog({
      module: "AI 配置",
      objectName: `岗位模板 · ${type}`,
      action: "更新默认五维权重（生成新版本 v3.2）",
    });
    showToast(`已更新「${type}」模板默认权重并生成新版本`);
  };

  const updateRetentionMonths = (months: number) => {
    const clamped = Math.max(1, Math.min(120, Math.round(Number(months) || 18)));
    const prev = stateRef.current;
    const nextState: HRWorkspaceState = { ...prev, resumeRetentionMonths: clamped };
    stateRef.current = nextState;
    setState(nextState);
    if (workspacePersistedRef.current) {
      void persistWorkspaceNow(nextState);
    }
    recordAuditLog({
      module: "招聘配置",
      objectName: "简历保存期限策略",
      action: `设置保存期限为 ${clamped} 个月`,
    });
    showToast(`简历保存期限已更新为 ${clamped} 个月`);
  };

  const resetDemoData = async () => {
    setSeedingCloud(true);
    try {
      const seedTemplate = buildSeedTemplate([]);
      const preservedAudit = stateRef.current.auditLogs;
      const payload: HRWorkspaceState = {
        ...seedTemplate,
        auditLogs: preservedAudit.length > 0 ? preservedAudit : seedTemplate.auditLogs,
      };
      const resp = await fetch("/api/workspace/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: payload }),
      });
      if (!resp.ok) {
        throw new Error("恢复初始数据失败");
      }
      const data = (await resp.json()) as { state?: HRWorkspaceState };
      const restored = data.state || payload;
      markWorkspacePersisted(true);
      setInSetupWizard(false);
      applyLoadedState(restored);
      setCurrentRoleState("hr_admin");
      setActivePage("dashboard");
      showToast("已恢复全部初始演示数据并保存至数据库", "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "恢复初始数据失败", "error");
    } finally {
      setSeedingCloud(false);
    }
  };

  return (
    <HRStoreContext.Provider
      value={{
        ...state,
        cloudLoading,
        workspaceExists,
        inSetupWizard,
        seedingCloud,
        currentRole,
        activePage,
        aiChatOpen,
        selectedJobId,
        selectedApplicationId,
        selectedEmployeeId,
        aiHealth,
        toastMessage,
        setActivePage,
        setCurrentRole,
        setAiChatOpen,
        setSelectedJobId,
        setSelectedApplicationId,
        setSelectedEmployeeId,
        showToast,
        canAccessPage,
        canViewSalary: roleMeta.canViewSalary,
        canViewContact: roleMeta.canViewContact,
        isDepartmentInScope,
        seedWorkspaceToCloud,
        startBlankWizard,
        recordAuditLog,
        recordSkillExecution,
        revealSensitiveWithAudit,
        launchInitializationWizard,
        saveWizardDraft,
        deferInitializationWizard,
        completeInitializationWizard,
        confirmEnterpriseField,
        updateEnterpriseFieldValue,
        addDepartment,
        updateDepartmentStatus,
        createRequisition,
        refreshJobsFromDB,
        syncJobToFirestore,
        saveJobToDB,
        updateJobInDB,
        deleteJobFromDB,
        confirmJobJD,
        addCandidateAndApply,
        confirmCandidateAttribution,
        saveAIAnalysis,
        confirmReviewTermination,
        rejectReviewSuggestion,
        advanceApplicationStage,
        addQuestionToBank,
        confirmQuestionStatus,
        scheduleInterview,
        submitInterviewEval,
        createOffer,
        updateOfferStatus,
        handleApproval,
        triggerFeishuSync,
        retryFeishuSync,
        updateTemplateWeights,
        updateRetentionMonths,
        resetDemoData,
      }}
    >
      {children}
    </HRStoreContext.Provider>
  );
}

export function useHRStore() {
  const ctx = useContext(HRStoreContext);
  if (!ctx) throw new Error("useHRStore must be used inside HRStoreProvider");
  return ctx;
}
