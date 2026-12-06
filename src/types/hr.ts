export type RoleId =
  | "hr_admin"
  | "sys_admin"
  | "recruiter"
  | "hiring_manager"
  | "interviewer"
  | "executive";

export type PageKey =
  | "dashboard"
  | "org_tree"
  | "org_positions"
  | "org_employees"
  | "planning"
  | "rec_workbench"
  | "rec_requisitions"
  | "rec_jobs"
  | "rec_talent"
  | "rec_screening"
  | "rec_pipeline"
  | "rec_interviews"
  | "rec_offers"
  | "training"
  | "performance"
  | "compensation"
  | "employee_relations"
  | "workflow"
  | "analytics"
  | "integration"
  | "settings"
  | "knowledge_base";

export type JobTypeKey =
  | "行政/职能"
  | "技术研发"
  | "AI/算法"
  | "产品/运营"
  | "销售/BD"
  | "设计/创意";

export interface FiveDimWeights {
  skill: number;
  experience: number;
  education: number;
  portfolioPerformance: number;
  industry: number;
}

export interface JobTypeTemplate {
  type: JobTypeKey;
  description: string;
  explicitTraits: string;
  defaultWeights: FiveDimWeights;
  portfolioDisplayName: string;
  practiceFormat: string;
  version: string;
}

export type ContextFieldStatus = "confirmed" | "pending" | "missing";

export interface EnterpriseContextField {
  key:
    | "mainBusiness"
    | "productsServices"
    | "targetCustomers"
    | "businessModel"
    | "hiringPrinciples";
  label: string;
  value: string;
  status: ContextFieldStatus;
  source: "manual" | "ai_extract";
  updatedAt: string;
}

export interface EnterpriseContextVersion {
  version: string;
  publishedAt: string;
  publishedBy: string;
  note: string;
  fields: EnterpriseContextField[];
}

export interface EnterpriseProfile {
  name: string;
  shortName?: string;
  industry: string;
  scale: string;
  location: string;
  province?: string;
  city?: string;
  website?: string;
  companyNature?: string;
  stage: string;
  feishuConnected: boolean;
  policyFiles: Array<{ name: string; category: string; uploadedAt: string }>;
  currentVersion: string;
  fields: EnterpriseContextField[];
  history: EnterpriseContextVersion[];
  recruitingChannels?: string[];
  customSchemaFields?: string[];
}

export interface Department {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  leaderName: string;
  headcount: number;
  status: "启用" | "停用";
  effectiveDate: string;
  description: string;
  changeLogs: Array<{ date: string; operator: string; action: string }>;
}

export interface PositionRank {
  id: string;
  title: string;
  code: string;
  departmentId: string;
  departmentName: string;
  jobType: JobTypeKey;
  rankRange: string;
  standardHeadcount: number;
  currentCount: number;
  status: "启用" | "停用";
}

export interface EmploymentHistoryItem {
  id: string;
  effectiveDate: string;
  changeType: "入职" | "转正" | "晋升" | "调岗";
  departmentName: string;
  positionTitle: string;
  rank: string;
  note: string;
}

export interface Employee {
  id: string;
  empNo: string;
  name: string;
  departmentId: string;
  departmentName: string;
  positionTitle: string;
  rank: string;
  managerName: string;
  workLocation: string;
  hireDate: string;
  status: "正式" | "试用期" | "待离职";
  phone: string;
  email: string;
  monthlySalary: number;
  education: string;
  workExperienceSummary: string;
  attachments: Array<{ name: string; size: string; uploadedAt: string }>;
  employmentHistory: EmploymentHistoryItem[];
  operationLogs: Array<{ time: string; operator: string; detail: string }>;
  source: "飞书同步" | "HR录入";
}

export interface RecruitmentRequisition {
  id: string;
  code: string;
  title: string;
  departmentId: string;
  departmentName: string;
  jobType: JobTypeKey;
  headcount: number;
  filledCount: number;
  urgency: "紧急" | "普通";
  expectedOnboardDate: string;
  requester: string;
  approvalStatus: "审批中" | "已通过" | "已驳回";
  reason: string;
  createdAt: string;
}

// Explicit JD fields only; implicit rules & AI Must checklist remain hidden in backend DB
export interface JobPosting {
  id: string;
  requisitionId: string;
  title: string;
  departments: string[];
  departmentId: string;
  departmentName: string;
  jobType: JobTypeKey;
  location: string;
  employmentType: "全职" | "兼职" | "实习" | "外包";
  headcount: number;
  reportTo: string;
  salaryRange: string;
  status: "待发布" | "招聘中" | "暂停招聘" | "已完成";
  aiContentStatus: "AI 草稿" | "已确认" | "人工创建";
  jdVersion: string;
  contextSnapshotVersion: string;
  summary: string;
  responsibilities: string[];
  mustRequirements: string[];
  preferredRequirements: string[];
  companyIntro: string;
  benefits: string;
  jdMarkdownDoc?: string;
  hasImplicitRules?: boolean;
  updatedAt: string;
  ownerName: string;
}

