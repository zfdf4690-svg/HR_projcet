import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";

const DATA_DIR = path.resolve(process.cwd(), "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, "hr.db");
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    requisition_id TEXT,
    title TEXT NOT NULL,
    departments_json TEXT NOT NULL,
    department_id TEXT NOT NULL,
    department_name TEXT NOT NULL,
    job_type TEXT NOT NULL,
    location TEXT NOT NULL,
    employment_type TEXT NOT NULL DEFAULT '全职',
    headcount INTEGER NOT NULL DEFAULT 1,
    report_to TEXT NOT NULL DEFAULT '',
    salary_range TEXT NOT NULL,
    summary TEXT NOT NULL,
    responsibilities_json TEXT NOT NULL,
    must_requirements_json TEXT NOT NULL,
    preferred_requirements_json TEXT NOT NULL,
    company_intro TEXT NOT NULL DEFAULT '',
    benefits TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT '招聘中',
    ai_content_status TEXT NOT NULL DEFAULT '已确认',
    jd_version TEXT NOT NULL DEFAULT 'JD-v1.0',
    context_snapshot_version TEXT NOT NULL DEFAULT 'Ctx-v1.3',
    jd_markdown_doc TEXT NOT NULL DEFAULT '',
    owner_name TEXT NOT NULL DEFAULT '林思语',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS job_implicit_rules (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL UNIQUE,
    version TEXT NOT NULL,
    job_type TEXT NOT NULL,
    weights_json TEXT NOT NULL,
    must_items_json TEXT NOT NULL,
    salary_range TEXT NOT NULL DEFAULT '',
    salary_float_pct INTEGER NOT NULL DEFAULT 10,
    can_exceed_for_top_talent INTEGER NOT NULL DEFAULT 1,
    salary_composition TEXT NOT NULL DEFAULT '基本月薪 + 绩效/年终奖',
    industry_required INTEGER NOT NULL DEFAULT 0,
    accept_career_change INTEGER NOT NULL DEFAULT 1,
    career_change_condition TEXT NOT NULL DEFAULT '',
    stability_requirement TEXT NOT NULL DEFAULT '',
    expected_onboard_window TEXT NOT NULL DEFAULT '',
    experience_details TEXT NOT NULL DEFAULT '',
    interview_focus_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT '已确认',
    confirmed_by TEXT NOT NULL DEFAULT '张晓萌',
    confirmed_at TEXT NOT NULL,
    FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS jd_chat_sessions (
    session_key TEXT PRIMARY KEY,
    job_id TEXT,
    round INTEGER NOT NULL DEFAULT 0,
    messages_json TEXT NOT NULL,
    draft_job_json TEXT,
    draft_rules_json TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ai_screening_records (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    job_id TEXT NOT NULL,
    dimensions_json TEXT NOT NULL,
    weighted_score INTEGER,
    match_level TEXT NOT NULL,
    must_hit INTEGER NOT NULL DEFAULT 0,
    review_prompt TEXT,
    highlights_json TEXT NOT NULL,
    risks_json TEXT NOT NULL,
    missing_info_json TEXT NOT NULL,
    interview_suggestions_json TEXT NOT NULL,
    model_name TEXT NOT NULL,
    prompt_version TEXT NOT NULL,
    rule_set_version TEXT NOT NULL,
    generated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workspace_store (
    id TEXT PRIMARY KEY,
    state_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

export interface PublicJobRecord {
  id: string;
  requisitionId: string;
  title: string;
  departments: string[];
  departmentId: string;
  departmentName: string;
  jobType: string;
  location: string;
  employmentType: string;
  headcount: number;
  reportTo: string;
  salaryRange: string;
  summary: string;
  responsibilities: string[];
  mustRequirements: string[];
  preferredRequirements: string[];
  companyIntro: string;
  benefits: string;
  status: "待发布" | "招聘中" | "暂停招聘" | "已完成";
  aiContentStatus: "AI 草稿" | "已确认" | "人工创建";
  jdVersion: string;
  contextSnapshotVersion: string;
  jdMarkdownDoc: string;
  hasImplicitRules: boolean;
  ownerName: string;
  updatedAt: string;
}

export interface ImplicitRulesRecord {
  id: string;
  jobId: string;
  version: string;
  jobType: string;
  weights: {
    skill: number;
    experience: number;
    education: number;
    portfolioPerformance: number;
    industry: number;
  };
  mustItems: Array<{ id: string; label: string; criteria: string }>;
  salaryRange: string;
  salaryFloatPct: number;
  canExceedForTopTalent: boolean;
  salaryComposition: string;
  industryRequired: boolean;
  acceptCareerChange: boolean;
  careerChangeCondition: string;
  stabilityRequirement: string;
  expectedOnboardWindow: string;
  experienceDetails: string;
  interviewFocus: string[];
  status: "草稿" | "已确认";
  confirmedBy: string;
  confirmedAt: string;
}

function nowText(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function buildDualTrackMarkdown(
  job: Omit<PublicJobRecord, "jdMarkdownDoc" | "hasImplicitRules">,
  rules: Omit<ImplicitRulesRecord, "id" | "jobId">
): string {
  const respLines = job.responsibilities.map((r, i) => `${i + 1}. ${r}`).join("\n");
  const mustLines = job.mustRequirements.map((r, i) => `${i + 1}. ${r}`).join("\n");
  const prefLines = job.preferredRequirements.map((r, i) => `${i + 1}. ${r}`).join("\n");
  const mustRuleLines = rules.mustItems.map((m, i) => `${i + 1}. ${m.label}：${m.criteria}`).join("\n");

  return `# ${job.title} - 招聘需求文档

## 一、显性内容（用于招聘渠道发布）
- 所属部门：${job.departments.join("、")}
- 工作地点：${job.location}
- 用工类型：${job.employmentType} · 招聘人数：${job.headcount} 人
- 汇报对象：${job.reportTo || "部门负责人"}
- 薪资范围：${job.salaryRange}

### 职位简介
${job.summary}

### 工作职责
${respLines}

### 任职要求
**必须项：**
${mustLines}

**优先项：**
${prefLines}

### 公司与福利
${job.companyIntro || "星云智联科技有限公司致力于打造智能化企业协同与 AI 生产力平台。"}
${job.benefits || "五险一金、年度体检、带薪年假、弹性办公与技术分享津贴。"}

---

## 二、隐性规则（仅存数据库供 AI 筛选引擎调用，不在前端业务界面展示）
### 1. 评分权重
技能 ${rules.weights.skill}% · 经验 ${rules.weights.experience}% · 学历 ${rules.weights.education}% · 作品/业绩 ${rules.weights.portfolioPerformance}% · 行业 ${rules.weights.industry}%

### 2. Must 必筛清单
${mustRuleLines}

### 3. 薪资与经验细节
- 薪资弹性：区间 ${rules.salaryRange}，可上浮 ${rules.salaryFloatPct}%，特别优秀可突破上限：${rules.canExceedForTopTalent ? "是" : "否"}
- 经验说明：${rules.experienceDetails}
`;
}

export function formatPlainTextJD(job: PublicJobRecord): string {
  const lines: string[] = [];
  lines.push(`【招聘职位】${job.title}`);
  lines.push(`【工作地点】${job.location}｜${job.employmentType}｜招 ${job.headcount} 人`);
  lines.push(`【薪资范围】${job.salaryRange}`);
  lines.push("");
  lines.push("【职位简介】");
  lines.push(job.summary);
  lines.push("");
  lines.push("【岗位职责】");
  job.responsibilities.forEach((r, idx) => lines.push(`${idx + 1}. ${r}`));
  lines.push("");
  lines.push("【任职要求 - 必须条件】");
  job.mustRequirements.forEach((r, idx) => lines.push(`${idx + 1}. ${r}`));
  if (job.preferredRequirements.length > 0) {
    lines.push("");
    lines.push("【优先加分项】");
    job.preferredRequirements.forEach((r, idx) => lines.push(`${idx + 1}. ${r}`));
  }
  if (job.companyIntro || job.benefits) {
    lines.push("");
    lines.push("【公司与福利】");
    if (job.companyIntro) lines.push(job.companyIntro);
    if (job.benefits) lines.push(job.benefits);
  }
  return lines.join("\n");
}

function seedInitialJobsIfEmpty() {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM jobs").get() as { cnt: number };
  if (row.cnt > 0) return;

  const seedItems: Array<{
    job: Omit<PublicJobRecord, "jdMarkdownDoc" | "hasImplicitRules">;
    rules: Omit<ImplicitRulesRecord, "id" | "jobId">;
  }> = [
    {
      job: {
        id: "job-1",
        requisitionId: "req-1",
        title: "AI 产品经理",
        departments: ["AI 算法与产品中心"],
        departmentId: "dept-ai",
        departmentName: "AI 算法与产品中心",
        jobType: "产品/运营",
        location: "杭州·余杭",
        employmentType: "全职",
        headcount: 2,
        reportTo: "AI 技术负责人",
        salaryRange: "28k - 40k · 14薪",
        summary:
          "负责星云智联企业级 AI 协同助手与智能审批工作流产品规划，结合真实企业业务流打造可确认、可追溯的 AI 生产力工具。",
        responsibilities: [
          "深入制造业及科技企业客户业务场景，梳理智能知识库与 AI Agent 工作流需求；",
          "负责 Prompt 工程策略、结构化输出校验与人机协同确认交互设计；",
          "建立大模型应用效果评测指标体系（准确率、幻觉率、任务完成时长）并推动迭代；",
          "协同算法工程师与前后端研发团队完成产品从 0 到 1 上线与大客户交付复盘；",
          "沉淀企业级 AI 安全脱敏与权限隔离产品规范，保障客户数据合规。",
        ],
        mustRequirements: [
          "本科及以上学历，3 年以上 B2B SaaS 或企业软件产品经验；",
          "至少完整主导过 1 个大模型（LLM / RAG / Agent）产品上线项目；",
          "具备严谨的数据分析能力与结构化文档输出能力。",
        ],
        preferredRequirements: [
          "有 HR SaaS、OA 协同或企业审批流产品经验优先；",
          "了解评测集构建或具备基础 Python / SQL 数据验证能力。",
        ],
        companyIntro: "星云智联科技有限公司聚焦企业级 SaaS 与 AI 协同软件研发交付，服务 200+ 中大型科技与制造客户。",
        benefits: "六险一金、14薪起、技术书籍与大模型工具补贴、弹性上下班、杭州余杭园区班车。",
        status: "招聘中",
        aiContentStatus: "AI 草稿",
        jdVersion: "JD-v1.0-draft",
        contextSnapshotVersion: "Ctx-v1.3",
        ownerName: "林思语",
        updatedAt: "2025-06-05 10:15",
      },
      rules: {
        version: "RS-v1.0",
        jobType: "产品/运营",
        weights: { skill: 40, experience: 25, education: 10, portfolioPerformance: 15, industry: 10 },
        mustItems: [
          { id: "m-1", label: "学历硬性要求", criteria: "统招本科及以上学历（简历可核验学位或院校信息）" },
          { id: "m-2", label: "B端/AI 产品经验", criteria: "具备 3 年以上产品经理经验，且至少含 1 段真实 LLM/AI 产品落地经历" },
          { id: "m-3", label: "工作地点匹配", criteria: "可接受在杭州全职驻场办公" },
        ],
        salaryRange: "28k - 40k",
        salaryFloatPct: 10,
        canExceedForTopTalent: true,
        salaryComposition: "基本月薪 + 绩效奖金 + 年终 2 个月",
        industryRequired: false,
        acceptCareerChange: false,
        careerChangeCondition: "需有 B2B SaaS 经验为基础",
        stabilityRequirement: "近两份工作单段不少于 1.5 年",
        expectedOnboardWindow: "1 个月内",
        experienceDetails: "优先 SaaS/AI 创业公司或大厂企服线背景；纯 C 端内容社区无 B 端逻辑者需在风险点标出。",
        interviewFocus: ["大模型幻觉兜底交互设计能力", "跨算法与工程团队推进落地复盘"],
        status: "已确认",
        confirmedBy: "张晓萌",
        confirmedAt: "2025-06-03 16:20",
      },
    },
    {
      job: {
        id: "job-2",
        requisitionId: "req-2",
        title: "Java 高级开发工程师",
        departments: ["产品研发部"],
        departmentId: "dept-rd",
        departmentName: "产品研发部",
        jobType: "技术研发",
        location: "杭州·滨江",
        employmentType: "全职",
        headcount: 4,
        reportTo: "研发总监",
        salaryRange: "26k - 38k · 14薪",
        summary: "负责星云 Flow 核心后端微服务、高并发工作流引擎及飞书开放平台同步适配层的设计与研发。",
        responsibilities: [
          "主导核心业务域（组织人事、审批流、集成适配）领域建模与 Java/Spring Boot 服务开发；",
          "优化 PostgreSQL 复杂查询与异步任务队列吞吐，保障系统 99.95% 高可用；",
          "负责多租户权限隔离、敏感字段加密及审计日志模块设计与代码走查；",
          "参与线上故障定位与性能优化，输出高可维护技术文档。",
          "指导初中级工程师完成关键模块设计评审与工程规范落地。",
        ],
        mustRequirements: [
          "计算机相关专业本科及以上学历，4 年以上 Java 后端开发经验；",
          "精通 Spring Boot / MyBatis / PostgreSQL（或 MySQL）及 Redis 消息队列；",
          "具备高并发、高可用分布式系统设计与线上问题排查经验。",
        ],
        preferredRequirements: [
          "熟悉 Flowable / Camunda 工作流引擎或 SaaS 多租户架构优先。",
        ],
        companyIntro: "星云智联核心产研团队位于杭州，工程师文化浓厚，强调清晰领域建模与系统可靠性。",
        benefits: "六险一金、14薪、年度体检、MacBook Pro 开发配置。",
        status: "招聘中",
        aiContentStatus: "已确认",
        jdVersion: "JD-v2.1",
        contextSnapshotVersion: "Ctx-v1.2",
        ownerName: "林思语",
        updatedAt: "2025-05-20 09:40",
      },
      rules: {
        version: "RS-v2.1",
        jobType: "技术研发",
        weights: { skill: 35, experience: 30, education: 10, portfolioPerformance: 15, industry: 10 },
        mustItems: [
          { id: "m-4", label: "学历要求", criteria: "计算机或理工科本科及以上学历" },
          { id: "m-5", label: "Java 核心年限", criteria: "4 年以上 Java 后端开发经验，且有 Spring Cloud/Boot 生产项目" },
          { id: "m-6", label: "数据库与中间件", criteria: "简历明确具备关系型数据库调优与 Redis/MQ 实战经验" },
        ],
        salaryRange: "26k - 38k",
        salaryFloatPct: 10,
        canExceedForTopTalent: true,
        salaryComposition: "基本月薪 + 季度绩效 + 14薪",
        industryRequired: false,
        acceptCareerChange: false,
        careerChangeCondition: "",
        stabilityRequirement: "每份工作不少于 1.5 年",
        expectedOnboardWindow: "1 个月内",
        experienceDetails: "不接受纯 CRUD 外包堆叠经历，重点核查高并发/引擎重构深度。",
        interviewFocus: ["分布式事务与幂等性实战方案", "SQL 慢查询排查逻辑"],
        status: "已确认",
        confirmedBy: "周明哲",
        confirmedAt: "2025-05-18 11:00",
      },
    },
    {
      job: {
        id: "job-3",
        requisitionId: "req-3",
        title: "运营经理",
        departments: ["产品与运营部"],
        departmentId: "dept-product",
        departmentName: "产品与运营部",
        jobType: "产品/运营",
        location: "上海·静安",
        employmentType: "全职",
        headcount: 1,
        reportTo: "产品运营总监",
        salaryRange: "22k - 30k · 14薪",
        summary: "负责企业级客户全生命周期运营与活跃度提升，打造可复制的 SaaS 续费增长方案。",
        responsibilities: [
          "制定 B 端客户激活、留存与增购运营策略，对产品周活及续费率负责；",
          "策划客户标杆案例沉淀与行业沙龙活动，协同销售推动商机转化；",
          "搭建客户健康度预警指标体系，及时联动客户成功团队介入高风险账号；",
          "持续复盘客户分层运营 SOP 并沉淀知识库内容。",
          "统筹重点客户季度业务回顾（QBR）材料与增购方案落地。",
        ],
        mustRequirements: [
          "本科及以上学历，3 年以上 B 端 SaaS 用户运营或客户成功运营经验；",
          "具备强数据驱动思维，有明确续费率/活跃度提升战绩。",
        ],
        preferredRequirements: ["熟悉企业微信/飞书社群精细化运营工具。"],
        companyIntro: "星云智联上海运营中心，聚焦华东区域中大型客户增长与客户成功体系建设。",
        benefits: "六险一金、14薪、带薪年假、差旅补贴。",
        status: "招聘中",
        aiContentStatus: "已确认",
        jdVersion: "JD-v1.1",
        contextSnapshotVersion: "Ctx-v1.2",
        ownerName: "张晓萌",
        updatedAt: "2025-05-22 15:05",
      },
      rules: {
        version: "RS-v1.1",
        jobType: "产品/运营",
        weights: { skill: 40, experience: 25, education: 10, portfolioPerformance: 15, industry: 10 },
        mustItems: [
          { id: "m-7", label: "B端运营背景", criteria: "3 年以上 B2B/SaaS 运营经验" },
          { id: "m-8", label: "城市匹配", criteria: "常驻上海或可即刻赴上海办公" },
        ],
        salaryRange: "22k - 30k",
        salaryFloatPct: 8,
        canExceedForTopTalent: false,
        salaryComposition: "月薪 + 续费达成奖金",
        industryRequired: false,
        acceptCareerChange: true,
        careerChangeCondition: "需有 B2B 客户运营或可量化留存业绩",
        stabilityRequirement: "每份工作不少于 1 年",
        expectedOnboardWindow: "随时到岗",
        experienceDetails: "有明确可量化运营指标者优先，纯活动执行人员不建议推进。",
        interviewFocus: ["高客单价 SaaS 客户续费拆解案例"],
        status: "已确认",
        confirmedBy: "沈清妍",
        confirmedAt: "2025-05-22 15:00",
      },
    },
    {
      job: {
        id: "job-4",
        requisitionId: "req-4",
        title: "资深体验设计师",
        departments: ["设计体验部"],
        departmentId: "dept-design",
        departmentName: "设计体验部",
        jobType: "设计/创意",
        location: "杭州·余杭",
        employmentType: "全职",
        headcount: 1,
        reportTo: "体验设计负责人",
        salaryRange: "22k - 32k · 14薪",
        summary: "负责企业级 HR 与协同工作台核心信息架构、高密度表格及 AI 交互工作区体验设计。",
        responsibilities: [
          "主导核心 B 端业务后台的交互与视觉升级，完善 Figma 组件库与 Design Token；",
          "结合用户研究与可用性测试，持续优化复杂工作台操作效率；",
          "探索对话式 AI 与企业级业务面板的融合交互规范；",
          "与前端工程师紧密协同走查还原度，维护跨模块一致的设计语言；",
          "参与设计评审与体验度量体系建设。",
        ],
        mustRequirements: [
          "需附带完整可查阅的 B 端/数据产品设计作品集；",
          "3 年以上企业级后台或复杂工具产品设计经验，精通 Figma。",
        ],
        preferredRequirements: ["具备 AI Native 交互范式探索经验者优先。"],
        companyIntro: "星云智联设计体验部追求极简克制与高效直观的企业级产品美学。",
        benefits: "六险一金、14薪、设计软硬件采购补贴、弹性工作。",
        status: "招聘中",
        aiContentStatus: "已确认",
        jdVersion: "JD-v1.0",
        contextSnapshotVersion: "Ctx-v1.2",
        ownerName: "林思语",
        updatedAt: "2025-05-25 14:35",
      },
      rules: {
        version: "RS-v1.0",
        jobType: "设计/创意",
        weights: { skill: 20, experience: 20, education: 5, portfolioPerformance: 45, industry: 10 },
        mustItems: [
          { id: "m-9", label: "有效作品集", criteria: "简历中必须附带作品集链接或 B 端项目截图/附件说明" },
          { id: "m-10", label: "B端经验", criteria: "2 年以上 SaaS/后台/工具类产品设计经验" },
        ],
        salaryRange: "22k - 32k",
        salaryFloatPct: 10,
        canExceedForTopTalent: true,
        salaryComposition: "基本月薪 + 年终奖",
        industryRequired: false,
        acceptCareerChange: false,
        careerChangeCondition: "",
        stabilityRequirement: "每份工作不少于 1.5 年",
        expectedOnboardWindow: "1 个月内",
        experienceDetails: "高度看重作品集信息层级与真实业务落地，纯电商/海报视觉设计转岗谨慎评估。",
        interviewFocus: ["复杂数据工作流降噪思路", "设计系统落地推进经验"],
        status: "已确认",
        confirmedBy: "许若微",
        confirmedAt: "2025-05-25 14:30",
      },
    },
  ];

  const insertJob = db.prepare(`
    INSERT INTO jobs (
      id, requisition_id, title, departments_json, department_id, department_name,
      job_type, location, employment_type, headcount, report_to, salary_range,
      summary, responsibilities_json, must_requirements_json, preferred_requirements_json,
      company_intro, benefits, status, ai_content_status, jd_version,
      context_snapshot_version, jd_markdown_doc, owner_name, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertRules = db.prepare(`
    INSERT INTO job_implicit_rules (
      id, job_id, version, job_type, weights_json, must_items_json, salary_range,
      salary_float_pct, can_exceed_for_top_talent, salary_composition,
      industry_required, accept_career_change, career_change_condition,
      stability_requirement, expected_onboard_window, experience_details,
      interview_focus_json, status, confirmed_by, confirmed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec("BEGIN");
  try {
    for (const item of seedItems) {
      const md = buildDualTrackMarkdown(item.job, item.rules);
      insertJob.run(
        item.job.id,
        item.job.requisitionId,
        item.job.title,
        JSON.stringify(item.job.departments),
        item.job.departmentId,
        item.job.departmentName,
        item.job.jobType,
        item.job.location,
        item.job.employmentType,
        item.job.headcount,
        item.job.reportTo,
        item.job.salaryRange,
        item.job.summary,
        JSON.stringify(item.job.responsibilities),
        JSON.stringify(item.job.mustRequirements),
        JSON.stringify(item.job.preferredRequirements),
        item.job.companyIntro,
        item.job.benefits,
        item.job.status,
        item.job.aiContentStatus,
        item.job.jdVersion,
        item.job.contextSnapshotVersion,
        md,
        item.job.ownerName,
        item.job.updatedAt
      );
      insertRules.run(
        `rs-${item.job.id}`,
        item.job.id,
        item.rules.version,
        item.rules.jobType,
        JSON.stringify(item.rules.weights),
        JSON.stringify(item.rules.mustItems),
        item.rules.salaryRange,
        item.rules.salaryFloatPct,
        item.rules.canExceedForTopTalent ? 1 : 0,
        item.rules.salaryComposition,
        item.rules.industryRequired ? 1 : 0,
        item.rules.acceptCareerChange ? 1 : 0,
        item.rules.careerChangeCondition,
        item.rules.stabilityRequirement,
        item.rules.expectedOnboardWindow,
        item.rules.experienceDetails,
        JSON.stringify(item.rules.interviewFocus),
        item.rules.status,
        item.rules.confirmedBy,
        item.rules.confirmedAt
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

seedInitialJobsIfEmpty();

function rowToPublicJob(r: Record<string, unknown>, hasImplicit: boolean): PublicJobRecord {
  return {
    id: String(r.id),
    requisitionId: String(r.requisition_id || ""),
    title: String(r.title),
    departments: JSON.parse(String(r.departments_json || "[]")),
    departmentId: String(r.department_id),
    departmentName: String(r.department_name),
    jobType: String(r.job_type),
    location: String(r.location),
    employmentType: String(r.employment_type || "全职"),
    headcount: Number(r.headcount || 1),
    reportTo: String(r.report_to || ""),
    salaryRange: String(r.salary_range || ""),
    summary: String(r.summary || ""),
    responsibilities: JSON.parse(String(r.responsibilities_json || "[]")),
    mustRequirements: JSON.parse(String(r.must_requirements_json || "[]")),
    preferredRequirements: JSON.parse(String(r.preferred_requirements_json || "[]")),
    companyIntro: String(r.company_intro || ""),
    benefits: String(r.benefits || ""),
    status: String(r.status || "招聘中") as PublicJobRecord["status"],
    aiContentStatus: String(r.ai_content_status || "已确认") as PublicJobRecord["aiContentStatus"],
    jdVersion: String(r.jd_version || "JD-v1.0"),
    contextSnapshotVersion: String(r.context_snapshot_version || "Ctx-v1.3"),
    jdMarkdownDoc: String(r.jd_markdown_doc || ""),
    hasImplicitRules: hasImplicit,
    ownerName: String(r.owner_name || "林思语"),
    updatedAt: String(r.updated_at || nowText()),
  };
}

export function listPublicJobs(): PublicJobRecord[] {
  const rows = db
    .prepare(
      `SELECT j.*, CASE WHEN r.id IS NOT NULL THEN 1 ELSE 0 END AS has_rules
       FROM jobs j
       LEFT JOIN job_implicit_rules r ON r.job_id = j.id
       ORDER BY j.updated_at DESC`
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => rowToPublicJob(r, Number(r.has_rules) === 1));
}

export function getPublicJobById(jobId: string): PublicJobRecord | null {
  const r = db
    .prepare(
      `SELECT j.*, CASE WHEN r.id IS NOT NULL THEN 1 ELSE 0 END AS has_rules
       FROM jobs j
       LEFT JOIN job_implicit_rules r ON r.job_id = j.id
       WHERE j.id = ?`
    )
    .get(jobId) as Record<string, unknown> | undefined;
  if (!r) return null;
  return rowToPublicJob(r, Number(r.has_rules) === 1);
}

export function getJobImplicitRulesInternal(jobId: string): ImplicitRulesRecord | null {
  const r = db
    .prepare("SELECT * FROM job_implicit_rules WHERE job_id = ?")
    .get(jobId) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    jobId: String(r.job_id),
    version: String(r.version),
    jobType: String(r.job_type),
    weights: JSON.parse(String(r.weights_json)),
    mustItems: JSON.parse(String(r.must_items_json)),
    salaryRange: String(r.salary_range || ""),
    salaryFloatPct: Number(r.salary_float_pct || 10),
    canExceedForTopTalent: Number(r.can_exceed_for_top_talent) === 1,
    salaryComposition: String(r.salary_composition || ""),
    industryRequired: Number(r.industry_required) === 1,
    acceptCareerChange: Number(r.accept_career_change) === 1,
    careerChangeCondition: String(r.career_change_condition || ""),
    stabilityRequirement: String(r.stability_requirement || ""),
    expectedOnboardWindow: String(r.expected_onboard_window || ""),
    experienceDetails: String(r.experience_details || ""),
    interviewFocus: JSON.parse(String(r.interview_focus_json || "[]")),
    status: String(r.status || "已确认") as "草稿" | "已确认",
    confirmedBy: String(r.confirmed_by || ""),
    confirmedAt: String(r.confirmed_at || ""),
  };
}

export function upsertJobWithImplicitRules(
  jobInput: Partial<PublicJobRecord> & { title: string; jobType: string },
  implicitInput?: Partial<ImplicitRulesRecord>,
  operatorName = "张晓萌"
): PublicJobRecord {
  const jobId = jobInput.id || `job-${Date.now()}`;
  const existing = getPublicJobById(jobId);
  const existingRules = getJobImplicitRulesInternal(jobId);
  const timestamp = nowText();

  const mergedJob: Omit<PublicJobRecord, "jdMarkdownDoc" | "hasImplicitRules"> = {
    id: jobId,
    requisitionId: jobInput.requisitionId ?? existing?.requisitionId ?? "",
    title: jobInput.title,
    departments:
      jobInput.departments && jobInput.departments.length > 0
        ? jobInput.departments
        : existing?.departments ?? [jobInput.departmentName || "产品研发部"],
    departmentId: jobInput.departmentId ?? existing?.departmentId ?? "dept-rd",
    departmentName:
      jobInput.departmentName ??
      (jobInput.departments?.[0] || existing?.departmentName || "产品研发部"),
    jobType: jobInput.jobType || existing?.jobType || "产品/运营",
    location: jobInput.location ?? existing?.location ?? "杭州",
    employmentType: jobInput.employmentType ?? existing?.employmentType ?? "全职",
    headcount: Number(jobInput.headcount ?? existing?.headcount ?? 1),
    reportTo: jobInput.reportTo ?? existing?.reportTo ?? "部门负责人",
    salaryRange: jobInput.salaryRange ?? existing?.salaryRange ?? "面议",
    summary: jobInput.summary ?? existing?.summary ?? "",
    responsibilities: jobInput.responsibilities ?? existing?.responsibilities ?? [],
    mustRequirements: jobInput.mustRequirements ?? existing?.mustRequirements ?? [],
    preferredRequirements: jobInput.preferredRequirements ?? existing?.preferredRequirements ?? [],
    companyIntro: jobInput.companyIntro ?? existing?.companyIntro ?? "",
    benefits: jobInput.benefits ?? existing?.benefits ?? "",
    status: jobInput.status ?? existing?.status ?? "招聘中",
    aiContentStatus: jobInput.aiContentStatus ?? "已确认",
    jdVersion: jobInput.jdVersion ?? (existing ? "JD-v2.0" : "JD-v1.0"),
    contextSnapshotVersion:
      jobInput.contextSnapshotVersion ?? existing?.contextSnapshotVersion ?? "Ctx-v1.3",
    ownerName: jobInput.ownerName ?? existing?.ownerName ?? operatorName,
    updatedAt: timestamp,
  };

  const mergedRules: Omit<ImplicitRulesRecord, "id" | "jobId"> = {
    version: implicitInput?.version ?? existingRules?.version ?? "RS-v1.0",
    jobType: mergedJob.jobType,
    weights: implicitInput?.weights ??
      existingRules?.weights ?? {
        skill: 35,
        experience: 25,
        education: 15,
        portfolioPerformance: 15,
        industry: 10,
      },
    mustItems: implicitInput?.mustItems ?? existingRules?.mustItems ?? [],
    salaryRange: implicitInput?.salaryRange ?? mergedJob.salaryRange,
    salaryFloatPct: Number(implicitInput?.salaryFloatPct ?? existingRules?.salaryFloatPct ?? 10),
    canExceedForTopTalent:
      implicitInput?.canExceedForTopTalent ?? existingRules?.canExceedForTopTalent ?? true,
    salaryComposition:
      implicitInput?.salaryComposition ?? existingRules?.salaryComposition ?? "基本月薪 + 绩效/年终奖",
    industryRequired: implicitInput?.industryRequired ?? existingRules?.industryRequired ?? false,
    acceptCareerChange:
      implicitInput?.acceptCareerChange ?? existingRules?.acceptCareerChange ?? true,
    careerChangeCondition:
      implicitInput?.careerChangeCondition ?? existingRules?.careerChangeCondition ?? "",
    stabilityRequirement:
      implicitInput?.stabilityRequirement ?? existingRules?.stabilityRequirement ?? "",
    expectedOnboardWindow:
      implicitInput?.expectedOnboardWindow ?? existingRules?.expectedOnboardWindow ?? "",
    experienceDetails:
      implicitInput?.experienceDetails ?? existingRules?.experienceDetails ?? "",
    interviewFocus: implicitInput?.interviewFocus ?? existingRules?.interviewFocus ?? [],
    status: "已确认",
    confirmedBy: operatorName,
    confirmedAt: timestamp,
  };

  const md = buildDualTrackMarkdown(mergedJob, mergedRules);

  db.exec("BEGIN");
  try {
    db.prepare(`
      INSERT INTO jobs (
        id, requisition_id, title, departments_json, department_id, department_name,
        job_type, location, employment_type, headcount, report_to, salary_range,
        summary, responsibilities_json, must_requirements_json, preferred_requirements_json,
        company_intro, benefits, status, ai_content_status, jd_version,
        context_snapshot_version, jd_markdown_doc, owner_name, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        departments_json = excluded.departments_json,
        department_id = excluded.department_id,
        department_name = excluded.department_name,
        job_type = excluded.job_type,
        location = excluded.location,
        employment_type = excluded.employment_type,
        headcount = excluded.headcount,
        report_to = excluded.report_to,
        salary_range = excluded.salary_range,
        summary = excluded.summary,
        responsibilities_json = excluded.responsibilities_json,
        must_requirements_json = excluded.must_requirements_json,
        preferred_requirements_json = excluded.preferred_requirements_json,
        company_intro = excluded.company_intro,
        benefits = excluded.benefits,
        status = excluded.status,
        ai_content_status = excluded.ai_content_status,
        jd_version = excluded.jd_version,
        context_snapshot_version = excluded.context_snapshot_version,
        jd_markdown_doc = excluded.jd_markdown_doc,
        updated_at = excluded.updated_at
    `).run(
      mergedJob.id,
      mergedJob.requisitionId,
      mergedJob.title,
      JSON.stringify(mergedJob.departments),
      mergedJob.departmentId,
      mergedJob.departmentName,
      mergedJob.jobType,
      mergedJob.location,
      mergedJob.employmentType,
      mergedJob.headcount,
      mergedJob.reportTo,
      mergedJob.salaryRange,
      mergedJob.summary,
      JSON.stringify(mergedJob.responsibilities),
      JSON.stringify(mergedJob.mustRequirements),
      JSON.stringify(mergedJob.preferredRequirements),
      mergedJob.companyIntro,
      mergedJob.benefits,
      mergedJob.status,
      mergedJob.aiContentStatus,
      mergedJob.jdVersion,
      mergedJob.contextSnapshotVersion,
      md,
      mergedJob.ownerName,
      mergedJob.updatedAt
    );

    db.prepare(`
      INSERT INTO job_implicit_rules (
        id, job_id, version, job_type, weights_json, must_items_json, salary_range,
        salary_float_pct, can_exceed_for_top_talent, salary_composition,
        industry_required, accept_career_change, career_change_condition,
        stability_requirement, expected_onboard_window, experience_details,
        interview_focus_json, status, confirmed_by, confirmed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(job_id) DO UPDATE SET
        version = excluded.version,
        job_type = excluded.job_type,
        weights_json = excluded.weights_json,
        must_items_json = excluded.must_items_json,
        salary_range = excluded.salary_range,
        salary_float_pct = excluded.salary_float_pct,
        can_exceed_for_top_talent = excluded.can_exceed_for_top_talent,
        salary_composition = excluded.salary_composition,
        industry_required = excluded.industry_required,
        accept_career_change = excluded.accept_career_change,
        career_change_condition = excluded.career_change_condition,
        stability_requirement = excluded.stability_requirement,
        expected_onboard_window = excluded.expected_onboard_window,
        experience_details = excluded.experience_details,
        interview_focus_json = excluded.interview_focus_json,
        status = excluded.status,
        confirmed_by = excluded.confirmed_by,
        confirmed_at = excluded.confirmed_at
    `).run(
      `rs-${mergedJob.id}`,
      mergedJob.id,
      mergedRules.version,
      mergedRules.jobType,
      JSON.stringify(mergedRules.weights),
      JSON.stringify(mergedRules.mustItems),
      mergedRules.salaryRange,
      mergedRules.salaryFloatPct,
      mergedRules.canExceedForTopTalent ? 1 : 0,
      mergedRules.salaryComposition,
      mergedRules.industryRequired ? 1 : 0,
      mergedRules.acceptCareerChange ? 1 : 0,
      mergedRules.careerChangeCondition,
      mergedRules.stabilityRequirement,
      mergedRules.expectedOnboardWindow,
      mergedRules.experienceDetails,
      JSON.stringify(mergedRules.interviewFocus),
      mergedRules.status,
      mergedRules.confirmedBy,
      mergedRules.confirmedAt
    );

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return getPublicJobById(mergedJob.id)!;
}

export function updateJobExplicit(
  jobId: string,
  patch: Partial<PublicJobRecord>
): PublicJobRecord | null {
  const existing = getPublicJobById(jobId);
  if (!existing) return null;
  const rules = getJobImplicitRulesInternal(jobId);

  const nextJob: Omit<PublicJobRecord, "jdMarkdownDoc" | "hasImplicitRules"> = {
    id: existing.id,
    requisitionId: existing.requisitionId,
    title: patch.title ?? existing.title,
    departments: patch.departments ?? existing.departments,
    departmentId: patch.departmentId ?? existing.departmentId,
    departmentName:
      patch.departmentName ??
      (patch.departments?.[0] || existing.departmentName),
    jobType: patch.jobType ?? existing.jobType,
    location: patch.location ?? existing.location,
    employmentType: patch.employmentType ?? existing.employmentType,
    headcount: patch.headcount ?? existing.headcount,
    reportTo: patch.reportTo ?? existing.reportTo,
    salaryRange: patch.salaryRange ?? existing.salaryRange,
    summary: patch.summary ?? existing.summary,
    responsibilities: patch.responsibilities ?? existing.responsibilities,
    mustRequirements: patch.mustRequirements ?? existing.mustRequirements,
    preferredRequirements: patch.preferredRequirements ?? existing.preferredRequirements,
    companyIntro: patch.companyIntro ?? existing.companyIntro,
    benefits: patch.benefits ?? existing.benefits,
    status: patch.status ?? existing.status,
    aiContentStatus: patch.aiContentStatus ?? existing.aiContentStatus,
    jdVersion: patch.jdVersion ?? existing.jdVersion,
    contextSnapshotVersion: existing.contextSnapshotVersion,
    ownerName: existing.ownerName,
    updatedAt: nowText(),
  };

  const md = rules ? buildDualTrackMarkdown(nextJob, rules) : existing.jdMarkdownDoc;

  db.prepare(`
    UPDATE jobs SET
      title = ?, departments_json = ?, department_id = ?, department_name = ?,
      job_type = ?, location = ?, employment_type = ?, headcount = ?, report_to = ?,
      salary_range = ?, summary = ?, responsibilities_json = ?,
      must_requirements_json = ?, preferred_requirements_json = ?,
      company_intro = ?, benefits = ?, status = ?, ai_content_status = ?,
      jd_version = ?, jd_markdown_doc = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nextJob.title,
    JSON.stringify(nextJob.departments),
    nextJob.departmentId,
    nextJob.departmentName,
    nextJob.jobType,
    nextJob.location,
    nextJob.employmentType,
    nextJob.headcount,
    nextJob.reportTo,
    nextJob.salaryRange,
    nextJob.summary,
    JSON.stringify(nextJob.responsibilities),
    JSON.stringify(nextJob.mustRequirements),
    JSON.stringify(nextJob.preferredRequirements),
    nextJob.companyIntro,
    nextJob.benefits,
    nextJob.status,
    nextJob.aiContentStatus,
    nextJob.jdVersion,
    md,
    nextJob.updatedAt,
    jobId
  );

  return getPublicJobById(jobId);
}

export function saveScreeningRecord(record: {
  id: string;
  applicationId: string;
  jobId: string;
  dimensions: Record<string, number>;
  weightedScore: number | null;
  matchLevel: string;
  mustHit: boolean;
  reviewPrompt?: string;
  highlights: Array<{ point: string; evidence: string }>;
  risks: Array<{ point: string; evidence: string }>;
  missingInfo: string[];
  interviewSuggestions: string[];
  modelName: string;
  promptVersion: string;
  ruleSetVersion: string;
  generatedAt: string;
}) {
  db.prepare(`
    INSERT INTO ai_screening_records (
      id, application_id, job_id, dimensions_json, weighted_score, match_level,
      must_hit, review_prompt, highlights_json, risks_json, missing_info_json,
      interview_suggestions_json, model_name, prompt_version, rule_set_version, generated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    record.id,
    record.applicationId,
    record.jobId,
    JSON.stringify(record.dimensions),
    record.weightedScore,
    record.matchLevel,
    record.mustHit ? 1 : 0,
    record.reviewPrompt || null,
    JSON.stringify(record.highlights),
    JSON.stringify(record.risks),
    JSON.stringify(record.missingInfo),
    JSON.stringify(record.interviewSuggestions),
    record.modelName,
    record.promptVersion,
    record.ruleSetVersion,
    record.generatedAt
  );
}

export function deleteJobById(jobId: string): PublicJobRecord | null {
  const existing = getPublicJobById(jobId);
  if (!existing) return null;

  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM job_implicit_rules WHERE job_id = ?").run(jobId);
    db.prepare("DELETE FROM ai_screening_records WHERE job_id = ?").run(jobId);
    db.prepare("DELETE FROM jobs WHERE id = ?").run(jobId);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return existing;
}

export function getWorkspaceState(): Record<string, unknown> | null {
  const row = db
    .prepare("SELECT state_json FROM workspace_store WHERE id = 'default'")
    .get() as { state_json?: string } | undefined;
  if (!row || !row.state_json) return null;
  try {
    const parsed = JSON.parse(row.state_json) as Record<string, unknown>;
    const dbJobs = listPublicJobs();
    if (dbJobs.length > 0) {
      parsed.jobs = dbJobs;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveWorkspaceState(state: Record<string, unknown>): void {
  const payload = JSON.stringify(state);
  const ts = nowText();
  db.prepare(`
    INSERT INTO workspace_store (id, state_json, updated_at)
    VALUES ('default', ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      state_json = excluded.state_json,
      updated_at = excluded.updated_at
  `).run(payload, ts);
}

export function resetWorkspaceDatabase(newState?: Record<string, unknown>): void {
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM ai_screening_records").run();
    db.prepare("DELETE FROM jd_chat_sessions").run();
    db.prepare("DELETE FROM job_implicit_rules").run();
    db.prepare("DELETE FROM jobs").run();
    db.prepare("DELETE FROM workspace_store").run();
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  seedInitialJobsIfEmpty();
  if (newState) {
    const dbJobs = listPublicJobs();
    saveWorkspaceState({
      ...newState,
      jobs: dbJobs.length > 0 ? dbJobs : newState.jobs,
    });
  }
}
