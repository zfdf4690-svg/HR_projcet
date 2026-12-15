import { axiosForBackend } from "@lark-apaas/client-toolkit/utils/getAxiosForBackend";
import { logger } from "@lark-apaas/client-toolkit/logger";

import type {
  AdvanceStageRequest,
  AilyChatResponse,
  AiExecutionItem,
  AnalyticsSummaryResponse,
  ApplicationDetailResponse,
  AppendResumeVersionRequest,
  ApprovalDecisionRequest,
  ApprovalInstanceItem,
  AuditEventItem,
  BatchImportResumesRequest,
  BatchImportResumesResponse,
  CompensationChangeItem,
  CompensationOverviewResponse,
  ChangeApplicationJobRequest,
  CreateApplicationRequest,
  CreateApprovalRequest,
  CreateBackgroundCheckRequest,
  CreateCandidateRequest,
  CreateContractRequest,
  CreateDepartmentRequest,
  CreateEmployeeRequest,
  CreateEmploymentEventRequest,
  CreateJobRequest,
  CreateOfferRequest,
  CreatePositionRequest,
  CreateQuestionRequest,
  CreateRequisitionRequest,
  DepartmentListItem,
  EmployeeAccountCandidate,
  EmployeeContractItem,
  EmployeeDetailResponse,
  EmployeeRelationsResponse,
  EmploymentEventItem,
  EntitlementsResponse,
  EnterpriseResponse,
  FeishuScopeListResponse,
  FeishuSyncBatchItem,
  FeishuSyncBatchListResponse,
  FeishuSyncConfirmRequest,
  FeishuSyncConfirmationItem,
  FeishuSyncConfirmationListResponse,
  FeishuSyncCounts,
  FeishuSyncRunResponse,
  FeishuSyncStatusResponse,
  FeishuSyncStrategyUpdateRequest,
  FeishuSyncStrategyView,
  FeishuTokenCheckResponse,
  IntegrationConfigKey,
  IntegrationConfigView,
  IntegrationRecordItem,
  UpdateIntegrationConfigRequest,
  JdChatResponse,
  JobRuleSetItem,
  ListEmployeesQuery,
  OnboardFromOfferRequest,
  OnboardFromOfferResponse,
  PageResult,
  ResumeVersionListResponse,
  ProfileExtractResponse,
  QuestionGenerateResponse,
  ReparseCandidatesResponse,
  SalaryBandItem,
  ScheduleInterviewRequest,
  ScreeningRecordItem,
  ScreeningResponse,
  SubmitBackgroundCheckResultRequest,
  SubmitInterviewFeedbackRequest,
  UpdateDepartmentRequest,
  UpdateEmployeeRequest,
  UpdateEnterpriseRequest,
  UpdateJobRequest,
  UpdateOfferStatusRequest,
  UpdatePositionRequest,
  UpdateRequisitionRequest,
  UploadConfigResponse,
  UpsertRuleSetRequest,
} from "../types/api";
import type {
  Application,
  AuditLogItem,
  Candidate,
  Department,
  Employee,
  InterviewRecord,
  JobPosting,
  OfferRecord,
  PositionRank,
  QuestionBankItem,
  RecruitmentRequisition,
} from "../types/hr";

// 线上网关偶发 502/503/504（容器冷启动、上游瞬时不可用），查询类接口自动重试避免整页停留在失败态
const GET_RETRY_DELAYS_MS = [500, 1200];
const RETRYABLE_GET_STATUS = [502, 503, 504];

function isRetryableGetError(error: unknown): boolean {
  const status = (error as { response?: { status?: number } })?.response
    ?.status;
  if (typeof status !== "number") return true;
  return RETRYABLE_GET_STATUS.includes(status);
}

type StatusedResponse<T> = { status: number; data: T };