export interface Candidate {
  id: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  currentCompany: string;
  currentTitle: string;
  yearsOfExp: number;
  highestEducation: string;
  school: string;
  expectedSalary: string;
  source: "BOSS直聘" | "猎头推荐" | "内推" | "飞书导入" | "官网投递";
  portfolioUrl?: string;
  resumeFileName: string;
  resumeText: string;
  parsedHighlights: string[];
  parseStatus: "待核验" | "已核验";
  duplicateOfId?: string;
  createdAt: string;
  retentionUntil: string;
}

export type ApplicationStage =
  | "待筛选"
  | "筛选中"
  | "待复核"
  | "面试中"
  | "待决策"
  | "Offer中"
  | "已录用"
  | "已终止"
  | "已撤回";

export type TerminationReasonCode =
  | "硬性条件不符（经 HR 确认）"
  | "HR 淘汰"
  | "面试未通过"
  | "候选人放弃"
  | "Offer 被拒"
  | "岗位关闭";

export interface AIAnalysis {
  id: string;
  applicationId: string;
  dimensions: FiveDimWeights;
  weightedScore: number | null;
  matchLevel: "高匹配" | "中高匹配" | "中匹配" | "低匹配" | "待人工复核";
  requiresHumanReview?: boolean;
  reviewPrompt?: string;
  highlights: Array<{ point: string; evidence: string }>;
  risks: Array<{ point: string; evidence: string }>;
  missingInfo: string[];
  interviewSuggestions: string[];
  modelName: string;
  promptVersion: string;
  generatedAt: string;
}

export interface Application {
  id: string;
  candidateId: string;
  jobId: string;
  jobTitle: string;
  departmentId: string;
  departmentName: string;
  stage: ApplicationStage;
  terminationReason?: TerminationReasonCode;
  terminationNote?: string;
  terminatedBy?: string;
  terminatedAt?: string;
  reviewRejectionHistory: Array<{ operator: string; time: string; note: string }>;
  latestAnalysis?: AIAnalysis;
  timeline: Array<{
    id: string;
    time: string;
    operator: string;
    action: string;
    detail: string;
    isAI?: boolean;
  }>;
  updatedAt: string;
}

export interface QuestionBankItem {
  id: string;
  category: "能力验证题" | "经历深挖题" | "通用能力题";
  question: string;
  focusPoint: string;
  followUpHint: string;
  jobTypes: JobTypeKey[];
  round: "初面" | "复面" | "终面" | "实操评测" | "通用";
  usageCount: number;
  avgRating: number;
  status: "AI 草稿" | "已入库";
  createdAt: string;
}

export interface InterviewRecord {
  id: string;
  applicationId: string;
  candidateId: string;
  candidateName: string;
  jobId: string;
  jobTitle: string;
  departmentId: string;
  round: "初面" | "复面" | "终面" | "实操评测";
  format: "视频面试" | "现场面试" | "实操评测";
  interviewerName: string;
  scheduledTime: string;
  practiceTaskTitle?: string;
  practiceTaskPrompt?: string;
  questionsUsed: string[];
  status: "待面试" | "待评价" | "已评价";
  rating?: number;
  practiceScore?: number;
  result?: "通过" | "不通过" | "待定";
  feedback?: string;
  evaluationHistory: Array<{
    editedAt: string;
    operator: string;
    rating: number;
    result: string;
    feedback: string;
  }>;
}

export interface OfferRecord {
  id: string;
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  departmentName: string;
  monthlySalary: number;
  months: number;
  onboardDate: string;
  approvalStatus: "审批中" | "已批准" | "待发送" | "已发送" | "已接受" | "已拒绝";
  ownerName: string;
  createdAt: string;
}

export interface ApprovalItem {
  id: string;
  type: "招聘需求" | "Offer 审批" | "编制调整";
  title: string;
  applicant: string;
  departmentName: string;
  submittedAt: string;
  status: "待审批" | "已通过" | "已驳回";
  summary: string;
  targetId?: string;
  handledAt?: string;
  comment?: string;
}

export interface FeishuSyncLog {
  id: string;
  batchNo: string;
  triggerType: "手动同步" | "定时同步";
  scope: string;
  syncedCount: number;
  conflictCount: number;
  status: "已完成" | "部分冲突" | "已失败";
  errorReason?: string;
  executedAt: string;
}

export interface SkillExecutionLog {
  id: string;
  taskType:
    | "企业画像采集"
    | "JD与规则集生成"
    | "简历解析"
    | "简历筛选"
    | "面试题生成"
    | "AI助手对话";
  targetName: string;
  operator: string;
  model: string;
  promptVersion: string;
  status: "等待人工确认" | "已完成" | "已失败";
  errorMessage?: string;
  executedAt: string;
}

export interface AuditLogItem {
  id: string;
  time: string;
  operator: string;
  role: string;
  module: string;
  objectName: string;
  action: string;
  beforeValue?: string;
  afterValue?: string;
  reason?: string;
}
