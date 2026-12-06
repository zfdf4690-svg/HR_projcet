import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  Application,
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
  PositionRank,
  QuestionBankItem,
  RecruitmentRequisition,
  SkillExecutionLog,
  TerminationReasonCode,
} from "../types/hr";
import { OperationType, db, handleFirestoreError } from "./firebase";

export interface CloudHRState {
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

function clampStr(v: unknown, maxLen: number, fallback = ""): string {
  const s = typeof v === "string" ? v : fallback;
  return s.slice(0, maxLen);
}

function clampNonEmpty(v: unknown, maxLen: number, fallback: string): string {
  const s = typeof v === "string" && v.trim().length > 0 ? v : fallback;
  return s.slice(0, maxLen);
}

function sanitizeId(v: string): string {
  const cleaned = v.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function clampStrList(arr: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((x): x is string => typeof x === "string")
    .slice(0, maxItems)
    .map((s) => s.slice(0, maxItemLen));
}

function clampMapList<T extends Record<string, unknown>>(arr: unknown, maxItems: number): T[] {
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, maxItems) as T[];
}

// =========================================================
// Serializers (aligned 1:1 with firebase-blueprint.json & firestore.rules)
// =========================================================

export function serializeWorkspace(
  ownerId: string,
  state: Pick<
    CloudHRState,
    "isInitialized" | "enterprise" | "templates" | "terminationReasons" | "resumeRetentionMonths"
  >,
  isCreate: boolean
) {
  const ent = state.enterprise;
  const payload: Record<string, unknown> = {
    id: sanitizeId(ownerId),
    ownerId: sanitizeId(ownerId),
    isInitialized: Boolean(state.isInitialized),
    enterprise: {
      name: clampNonEmpty(ent.name, 160, "未命名企业"),
      industry: clampStr(ent.industry, 160),
      scale: clampStr(ent.scale, 120),
      location: clampStr(ent.location, 160),
      stage: clampStr(ent.stage, 120),
      feishuConnected: Boolean(ent.feishuConnected),
      policyFiles: clampMapList(ent.policyFiles, 30),
      currentVersion: clampNonEmpty(ent.currentVersion, 64, "Ctx-v1.0"),
      fields: clampMapList(ent.fields, 10),
      history: clampMapList(ent.history, 30),
      recruitingChannels: clampStrList(ent.recruitingChannels, 20, 40),
      customSchemaFields: clampStrList(ent.customSchemaFields, 20, 80),
    },
    templates: clampMapList(state.templates, 12),
    terminationReasons: clampStrList(state.terminationReasons, 20, 120),
    resumeRetentionMonths: Math.max(1, Math.min(120, Math.round(state.resumeRetentionMonths || 18))),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

export function serializeDepartment(ownerId: string, d: Department, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(d.id),
    ownerId: sanitizeId(ownerId),
    code: clampNonEmpty(d.code, 64, "ORG"),
    name: clampNonEmpty(d.name, 120, "未命名部门"),
    parentId: d.parentId ? clampStr(d.parentId, 128) : null,
    leaderName: clampStr(d.leaderName, 80),
    headcount: Math.max(0, Math.round(Number(d.headcount) || 0)),
    status: d.status === "停用" ? "停用" : "启用",
    effectiveDate: clampStr(d.effectiveDate, 32),
    description: clampStr(d.description, 1000),
    changeLogs: clampMapList(d.changeLogs, 50),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializePosition(ownerId: string, p: PositionRank, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(p.id),
    ownerId: sanitizeId(ownerId),
    title: clampStr(p.title, 120, "岗位"),
    code: clampStr(p.code, 64, "POS"),
    departmentId: clampStr(p.departmentId, 128, "dept-rd"),
    departmentName: clampStr(p.departmentName, 120, "产品研发部"),
    jobType: p.jobType,
    rankRange: clampStr(p.rankRange, 64),
    standardHeadcount: Math.round(Number(p.standardHeadcount) || 0),
    currentCount: Math.round(Number(p.currentCount) || 0),
    status: p.status === "停用" ? "停用" : "启用",
    updatedAt: serverTimestamp(),
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeEmployee(ownerId: string, e: Employee, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(e.id),
    ownerId: sanitizeId(ownerId),
    empNo: clampStr(e.empNo, 64, "EMP"),
    name: clampStr(e.name, 80, "员工"),
    departmentId: clampStr(e.departmentId, 128, "dept-rd"),
    departmentName: clampStr(e.departmentName, 120, "产品研发部"),
    positionTitle: clampStr(e.positionTitle, 120),
    rank: clampStr(e.rank, 64),
    managerName: clampStr(e.managerName, 80),
    workLocation: clampStr(e.workLocation, 120),
    hireDate: clampStr(e.hireDate, 32),
    status: e.status,
    phone: clampStr(e.phone, 40),
    email: clampStr(e.email, 160),
    monthlySalary: Math.max(0, Number(e.monthlySalary) || 0),
    education: clampStr(e.education, 200),
    workExperienceSummary: clampStr(e.workExperienceSummary, 2000),
    attachments: clampMapList(e.attachments, 20),
    employmentHistory: clampMapList(e.employmentHistory, 30),
    operationLogs: clampMapList(e.operationLogs, 50),
    source: e.source === "飞书同步" ? "飞书同步" : "HR录入",
    updatedAt: serverTimestamp(),
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeRequisition(ownerId: string, r: RecruitmentRequisition, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(r.id),
    ownerId: sanitizeId(ownerId),
    code: clampStr(r.code, 64, "REQ"),
    title: clampStr(r.title, 160, "招聘需求"),
    departmentId: clampStr(r.departmentId, 128, "dept-rd"),
    departmentName: clampStr(r.departmentName, 120, "产品研发部"),
    jobType: r.jobType,
    headcount: Math.max(1, Math.round(Number(r.headcount) || 1)),
    filledCount: Math.max(0, Math.round(Number(r.filledCount) || 0)),
    urgency: r.urgency === "紧急" ? "紧急" : "普通",
    expectedOnboardDate: clampStr(r.expectedOnboardDate, 32),
    requester: clampStr(r.requester, 80),
    approvalStatus: r.approvalStatus,
    reason: clampStr(r.reason, 2000),
    createdAtText: clampStr(r.createdAt, 32),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

// Explicitly excludes hidden AI Must items & 5-dim weights
export function serializeJobExplicit(ownerId: string, j: JobPosting, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(j.id),
    ownerId: sanitizeId(ownerId),
    requisitionId: clampStr(j.requisitionId, 128),
    title: clampNonEmpty(j.title, 160, "岗位"),
    departments: clampStrList(j.departments?.length ? j.departments : [j.departmentName || "产品研发部"], 20, 120),
    departmentId: clampNonEmpty(j.departmentId, 128, "dept-rd"),
    departmentName: clampNonEmpty(j.departmentName, 120, "产品研发部"),
    jobType: j.jobType,
    location: clampStr(j.location, 120),
    employmentType: j.employmentType || "全职",
    headcount: Math.max(1, Math.round(Number(j.headcount) || 1)),
    reportTo: clampStr(j.reportTo, 120),
    salaryRange: clampStr(j.salaryRange, 120),
    status: j.status,
    aiContentStatus: j.aiContentStatus,
    jdVersion: clampNonEmpty(j.jdVersion, 64, "JD-v1.0"),
    contextSnapshotVersion: clampStr(j.contextSnapshotVersion, 64),
    summary: clampStr(j.summary, 4000),
    responsibilities: clampStrList(j.responsibilities, 30, 500),
    mustRequirements: clampStrList(j.mustRequirements, 30, 500),
    preferredRequirements: clampStrList(j.preferredRequirements, 30, 500),
    companyIntro: clampStr(j.companyIntro, 4000),
    benefits: clampStr(j.benefits, 4000),
    updatedAtText: clampStr(j.updatedAt, 64),
    ownerName: clampStr(j.ownerName, 80),
    updatedAt: serverTimestamp(),
  };
  if (typeof j.jdMarkdownDoc === "string" && j.jdMarkdownDoc.length > 0) {
    payload.jdMarkdownDoc = clampStr(j.jdMarkdownDoc, 16000);
  }
  if (typeof j.hasImplicitRules === "boolean") {
    payload.hasImplicitRules = j.hasImplicitRules;
  }
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeCandidate(ownerId: string, c: Candidate, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(c.id),
    ownerId: sanitizeId(ownerId),
    name: clampNonEmpty(c.name, 80, "候选人"),
    phone: clampStr(c.phone, 40),
    email: clampStr(c.email, 160),
    city: clampStr(c.city, 80),
    currentCompany: clampStr(c.currentCompany, 160),
    currentTitle: clampStr(c.currentTitle, 160),
    yearsOfExp: Math.max(0, Number(c.yearsOfExp) || 0),
    highestEducation: clampStr(c.highestEducation, 80),
    school: clampStr(c.school, 160),
    expectedSalary: clampStr(c.expectedSalary, 80),
    source: c.source,
    resumeFileName: clampStr(c.resumeFileName, 200),
    resumeText: clampStr(c.resumeText, 30000),
    parsedHighlights: clampStrList(c.parsedHighlights, 30, 500),
    parseStatus: c.parseStatus === "已核验" ? "已核验" : "待核验",
    createdAtText: clampStr(c.createdAt, 64),
    retentionUntil: clampStr(c.retentionUntil, 32),
    updatedAt: serverTimestamp(),
  };
  if (c.portfolioUrl) payload.portfolioUrl = clampStr(c.portfolioUrl, 500);
  if (c.duplicateOfId) payload.duplicateOfId = clampStr(c.duplicateOfId, 128);
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeApplication(ownerId: string, a: Application, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(a.id),
    ownerId: sanitizeId(ownerId),
    candidateId: sanitizeId(a.candidateId),
    jobId: sanitizeId(a.jobId),
    jobTitle: clampStr(a.jobTitle, 160, "岗位"),
    departmentId: clampStr(a.departmentId, 128, "dept-rd"),
    departmentName: clampStr(a.departmentName, 120, "产品研发部"),
    stage: a.stage,
    reviewRejectionHistory: clampMapList(a.reviewRejectionHistory, 30),
    timeline: clampMapList(a.timeline, 50),
    updatedAtText: clampStr(a.updatedAt, 64),
    updatedAt: serverTimestamp(),
  };
  if (a.terminationReason) payload.terminationReason = clampStr(a.terminationReason, 120);
  if (a.terminationNote !== undefined) payload.terminationNote = clampStr(a.terminationNote, 1000);
  if (a.terminatedBy) payload.terminatedBy = clampStr(a.terminatedBy, 80);
  if (a.terminatedAt) payload.terminatedAtText = clampStr(a.terminatedAt, 64);
  if (a.latestAnalysis) payload.latestAnalysis = a.latestAnalysis;
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeQuestion(ownerId: string, q: QuestionBankItem, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(q.id),
    ownerId: sanitizeId(ownerId),
    category: q.category,
    question: clampStr(q.question, 2000, "面试问题"),
    focusPoint: clampStr(q.focusPoint, 1000),
    followUpHint: clampStr(q.followUpHint, 1000),
    jobTypes: clampStrList(q.jobTypes, 10, 40),
    round: q.round,
    usageCount: Math.max(0, Math.round(Number(q.usageCount) || 0)),
    avgRating: Number(q.avgRating) || 4.5,
    status: q.status === "已入库" ? "已入库" : "AI 草稿",
    createdAtText: clampStr(q.createdAt, 32),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeInterview(ownerId: string, inv: InterviewRecord, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(inv.id),
    ownerId: sanitizeId(ownerId),
    applicationId: sanitizeId(inv.applicationId),
    candidateId: sanitizeId(inv.candidateId),
    candidateName: clampStr(inv.candidateName, 80, "候选人"),
    jobId: sanitizeId(inv.jobId),
    jobTitle: clampStr(inv.jobTitle, 160, "岗位"),
    departmentId: clampStr(inv.departmentId, 128, "dept-rd"),
    round: inv.round,
    format: inv.format,
    interviewerName: clampStr(inv.interviewerName, 80),
    scheduledTime: clampStr(inv.scheduledTime, 64),
    questionsUsed: clampStrList(inv.questionsUsed, 20, 500),
    status: inv.status,
    evaluationHistory: clampMapList(inv.evaluationHistory, 20),
    updatedAt: serverTimestamp(),
  };
  if (inv.practiceTaskTitle) payload.practiceTaskTitle = clampStr(inv.practiceTaskTitle, 200);
  if (inv.practiceTaskPrompt) payload.practiceTaskPrompt = clampStr(inv.practiceTaskPrompt, 4000);
  if (typeof inv.rating === "number") payload.rating = inv.rating;
  if (typeof inv.practiceScore === "number") payload.practiceScore = inv.practiceScore;
  if (inv.result) payload.result = inv.result;
  if (inv.feedback !== undefined) payload.feedback = clampStr(inv.feedback, 4000);
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeOffer(ownerId: string, o: OfferRecord, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(o.id),
    ownerId: sanitizeId(ownerId),
    applicationId: sanitizeId(o.applicationId),
    candidateName: clampStr(o.candidateName, 80, "候选人"),
    jobTitle: clampStr(o.jobTitle, 160, "岗位"),
    departmentName: clampStr(o.departmentName, 120, "产品研发部"),
    monthlySalary: Math.max(0, Number(o.monthlySalary) || 0),
    months: Math.max(1, Math.round(Number(o.months) || 12)),
    onboardDate: clampStr(o.onboardDate, 32),
    approvalStatus: o.approvalStatus,
    ownerName: clampStr(o.ownerName, 80),
    createdAtText: clampStr(o.createdAt, 32),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeApproval(ownerId: string, a: ApprovalItem, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(a.id),
    ownerId: sanitizeId(ownerId),
    type: a.type,
    title: clampStr(a.title, 200, "审批单"),
    applicant: clampStr(a.applicant, 80),
    departmentName: clampStr(a.departmentName, 120),
    submittedAtText: clampStr(a.submittedAt, 64),
    status: a.status,
    summary: clampStr(a.summary, 2000),
    updatedAt: serverTimestamp(),
  };
  if (a.targetId) payload.targetId = clampStr(a.targetId, 128);
  if (a.handledAt) payload.handledAtText = clampStr(a.handledAt, 64);
  if (a.comment !== undefined) payload.comment = clampStr(a.comment, 1000);
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeFeishuLog(ownerId: string, l: FeishuSyncLog, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(l.id),
    ownerId: sanitizeId(ownerId),
    batchNo: clampStr(l.batchNo, 64, "SYNC"),
    triggerType: l.triggerType,
    scope: clampStr(l.scope, 300, "组织同步"),
    syncedCount: Math.max(0, Math.round(Number(l.syncedCount) || 0)),
    conflictCount: Math.max(0, Math.round(Number(l.conflictCount) || 0)),
    status: l.status,
    executedAtText: clampStr(l.executedAt, 64),
    updatedAt: serverTimestamp(),
  };
  if (l.errorReason) payload.errorReason = clampStr(l.errorReason, 1000);
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeSkillExec(ownerId: string, s: SkillExecutionLog, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(s.id),
    ownerId: sanitizeId(ownerId),
    taskType: s.taskType,
    targetName: clampNonEmpty(s.targetName, 200, "AI 任务"),
    operator: clampStr(s.operator, 80),
    model: clampNonEmpty(s.model, 80, "gemini-4-hydrogen"),
    promptVersion: clampStr(s.promptVersion, 64),
    status: s.status,
    executedAtText: clampStr(s.executedAt, 64),
    updatedAt: serverTimestamp(),
  };
  if (s.errorMessage) payload.errorMessage = clampStr(s.errorMessage, 1000);
  if (isCreate) payload.createdAt = serverTimestamp();
  return payload;
}

export function serializeAuditLog(ownerId: string, l: AuditLogItem) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(l.id),
    ownerId: sanitizeId(ownerId),
    timeText: clampStr(l.time, 64),
    operator: clampStr(l.operator, 80),
    role: clampStr(l.role, 64),
    module: clampNonEmpty(l.module, 80, "系统操作"),
    objectName: clampNonEmpty(l.objectName, 200, "对象"),
    action: clampNonEmpty(l.action, 200, "变更"),
    createdAt: serverTimestamp(),
  };
  if (l.beforeValue !== undefined) payload.beforeValue = clampStr(l.beforeValue, 1000);
  if (l.afterValue !== undefined) payload.afterValue = clampStr(l.afterValue, 1000);
  if (l.reason !== undefined) payload.reason = clampStr(l.reason, 1000);
  return payload;
}

// =========================================================
// Deserializers (Firestore -> Frontend HR Types)
// =========================================================

function mapDoc<T>(raw: Record<string, unknown>, extra: Partial<T> = {}): T {
  const copy = { ...raw };
  delete copy.ownerId;
  delete copy.createdAt;
  delete copy.updatedAt;
  return { ...copy, ...extra } as T;
}

async function listScopedCollection<T>(
  colName: string,
  ownerId: string,
  transform: (raw: Record<string, unknown>) => T
): Promise<T[]> {
  try {
    const q = query(
      collection(db, colName),
      where("ownerId", "==", ownerId),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => transform(d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

export async function loadCloudWorkspace(
  ownerId: string
): Promise<{ exists: boolean; state: CloudHRState | null }> {
  const wsPath = `workspaces/${ownerId}`;
  let wsSnap;
  try {
    wsSnap = await getDoc(doc(db, "workspaces", ownerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, wsPath);
  }

  if (!wsSnap.exists()) {
    return { exists: false, state: null };
  }

  const ws = wsSnap.data() as Record<string, unknown>;

  const [
    departments,
    positions,
    employees,
    requisitions,
    jobs,
    candidates,
    applications,
    questions,
    interviews,
    offers,
    approvals,
    feishuLogs,
    skillExecutions,
    auditLogs,
  ] = await Promise.all([
    listScopedCollection<Department>("departments", ownerId, (r) => mapDoc<Department>(r)),
    listScopedCollection<PositionRank>("positions", ownerId, (r) => mapDoc<PositionRank>(r)),
    listScopedCollection<Employee>("employees", ownerId, (r) => mapDoc<Employee>(r)),
    listScopedCollection<RecruitmentRequisition>("requisitions", ownerId, (r) =>
      mapDoc<RecruitmentRequisition>(r, {
        createdAt: String(r.createdAtText || ""),
      })
    ),
    listScopedCollection<JobPosting>("jobs", ownerId, (r) =>
      mapDoc<JobPosting>(r, {
        updatedAt: String(r.updatedAtText || ""),
      })
    ),
    listScopedCollection<Candidate>("candidates", ownerId, (r) =>
      mapDoc<Candidate>(r, {
        createdAt: String(r.createdAtText || ""),
      })
    ),
    listScopedCollection<Application>("applications", ownerId, (r) =>
      mapDoc<Application>(r, {
        updatedAt: String(r.updatedAtText || ""),
        terminatedAt: r.terminatedAtText ? String(r.terminatedAtText) : undefined,
      })
    ),
    listScopedCollection<QuestionBankItem>("questions", ownerId, (r) =>
      mapDoc<QuestionBankItem>(r, {
        createdAt: String(r.createdAtText || ""),
      })
    ),
    listScopedCollection<InterviewRecord>("interviews", ownerId, (r) =>
      mapDoc<InterviewRecord>(r)
    ),
    listScopedCollection<OfferRecord>("offers", ownerId, (r) =>
      mapDoc<OfferRecord>(r, {
        createdAt: String(r.createdAtText || ""),
      })
    ),
    listScopedCollection<ApprovalItem>("approvals", ownerId, (r) =>
      mapDoc<ApprovalItem>(r, {
        submittedAt: String(r.submittedAtText || ""),
        handledAt: r.handledAtText ? String(r.handledAtText) : undefined,
      })
    ),
    listScopedCollection<FeishuSyncLog>("feishu_sync_logs", ownerId, (r) =>
      mapDoc<FeishuSyncLog>(r, {
        executedAt: String(r.executedAtText || ""),
      })
    ),
    listScopedCollection<SkillExecutionLog>("skill_executions", ownerId, (r) =>
      mapDoc<SkillExecutionLog>(r, {
        executedAt: String(r.executedAtText || ""),
      })
    ),
    listScopedCollection<AuditLogItem>("audit_logs", ownerId, (r) =>
      mapDoc<AuditLogItem>(r, {
        time: String(r.timeText || ""),
      })
    ),
  ]);

  return {
    exists: true,
    state: {
      isInitialized: Boolean(ws.isInitialized),
      enterprise: ws.enterprise as EnterpriseProfile,
      templates: (ws.templates || []) as JobTypeTemplate[],
      terminationReasons: (ws.terminationReasons || []) as TerminationReasonCode[],
      resumeRetentionMonths: Number(ws.resumeRetentionMonths || 18),
      departments,
      positions,
      employees,
      requisitions,
      jobs,
      candidates,
      applications,
      questions,
      interviews,
      offers,
      approvals,
      feishuLogs,
      skillExecutions,
      auditLogs,
    },
  };
}

// =========================================================
// Safe Single-Doc & Batch Mutations with Error Context
// =========================================================

export async function createDocSafe(
  colName: string,
  docId: string,
  payload: Record<string, unknown>
) {
  const path = `${colName}/${docId}`;
  try {
    await setDoc(doc(db, colName, docId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateDocSafe(
  colName: string,
  docId: string,
  patch: Record<string, unknown>
) {
  const path = `${colName}/${docId}`;
  try {
    await updateDoc(doc(db, colName, docId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDocSafe(colName: string, docId: string) {
  const safeId = sanitizeId(docId);
  const path = `${colName}/${safeId}`;
  try {
    const snap = await getDoc(doc(db, colName, safeId));
    if (!snap.exists()) return;
    await deleteDoc(doc(db, colName, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function workspaceDocExists(ownerId: string): Promise<boolean> {
  const path = `workspaces/${ownerId}`;
  try {
    const snap = await getDoc(doc(db, "workspaces", ownerId));
    return snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function upsertWorkspaceSafe(
  ownerId: string,
  wsState: Pick<
    CloudHRState,
    "isInitialized" | "enterprise" | "templates" | "terminationReasons" | "resumeRetentionMonths"
  >
): Promise<"created" | "updated"> {
  const wsRef = doc(db, "workspaces", ownerId);
  const wsPath = `workspaces/${ownerId}`;
  let snap;
  try {
    snap = await getDoc(wsRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, wsPath);
  }

  if (!snap.exists()) {
    const payload = serializeWorkspace(ownerId, wsState, true);
    try {
      await setDoc(wsRef, payload);
      return "created";
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, wsPath);
    }
  } else {
    const serialized = serializeWorkspace(ownerId, wsState, false);
    try {
      await updateDoc(wsRef, {
        isInitialized: serialized.isInitialized,
        enterprise: serialized.enterprise,
        updatedAt: serverTimestamp(),
      });
      return "updated";
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, wsPath);
    }
  }
}

export async function upsertJobSafe(ownerId: string, job: JobPosting): Promise<void> {
  const safeId = sanitizeId(job.id);
  const jobRef = doc(db, "jobs", safeId);
  const jobPath = `jobs/${safeId}`;
  let snap;
  try {
    snap = await getDoc(jobRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, jobPath);
  }

  if (!snap.exists()) {
    try {
      await setDoc(jobRef, serializeJobExplicit(ownerId, job, true));
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, jobPath);
    }
  } else {
    const serialized = serializeJobExplicit(ownerId, job, false);
    delete serialized.id;
    delete serialized.ownerId;
    delete serialized.createdAt;
    try {
      await updateDoc(jobRef, serialized);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, jobPath);
    }
  }
}

export async function syncWizardDepartmentsSafe(
  ownerId: string,
  departments: Department[]
): Promise<void> {
  for (const dept of departments) {
    const safeId = sanitizeId(dept.id);
    const deptRef = doc(db, "departments", safeId);
    const deptPath = `departments/${safeId}`;
    let snap;
    try {
      snap = await getDoc(deptRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, deptPath);
    }
    if (!snap.exists()) {
      try {
        await setDoc(deptRef, serializeDepartment(ownerId, dept, true));
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, deptPath);
      }
    } else {
      const serialized = serializeDepartment(ownerId, dept, false);
      try {
        await updateDoc(deptRef, {
          name: serialized.name,
          leaderName: serialized.leaderName,
          headcount: serialized.headcount,
          description: serialized.description,
          status: serialized.status,
          changeLogs: serialized.changeLogs,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, deptPath);
      }
    }
  }
}

export async function clearMutableWorkspaceDocs(ownerId: string) {
  const collectionsToClear = [
    "interviews",
    "offers",
    "applications",
    "candidates",
    "jobs",
    "requisitions",
    "employees",
    "positions",
    "departments",
    "questions",
    "approvals",
    "feishu_sync_logs",
    "skill_executions",
  ];
  const batch = writeBatch(db);
  batch.delete(doc(db, "workspaces", ownerId));

  for (const colName of collectionsToClear) {
    try {
      const q = query(
        collection(db, colName),
        where("ownerId", "==", ownerId),
        limit(200)
      );
      const snap = await getDocs(q);
      snap.docs.forEach((d) => batch.delete(d.ref));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colName);
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workspaces/${ownerId}`);
  }
}

export function buildScopedSeedState(
  ownerId: string,
  base: CloudHRState
): CloudHRState {
  const prefix = sanitizeId(ownerId).slice(0, 10);
  const mapId = (id: string) => sanitizeId(`${prefix}_${id}`);
  const optMapId = (id?: string | null) => (id ? mapId(id) : id);

  return {
    ...base,
    departments: base.departments.map((d) => ({
      ...d,
      id: mapId(d.id),
      parentId: d.parentId ? mapId(d.parentId) : null,
    })),
    positions: base.positions.map((p) => ({
      ...p,
      id: mapId(p.id),
      departmentId: mapId(p.departmentId),
    })),
    employees: base.employees.map((e) => ({
      ...e,
      id: mapId(e.id),
      departmentId: mapId(e.departmentId),
    })),
    requisitions: base.requisitions.map((r) => ({
      ...r,
      id: mapId(r.id),
      departmentId: mapId(r.departmentId),
    })),
    jobs: base.jobs.map((j) => ({
      ...j,
      id: mapId(j.id),
      requisitionId: j.requisitionId ? mapId(j.requisitionId) : "",
      departmentId: mapId(j.departmentId),
    })),
    candidates: base.candidates.map((c) => ({
      ...c,
      id: mapId(c.id),
      duplicateOfId: optMapId(c.duplicateOfId) as string | undefined,
    })),
    applications: base.applications.map((a) => ({
      ...a,
      id: mapId(a.id),
      candidateId: mapId(a.candidateId),
      jobId: mapId(a.jobId),
      departmentId: mapId(a.departmentId),
    })),
    questions: base.questions.map((q) => ({
      ...q,
      id: mapId(q.id),
    })),
    interviews: base.interviews.map((inv) => ({
      ...inv,
      id: mapId(inv.id),
      applicationId: mapId(inv.applicationId),
      candidateId: mapId(inv.candidateId),
      jobId: mapId(inv.jobId),
      departmentId: mapId(inv.departmentId),
    })),
    offers: base.offers.map((o) => ({
      ...o,
      id: mapId(o.id),
      applicationId: mapId(o.applicationId),
    })),
    approvals: base.approvals.map((apr) => ({
      ...apr,
      id: mapId(apr.id),
      targetId: apr.targetId ? mapId(apr.targetId) : undefined,
    })),
    feishuLogs: base.feishuLogs.map((l) => ({
      ...l,
      id: mapId(l.id),
    })),
    skillExecutions: base.skillExecutions.map((s) => ({
      ...s,
      id: mapId(s.id),
    })),
    auditLogs: base.auditLogs.map((aud) => ({
      ...aud,
      id: mapId(aud.id),
    })),
  };
}

export async function seedCloudWorkspaceBatch(
  ownerId: string,
  seed: CloudHRState,
  includeAuditLogs = true
) {
  const batch = writeBatch(db);
  const deptIdSet = new Set(seed.departments.map((d) => sanitizeId(d.id)));
  const jobIdSet = new Set(seed.jobs.map((j) => sanitizeId(j.id)));
  const candIdSet = new Set(seed.candidates.map((c) => sanitizeId(c.id)));
  const validApps = seed.applications.filter(
    (a) => candIdSet.has(sanitizeId(a.candidateId)) && jobIdSet.has(sanitizeId(a.jobId))
  );
  const appIdSet = new Set(validApps.map((a) => sanitizeId(a.id)));

  batch.set(doc(db, "workspaces", ownerId), serializeWorkspace(ownerId, seed, true));

  seed.departments.forEach((d) =>
    batch.set(doc(db, "departments", sanitizeId(d.id)), serializeDepartment(ownerId, d, true))
  );
  seed.positions
    .filter((p) => deptIdSet.has(sanitizeId(p.departmentId)))
    .forEach((p) =>
      batch.set(doc(db, "positions", sanitizeId(p.id)), serializePosition(ownerId, p, true))
    );
  seed.employees
    .filter((e) => deptIdSet.has(sanitizeId(e.departmentId)))
    .forEach((e) =>
      batch.set(doc(db, "employees", sanitizeId(e.id)), serializeEmployee(ownerId, e, true))
    );
  seed.requisitions
    .filter((r) => deptIdSet.has(sanitizeId(r.departmentId)))
    .forEach((r) =>
      batch.set(doc(db, "requisitions", sanitizeId(r.id)), serializeRequisition(ownerId, r, true))
    );
  seed.jobs.forEach((j) =>
    batch.set(doc(db, "jobs", sanitizeId(j.id)), serializeJobExplicit(ownerId, j, true))
  );
  seed.candidates.forEach((c) =>
    batch.set(doc(db, "candidates", sanitizeId(c.id)), serializeCandidate(ownerId, c, true))
  );
  validApps.forEach((a) =>
    batch.set(doc(db, "applications", sanitizeId(a.id)), serializeApplication(ownerId, a, true))
  );
  seed.questions.forEach((q) =>
    batch.set(doc(db, "questions", sanitizeId(q.id)), serializeQuestion(ownerId, q, true))
  );
  seed.interviews
    .filter((inv) => appIdSet.has(sanitizeId(inv.applicationId)))
    .forEach((inv) =>
      batch.set(doc(db, "interviews", sanitizeId(inv.id)), serializeInterview(ownerId, inv, true))
    );
  seed.offers
    .filter((o) => appIdSet.has(sanitizeId(o.applicationId)))
    .forEach((o) =>
      batch.set(doc(db, "offers", sanitizeId(o.id)), serializeOffer(ownerId, o, true))
    );
  seed.approvals.forEach((apr) =>
    batch.set(doc(db, "approvals", sanitizeId(apr.id)), serializeApproval(ownerId, apr, true))
  );
  seed.feishuLogs.forEach((l) =>
    batch.set(doc(db, "feishu_sync_logs", sanitizeId(l.id)), serializeFeishuLog(ownerId, l, true))
  );
  seed.skillExecutions.forEach((s) =>
    batch.set(doc(db, "skill_executions", sanitizeId(s.id)), serializeSkillExec(ownerId, s, true))
  );
  if (includeAuditLogs) {
    seed.auditLogs.forEach((aud) =>
      batch.set(doc(db, "audit_logs", sanitizeId(aud.id)), serializeAuditLog(ownerId, aud))
    );
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${ownerId}`);
  }
}