// 平台 axios 拦截器把 403 降级成正常响应返回（toolkit_axios_403_downgrade），
// 调用方会把错误体当成业务数据往下用，最终报成难以定位的 TypeError。
// 这里统一还原成异常，并抛出后端的中文 message。
function unwrap<T>(response: StatusedResponse<T>): T {
  if (response.status < 400) return response.data;
  const body = response.data as { message?: string } | null | undefined;
  const error = new Error(
    body?.message?.trim() || `请求失败（${response.status}）`
  ) as Error & { response?: StatusedResponse<T> };
  error.response = response;
  throw error;
}

async function get<T>(url: string, params?: object): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= GET_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      const response = await axiosForBackend.get<T>(url, { params });
      return unwrap(response);
    } catch (error) {
      lastError = error;
      const delay = GET_RETRY_DELAYS_MS[attempt];
      if (delay === undefined || !isRetryableGetError(error)) {
        throw error;
      }
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(`GET ${url} 失败，${delay}ms 后重试：${message}`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

async function post<T>(url: string, body?: unknown): Promise<T> {
  const response = await axiosForBackend.post<T>(url, body);
  return unwrap(response);
}

async function patch<T>(url: string, body?: unknown): Promise<T> {
  const response = await axiosForBackend.patch<T>(url, body);
  return unwrap(response);
}

async function put<T>(url: string, body?: unknown): Promise<T> {
  const response = await axiosForBackend.put<T>(url, body);
  return unwrap(response);
}

export const fetchIntegrationConfig = (): Promise<IntegrationConfigView> =>
  get<IntegrationConfigView>("/api/integration/config");

export const saveIntegrationConfig = (
  payload: UpdateIntegrationConfigRequest
): Promise<IntegrationConfigView> =>
  put<IntegrationConfigView>("/api/integration/config", payload);

export const fetchEntitlements = (): Promise<EntitlementsResponse> =>
  get<EntitlementsResponse>("/api/me/entitlements");

export const fetchDepartments = (): Promise<DepartmentListItem[]> =>
  get<DepartmentListItem[]>("/api/departments");

export const createDepartment = (
  body: CreateDepartmentRequest
): Promise<Department> => post<Department>("/api/departments", body);

export const updateDepartment = (
  id: string,
  body: UpdateDepartmentRequest
): Promise<Department> => patch<Department>(`/api/departments/${id}`, body);

export const fetchPositions = (): Promise<PositionRank[]> =>
  get<PositionRank[]>("/api/positions");

export const createPosition = (
  body: CreatePositionRequest
): Promise<PositionRank> => post<PositionRank>("/api/positions", body);

export const updatePosition = (
  id: string,
  body: UpdatePositionRequest
): Promise<PositionRank> => patch<PositionRank>(`/api/positions/${id}`, body);

export const fetchEnterprise = (): Promise<EnterpriseResponse> =>
  get<EnterpriseResponse>("/api/enterprise");

export const updateEnterprise = (
  body: UpdateEnterpriseRequest
): Promise<EnterpriseResponse> => put<EnterpriseResponse>("/api/enterprise", body);

export const fetchEmployees = (
  query: ListEmployeesQuery = {}
): Promise<PageResult<Employee>> =>
  get<PageResult<Employee>>("/api/employees", query);

export const fetchEmployeeDetail = (
  id: string
): Promise<EmployeeDetailResponse> =>
  get<EmployeeDetailResponse>(`/api/employees/${id}`);

export const fetchEmployeeAccountCandidates = (): Promise<
  EmployeeAccountCandidate[]
> => get<EmployeeAccountCandidate[]>("/api/employees/account-candidates");

export const createEmployee = (
  body: CreateEmployeeRequest
): Promise<EmployeeDetailResponse> =>
  post<EmployeeDetailResponse>("/api/employees", body);

export const updateEmployee = (
  id: string,
  body: UpdateEmployeeRequest
): Promise<EmployeeDetailResponse> =>
  patch<EmployeeDetailResponse>(`/api/employees/${id}`, body);

export const fetchSalaryBands = (): Promise<SalaryBandItem[]> =>
  get<SalaryBandItem[]>("/api/salary-bands");

export const createSalaryBand = (
  body: Omit<SalaryBandItem, "id">
): Promise<SalaryBandItem> => post<SalaryBandItem>("/api/salary-bands", body);

export const fetchCompensationChanges = (): Promise<CompensationChangeItem[]> =>
  get<CompensationChangeItem[]>("/api/compensation-changes");

export const approveCompensationChange = (
  id: string
): Promise<CompensationChangeItem> =>
  post<CompensationChangeItem>(`/api/compensation-changes/${id}/approve`);

export const fetchCompensationOverview =
  (): Promise<CompensationOverviewResponse> =>
    get<CompensationOverviewResponse>("/api/compensation/overview");

export const createCompensationChange = (body: {
  employeeId: string;
  proposedAmount: number;
  reason?: string;
  effectiveAt?: string | null;
}): Promise<CompensationChangeItem> =>
  post<CompensationChangeItem>("/api/compensation-changes", body);

export const fetchEmployeeRelationsOverview =
  (): Promise<EmployeeRelationsResponse> =>
    get<EmployeeRelationsResponse>("/api/employee-relations/overview");

export const createEmployeeContract = (
  employeeId: string,
  body: CreateContractRequest
): Promise<EmployeeContractItem> =>
  post<EmployeeContractItem>(`/api/employees/${employeeId}/contracts`, body);

export const createEmploymentEvent = (
  employeeId: string,
  body: CreateEmploymentEventRequest
): Promise<EmploymentEventItem> =>
  post<EmploymentEventItem>(`/api/employees/${employeeId}/events`, body);

export const fetchRequisitions = (): Promise<RecruitmentRequisition[]> =>
  get<RecruitmentRequisition[]>("/api/requisitions");

export const createRequisition = (
  body: CreateRequisitionRequest
): Promise<RecruitmentRequisition> =>
  post<RecruitmentRequisition>("/api/requisitions", body);

export const updateRequisition = (
  id: string,
  body: UpdateRequisitionRequest
): Promise<RecruitmentRequisition> =>
  patch<RecruitmentRequisition>(`/api/requisitions/${id}`, body);

export const fetchJobs = (): Promise<JobPosting[]> =>
  get<JobPosting[]>("/api/jobs");

export const createJob = (body: CreateJobRequest): Promise<JobPosting> =>
  post<JobPosting>("/api/jobs", body);

export const updateJob = (
  id: string,
  body: UpdateJobRequest
): Promise<JobPosting> => patch<JobPosting>(`/api/jobs/${id}`, body);

export const deleteJob = (id: string): Promise<{ success: boolean }> =>
  axiosForBackend
    .delete<{ success: boolean }>(`/api/jobs/${id}`)
    .then((r) => unwrap(r));

export const fetchRuleSet = (jobId: string): Promise<JobRuleSetItem | null> =>
  get<JobRuleSetItem | null>(`/api/jobs/${jobId}/rule-set`);

export const saveRuleSet = (
  jobId: string,
  body: UpsertRuleSetRequest
): Promise<JobRuleSetItem> =>
  put<JobRuleSetItem>(`/api/jobs/${jobId}/rule-set`, body);

export const fetchCandidates = (
  query: { keyword?: string; page?: number; pageSize?: number } = {}
): Promise<PageResult<Candidate>> =>
  get<PageResult<Candidate>>("/api/candidates", query);

export const createCandidate = (body: CreateCandidateRequest): Promise<Candidate> =>
  post<Candidate>("/api/candidates", body);

export const fetchCandidateResumes = (
  candidateId: string
): Promise<ResumeVersionListResponse> =>
  get<ResumeVersionListResponse>(`/api/candidates/${candidateId}/resumes`);

export const appendCandidateResume = (
  candidateId: string,
  body: AppendResumeVersionRequest
): Promise<Candidate> =>
  post<Candidate>(`/api/candidates/${candidateId}/resumes`, body);

export const fetchApplications = (
  query: {
    jobId?: string;
    stage?: string;
    keyword?: string;
    page?: number;
    pageSize?: number;
  } = {}
): Promise<PageResult<Application>> =>
  get<PageResult<Application>>("/api/applications", query);

export const fetchApplicationDetail = (
  id: string
): Promise<ApplicationDetailResponse> =>
  get<ApplicationDetailResponse>(`/api/applications/${id}`);

export const createApplication = (
  body: CreateApplicationRequest
): Promise<Application> => post<Application>("/api/applications", body);

export const advanceApplicationStage = (
  id: string,
  body: AdvanceStageRequest
): Promise<Application> =>
  patch<Application>(`/api/applications/${id}/stage`, body);

export const changeApplicationJob = (
  id: string,
  body: ChangeApplicationJobRequest
): Promise<Application> =>
  patch<Application>(`/api/applications/${id}/job`, body);

export const fetchInterviews = (
  applicationId?: string
): Promise<InterviewRecord[]> =>
  get<InterviewRecord[]>("/api/interviews", { applicationId });

export const scheduleInterview = (
  body: ScheduleInterviewRequest
): Promise<InterviewRecord> => post<InterviewRecord>("/api/interviews", body);

export const submitInterviewFeedback = (
  id: string,
  body: SubmitInterviewFeedbackRequest
): Promise<InterviewRecord> =>
  patch<InterviewRecord>(`/api/interviews/${id}/feedback`, body);

export const fetchQuestionBank = (
  query: { jobType?: string; round?: string } = {}
): Promise<QuestionBankItem[]> =>
  get<QuestionBankItem[]>("/api/question-bank", query);

export const createQuestion = (
  body: CreateQuestionRequest
): Promise<QuestionBankItem> => post<QuestionBankItem>("/api/question-bank", body);

export const publishQuestion = (id: string): Promise<QuestionBankItem> =>
  patch<QuestionBankItem>(`/api/question-bank/${id}/publish`);

export const createBackgroundCheck = (
  body: CreateBackgroundCheckRequest
): Promise<{ id: string }> => post<{ id: string }>("/api/background-checks", body);

export const submitBackgroundCheckResult = (
  id: string,
  body: SubmitBackgroundCheckResultRequest
): Promise<{ success: boolean }> =>
  patch<{ success: boolean }>(`/api/background-checks/${id}/result`, body);

export const fetchOffers = (): Promise<OfferRecord[]> =>
  get<OfferRecord[]>("/api/offers");

export const createOffer = (body: CreateOfferRequest): Promise<OfferRecord> =>
  post<OfferRecord>("/api/offers", body);

export const onboardFromOffer = (
  body: OnboardFromOfferRequest
): Promise<OnboardFromOfferResponse> =>
  post<OnboardFromOfferResponse>("/api/employees/onboard-from-offer", body);

export const updateOfferStatus = (
  id: string,
  body: UpdateOfferStatusRequest
): Promise<OfferRecord> => patch<OfferRecord>(`/api/offers/${id}/status`, body);

export const fetchApprovals = (
  query: { status?: string; type?: string } = {}
): Promise<ApprovalInstanceItem[]> =>
  get<ApprovalInstanceItem[]>("/api/approvals", query);

export const createApproval = (
  body: CreateApprovalRequest
): Promise<ApprovalInstanceItem> =>
  post<ApprovalInstanceItem>("/api/approvals", body);

export const decideApproval = (
  id: string,
  body: ApprovalDecisionRequest
): Promise<ApprovalInstanceItem> =>
  post<ApprovalInstanceItem>(`/api/approvals/${id}/decision`, body);

export const voidApproval = (id: string): Promise<ApprovalInstanceItem> =>
  post<ApprovalInstanceItem>(`/api/approvals/${id}/void`);

export const fetchAuditEvents = (
  query: {
    module?: string;
    action?: string;
    page?: number;
    pageSize?: number;
  } = {}
): Promise<PageResult<AuditEventItem>> =>
  get<PageResult<AuditEventItem>>("/api/audit-events", query);

export const fetchIntegrationRecords = (): Promise<IntegrationRecordItem[]> =>
  get<IntegrationRecordItem[]>("/api/integration-records");

export const fetchAiExecutions = (): Promise<AiExecutionItem[]> =>
  get<AiExecutionItem[]>("/api/ai-executions");

export const fetchFeishuSyncStatus = (): Promise<FeishuSyncStatusResponse> =>
  get<FeishuSyncStatusResponse>("/api/integration/feishu-org/status");

export const fetchFeishuScopes = (): Promise<FeishuScopeListResponse> =>
  get<FeishuScopeListResponse>("/api/integration/feishu-org/scopes");

export const connectFeishuOrg = (): Promise<FeishuTokenCheckResponse> =>
  post<FeishuTokenCheckResponse>("/api/integration/feishu-org/connect");

export const checkFeishuToken = (): Promise<FeishuTokenCheckResponse> =>
  post<FeishuTokenCheckResponse>("/api/integration/feishu-org/token-check");

export const runFeishuFullSync = (): Promise<FeishuSyncRunResponse> =>
  post<FeishuSyncRunResponse>("/api/integration/feishu-org/sync/full");

export const runFeishuDeltaSync = (): Promise<FeishuSyncRunResponse> =>
  post<FeishuSyncRunResponse>("/api/integration/feishu-org/sync/delta");

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const toCount = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const normalizeSyncCounts = (raw: unknown): FeishuSyncCounts => {
  const row = isPlainRecord(raw) ? raw : {};
  return {
    added: toCount(row.added),
    updated: toCount(row.updated),
    deactivated: toCount(row.deactivated),
    failed: toCount(row.failed),
    total: toCount(row.total),
  };
};

const parseMaybeJson = (raw: unknown): unknown => {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
};

const pickBatchRows = (raw: unknown): unknown[] | null => {
  if (Array.isArray(raw)) return raw;
  if (!isPlainRecord(raw)) return null;
  if (Array.isArray(raw.items)) return raw.items;
  const nested = parseMaybeJson(raw.data);
  if (Array.isArray(nested)) return nested;
  if (isPlainRecord(nested) && Array.isArray(nested.items)) return nested.items;
  return null;
};

export const fetchFeishuBatches = async (
  limit = 10
): Promise<FeishuSyncBatchItem[]> => {
  const raw = await get<unknown>("/api/integration/feishu-org/batches", {
    limit,
  });
  const payload = parseMaybeJson(raw);
  const rows = pickBatchRows(payload);
  if (!rows) {
    const preview = String(
      typeof payload === "string" ? payload : JSON.stringify(payload)
    ).slice(0, 80);
    throw new Error(
      `同步批次接口返回结构异常（${typeof payload}: ${preview}）`
    );
  }
  return rows.map((row) => ({
    ...(row as FeishuSyncBatchItem),
    counts: normalizeSyncCounts((row as { counts?: unknown })?.counts),
  }));
};

export const fetchFeishuSyncStrategy = (): Promise<FeishuSyncStrategyView> =>
  get<FeishuSyncStrategyView>("/api/integration/feishu-org/strategy");

export const updateFeishuSyncStrategy = (
  body: FeishuSyncStrategyUpdateRequest
): Promise<FeishuSyncStrategyView> =>
  put<FeishuSyncStrategyView>("/api/integration/feishu-org/strategy", body);

export const fetchFeishuConfirmations =
  (): Promise<FeishuSyncConfirmationListResponse> =>
    get<FeishuSyncConfirmationListResponse>(
      "/api/integration/feishu-org/confirmations"
    );

export const fetchLatestFeishuConfirmation =
  (): Promise<FeishuSyncConfirmationItem | null> =>
    get<FeishuSyncConfirmationItem | null>(
      "/api/integration/feishu-org/confirmations/latest"
    );

export const confirmFeishuSync = (
  id: string,
  body: FeishuSyncConfirmRequest = {}
): Promise<FeishuSyncRunResponse> =>
  post<FeishuSyncRunResponse>(
    `/api/integration/feishu-org/confirmations/${id}/confirm`,
    body
  );

export const rejectFeishuSync = (
  id: string,
  body: FeishuSyncConfirmRequest = {}
): Promise<FeishuSyncConfirmationItem> =>
  post<FeishuSyncConfirmationItem>(
    `/api/integration/feishu-org/confirmations/${id}/reject`,
    body
  );

export const downloadFeishuConfirmationSnapshot = async (
  id: string
): Promise<void> => {
  const response = await axiosForBackend.get<Blob>(
    `/api/integration/feishu-org/confirmations/${id}/snapshot`,
    { responseType: "blob" }
  );
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = `feishu-sync-snapshot-${id}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export const fetchAnalyticsSummary = (): Promise<AnalyticsSummaryResponse> =>
  get<AnalyticsSummaryResponse>("/api/analytics/summary");

export const fetchJobPlainText = (id: string): Promise<{ text: string }> =>
  get<{ text: string }>(`/api/jobs/${id}/plain-text`);

export const aiChat = (message: string): Promise<{ reply: string }> =>
  post<{ reply: string }>("/api/ai/chat", { message });

export const ailyChat = (
  message: string,
  options: { sessionId?: string; jobId?: string } = {}
): Promise<AilyChatResponse> =>
  post<AilyChatResponse>("/api/ai/aily-chat", {
    message,
    sessionId: options.sessionId,
    jobId: options.jobId,
  });

export const aiJdChat = (
  message: string,
  jobId?: string
): Promise<JdChatResponse> =>
  post<JdChatResponse>("/api/ai/jd-chat", { message, jobId });

export const screenResume = (
  applicationId: string
): Promise<ScreeningResponse> =>
  post<ScreeningResponse>("/api/ai/screen-resume", { applicationId });

export const reviewScreening = (
  recordId: string,
  decision: "confirmed" | "rejected",
  note: string
): Promise<ScreeningRecordItem> =>
  patch<ScreeningRecordItem>(`/api/screening-records/${recordId}/review`, {
    decision,
    note,
  });

export const parseResume = (fileUrl: string): Promise<{ text: string }> =>
  post<{ text: string }>("/api/ai/parse-resume", { fileUrl });

export const batchImportResumes = (
  body: BatchImportResumesRequest
): Promise<BatchImportResumesResponse> =>
  post<BatchImportResumesResponse>("/api/candidates/batch-import", body);

export const reparseCandidates = (
  candidateId?: string
): Promise<ReparseCandidatesResponse> =>
  candidateId
    ? post<ReparseCandidatesResponse>(
        `/api/candidates/${candidateId}/reparse`,
        {}
      )
    : post<ReparseCandidatesResponse>("/api/candidates/reparse-pending", {});

export const fetchUploadBucketId = async (): Promise<string> => {
  const response = await get<UploadConfigResponse>("/api/files/upload-config");
  const bucketId = response?.bucketId?.trim();
  if (!bucketId) {
    throw new Error("应用文件存储空间未就绪，请稍后重试");
  }
  return bucketId;
};

export const generateQuestions = (
  jobId: string,
  count = 5
): Promise<QuestionGenerateResponse> =>
  post<QuestionGenerateResponse>("/api/ai/generate-questions", { jobId, count });

export const extractProfile = (
  text: string
): Promise<ProfileExtractResponse> =>
  post<ProfileExtractResponse>("/api/ai/context-extract", { text });

export type {
  AuditLogItem,
  ScreeningRecordItem,
  ScreeningResponse,
};
