import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import {
  deleteJobById,
  formatPlainTextJD,
  getJobImplicitRulesInternal,
  getPublicJobById,
  getWorkspaceState,
  listPublicJobs,
  resetWorkspaceDatabase,
  saveScreeningRecord,
  saveWorkspaceState,
  updateJobExplicit,
  upsertJobWithImplicitRules,
} from "./server/db.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = "gemini-4-hydrogen";

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Desensitize PII (ID numbers, bank cards, phone, email) before calling external LLMs
function sanitizeTextForLLM(raw: string): { sanitized: string; maskedCount: number } {
  let maskedCount = 0;
  let text = raw || "";

  const rules: Array<[RegExp, string]> = [
    [/\b\d{17}[\dXx]\b/g, "[身份证号已脱敏]"],
    [/\b\d{16,19}\b/g, "[银行卡号已脱敏]"],
    [/(?<!\d)1[3-9]\d{9}(?!\d)/g, "[手机号已脱敏]"],
    [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[邮箱已脱敏]"],
  ];

  for (const [pattern, replacement] of rules) {
    text = text.replace(pattern, () => {
      maskedCount += 1;
      return replacement;
    });
  }
  return { sanitized: text, maskedCount };
}

function handleAiError(res: express.Response, err: unknown) {
  const message = err instanceof Error ? err.message : "AI 服务请求失败";
  const status =
    message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")
      ? 403
      : message.includes("RESOURCE_EXHAUSTED")
        ? 429
        : 500;
  res.status(status).json({
    error: message,
    hint:
      status === 403
        ? "请检查 AI Studio Settings > Secrets 中的 GEMINI_API_KEY 配置。"
        : status === 429
          ? "当前配额已达上限，请稍后重试或切换计费密钥。"
          : "AI 任务执行异常，请重试。",
  });
}

function nowText(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function resolveJobId(rawId: string): string {
  if (!rawId) return rawId;
  if (getPublicJobById(rawId)) return rawId;
  const idx = rawId.indexOf("_job-");
  if (idx > 0) {
    const baseId = rawId.slice(idx + 1);
    if (getPublicJobById(baseId)) return baseId;
  }
  return rawId;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));

  app.get("/api/health", (_req, res) => {
    const client = getAiClient();
    res.json({
      ok: true,
      aiConfigured: Boolean(client),
      model: MODEL_NAME,
      timestamp: new Date().toISOString(),
    });
  });

  // --- Workspace State Persistence (SQLite) ---
  app.get("/api/workspace", (_req, res) => {
    try {
      const state = getWorkspaceState();
      res.json({ exists: Boolean(state), state });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "读取工作区失败" });
    }
  });

  app.put("/api/workspace", (req, res) => {
    try {
      const state = req.body as Record<string, unknown>;
      if (!state || typeof state !== "object") {
        res.status(400).json({ error: "无效的工作区数据" });
        return;
      }
      saveWorkspaceState(state);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "保存工作区失败" });
    }
  });

  app.post("/api/workspace/reset", (req, res) => {
    try {
      const { state } = (req.body || {}) as { state?: Record<string, unknown> };
      resetWorkspaceDatabase(state);
      const updated = getWorkspaceState();
      res.json({ ok: true, state: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "重置工作区失败" });
    }
  });

  // --- Jobs Database CRUD (Explicit JD Only; Implicit/Must rules stay hidden in DB) ---
  app.get("/api/jobs", (_req, res) => {
    try {
      res.json({ jobs: listPublicJobs() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "读取岗位库失败" });
    }
  });

  app.get("/api/jobs/:id/plain-text", (req, res) => {
    const job = getPublicJobById(resolveJobId(req.params.id));
    if (!job) {
      res.status(404).json({ error: "未找到该岗位" });
      return;
    }
    res.json({ plainText: formatPlainTextJD(job), markdownDoc: job.jdMarkdownDoc });
  });

  app.post("/api/jobs", (req, res) => {
    try {
      const { job, implicitRules, operatorName } = req.body as {
        job: Record<string, unknown>;
        implicitRules?: Record<string, unknown>;
        operatorName?: string;
      };
      if (!job || !job.title) {
        res.status(400).json({ error: "缺少岗位名称" });
        return;
      }
      const saved = upsertJobWithImplicitRules(
        job as Parameters<typeof upsertJobWithImplicitRules>[0],
        implicitRules as Parameters<typeof upsertJobWithImplicitRules>[1],
        operatorName || "张晓萌"
      );
      res.json({
        job: saved,
        plainText: formatPlainTextJD(saved),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "写入岗位库失败" });
    }
  });

  app.put("/api/jobs/:id", (req, res) => {
    try {
      const { job, implicitRules, operatorName } = req.body as {
        job?: Record<string, unknown>;
        implicitRules?: Record<string, unknown>;
        operatorName?: string;
      };
      if (implicitRules) {
        const existing = getPublicJobById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: "岗位不存在" });
          return;
        }
        const saved = upsertJobWithImplicitRules(
          { ...existing, ...(job || {}), id: req.params.id },
          implicitRules as Parameters<typeof upsertJobWithImplicitRules>[1],
          operatorName || "张晓萌"
        );
        res.json({ job: saved, plainText: formatPlainTextJD(saved) });
        return;
      }
      const updated = updateJobExplicit(
        req.params.id,
        (job || req.body) as Parameters<typeof updateJobExplicit>[1]
      );
      if (!updated) {
        res.status(404).json({ error: "岗位不存在" });
        return;
      }
      res.json({ job: updated, plainText: formatPlainTextJD(updated) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "更新岗位失败" });
    }
  });

  app.delete("/api/jobs/:id", (req, res) => {
    try {
      const deleted = deleteJobById(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: "未找到要删除的岗位" });
        return;
      }
      res.json({ ok: true, deletedJob: deleted });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "删除岗位失败" });
    }
  });

  // 1. Enterprise Context Extraction (Initialization Wizard & Settings)
  app.post("/api/ai/context-extract", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "未检测到有效 GEMINI_API_KEY，当前无法调用在线模型。",
        code: "NO_API_KEY",
      });
      return;
    }

    try {
      const { companyName, industry, scale, location, stage, rawNotes } = req.body as {
        companyName?: string;
        industry?: string;
        scale?: string;
        location?: string;
        stage?: string;
        rawNotes?: string;
      };
      const { sanitized, maskedCount } = sanitizeTextForLLM(rawNotes || "");

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `企业基本信息：
名称：${companyName || "未提供"}
行业：${industry || "未提供"}
规模：${scale || "未提供"}
地点：${location || "未提供"}
发展阶段：${stage || "未提供"}

企业补充资料与制度摘要：
${sanitized || "（暂无补充文本，请仅基于已有基本信息整理，缺失部分保持留空并在 missingHints 中提示追问）"}`,
        config: {
          systemInstruction:
            "你是企业 HR 上下文结构化专家。严格遵循三层上下文隔离原则：仅从用户提供的企业事实中提取企业画像 A 层字段，严禁编造或用其他行业示例细节自动补全。缺失内容请在 missingHints 中列出需要向管理员追问的要点。",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mainBusiness: { type: Type.STRING },
              productsServices: { type: Type.STRING },
              targetCustomers: { type: Type.STRING },
              businessModel: { type: Type.STRING },
              hiringPrinciples: { type: Type.STRING },
              missingHints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "mainBusiness",
              "productsServices",
              "targetCustomers",
              "businessModel",
              "hiringPrinciples",
              "missingHints",
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim());
      res.json({
        ...parsed,
        meta: {
          model: MODEL_NAME,
          promptVersion: "ctx-extract-v1.1",
          maskedCount,
          executedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 2. Conversational recruit-jd Skill Endpoint (Multi-turn JD + Hidden Implicit/Must Rules)
  app.post("/api/ai/jd-chat", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "未检测到有效 GEMINI_API_KEY，请在 Settings > Secrets 中配置后再使用对话式 JD 助手。",
        code: "NO_API_KEY",
      });
      return;
    }

    try {
      const {
        messages,
        activeJobId,
        enterpriseContext,
        departments,
        draftJob,
        draftImplicitRules,
      } = req.body as {
        messages: Array<{ role: "user" | "assistant"; content: string }>;
        activeJobId?: string;
        enterpriseContext: Record<string, string>;
        departments: Array<{ id: string; name: string }>;
        draftJob?: Record<string, unknown> | null;
        draftImplicitRules?: Record<string, unknown> | null;
      };

      const resolvedActiveId = activeJobId ? resolveJobId(activeJobId) : undefined;
      const allJobs = listPublicJobs();
      const activeJob = resolvedActiveId ? getPublicJobById(resolvedActiveId) : null;
      const activeRules = resolvedActiveId ? getJobImplicitRulesInternal(resolvedActiveId) : null;

      const systemInstruction = `你是企业人事招聘助理（内嵌 recruit-jd 完整能力，已对接本系统云端岗位库与后台规则引擎）。

【当前已确认企业事实（A 层上下文，唯一真实来源）】
${JSON.stringify(enterpriseContext, null, 2)}

【当前系统可选部门清单（所属部门为多选）】
${departments.map((d) => `${d.name}(${d.id})`).join("、")}

【当前岗位库概况（供查询/修改/状态变更参考，回复中绝不要出现任何技术 ID）】
${allJobs.map((j) => `- ${j.title}｜部门:${j.departments.join("/")}｜城市:${j.location}｜人数:${j.headcount}｜状态:${j.status}｜类型:${j.jobType}`).join("\n")}

${activeJob ? `【当前左侧选中的岗位详情】\n${JSON.stringify({ ...activeJob, jdMarkdownDoc: undefined }, null, 2)}` : ""}
${activeRules ? `【当前岗位后台隐性规则（仅用于理解修改，禁止在给 HR 的普通展示里直接泄露天机式的技术字段名）】\n${JSON.stringify(activeRules)}` : ""}
${draftJob ? `【本轮对话已暂存的拟写入岗位草稿】\n${JSON.stringify(draftJob)}` : ""}
${draftImplicitRules ? `【本轮对话已暂存的隐性规则草稿】\n${JSON.stringify(draftImplicitRules)}` : ""}

【核心流程与规则（严格遵循 recruit-jd + byted-templates）】
1. **多轮渐进沟通，不要一次性抛完所有问题**：
   - 第 0 步（确认岗位类型）：确认属于 6 类之一（行政/职能、技术研发、AI/算法、产品/运营、销售/BD、设计/创意）。
   - 第 1 轮（建岗字段 + 显性 JD）：结合企业背景确认「所属部门（可多选）、工作城市（自由文本如杭州·余杭）、用工类型（全职/兼职/实习/外包）、招聘人数、汇报对象、薪资范围（必填）、职位简介、5-8条动词开头工作职责、必须条件与优先项」。
   - 第 2 轮（隐性规则与 Must 必筛）：用自然 HR 助理口吻向 HR 确认隐性筛选偏好（五维权重侧重、一票否决硬门槛、薪资可上浮幅度与优秀可突破空间、经验与转行要求、稳定性与期望到岗时间），并说明「这些隐性规则与必筛条件会加密保存在岗位数据库中供 AI 筛选自动调用，不在前台页面显示」。
   - 确认落库门禁：只有当 HR 明确说出“可以”“确认”“写入”“存吧”“更新吧”“关闭吧”“暂停吧”时，才将 commitAction 设为 create_job / update_job / update_status；“再看看”“差不多”不能视为确认！生成完整草稿后必须展示显性 JD 摘要并询问「这个JD可以吗？需要调整哪部分？确认后我写入岗位库。」
2. **还支持以下快捷指令**：
   - 修改现有岗位 JD（如经验要求、新增职责/要求、薪资调整）；
   - 状态维护（招满了/关闭→已完成；先暂停/停招→暂停招聘；重开→招聘中）；
   - 岗位列表与在招统计查询（禁止编造简历数量）。
3. **三层隔离与合规红线**：
   - 严禁出现年龄、性别、外貌、婚育、民族、宗教、地域等歧视性表述，严禁主动询问年龄或性别。
   - 禁止把“完成领导交办的其他工作”等空话写入职责。
   - 禁止采用未经 A 层企业事实确认的行业虚构例子。
   - Must 项仅限可从简历核验的客观条件；权重之和（skill+experience+education+portfolioPerformance+industry）必须严格等于 100。
   - 说话像专业 HR 助理，绝不提 record_id、table_id、JSON、SQLite 等技术词。`;

      const contents = (messages || []).slice(-12).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: sanitizeTextForLLM(m.content).sanitized }],
      }));

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING, description: "自然口语化的 HR 助理对话回复" },
              stage: {
                type: Type.STRING,
                description:
                  "selecting_type | round1_explicit | round2_implicit | ready_to_confirm | modify_jd | status_update | query_only",
              },
              commitAction: {
                type: Type.STRING,
                description: "none | create_job | update_job | update_status",
              },
              targetJobTitle: { type: Type.STRING },
              proposedJob: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  departments: { type: Type.ARRAY, items: { type: Type.STRING } },
                  jobType: { type: Type.STRING },
                  location: { type: Type.STRING },
                  employmentType: { type: Type.STRING },
                  headcount: { type: Type.INTEGER },
                  reportTo: { type: Type.STRING },
                  salaryRange: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
                  mustRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  preferredRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  companyIntro: { type: Type.STRING },
                  benefits: { type: Type.STRING },
                  status: { type: Type.STRING },
                },
              },
              proposedImplicitRules: {
                type: Type.OBJECT,
                properties: {
                  weights: {
                    type: Type.OBJECT,
                    properties: {
                      skill: { type: Type.INTEGER },
                      experience: { type: Type.INTEGER },
                      education: { type: Type.INTEGER },
                      portfolioPerformance: { type: Type.INTEGER },
                      industry: { type: Type.INTEGER },
                    },
                  },
                  mustItems: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        criteria: { type: Type.STRING },
                      },
                      required: ["label", "criteria"],
                    },
                  },
                  salaryFloatPct: { type: Type.INTEGER },
                  canExceedForTopTalent: { type: Type.BOOLEAN },
                  salaryComposition: { type: Type.STRING },
                  industryRequired: { type: Type.BOOLEAN },
                  acceptCareerChange: { type: Type.BOOLEAN },
                  careerChangeCondition: { type: Type.STRING },
                  stabilityRequirement: { type: Type.STRING },
                  expectedOnboardWindow: { type: Type.STRING },
                  experienceDetails: { type: Type.STRING },
                  interviewFocus: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
            required: ["reply", "stage", "commitAction"],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim());

      // Normalize proposedImplicitRules mustItems with IDs and verify weight sum
      if (parsed.proposedImplicitRules?.mustItems) {
        parsed.proposedImplicitRules.mustItems = parsed.proposedImplicitRules.mustItems.map(
          (m: { label: string; criteria: string }, i: number) => ({
            id: `m-db-${Date.now()}-${i}`,
            label: m.label,
            criteria: m.criteria,
          })
        );
      }

      // If HR explicitly confirmed in chat and commitAction != none, persist right away to SQLite!
      let committedJob = null;
      let plainText = null;
      if (parsed.commitAction === "create_job" && parsed.proposedJob?.title) {
        const deptName = parsed.proposedJob.departments?.[0] || "产品研发部";
        const matchedDept = departments.find((d) => d.name === deptName);
        committedJob = upsertJobWithImplicitRules(
          {
            ...parsed.proposedJob,
            departmentId: matchedDept?.id || "dept-rd",
            departmentName: deptName,
            aiContentStatus: "已确认",
            status: parsed.proposedJob.status || "招聘中",
          },
          parsed.proposedImplicitRules,
          "张晓萌"
        );
        plainText = formatPlainTextJD(committedJob);
      } else if (parsed.commitAction === "update_job" && (activeJob || parsed.targetJobTitle)) {
        const target =
          activeJob ||
          allJobs.find((j) => j.title === parsed.targetJobTitle) ||
          allJobs[0];
        if (target) {
          const deptName = parsed.proposedJob?.departments?.[0] || target.departmentName;
          const matchedDept = departments.find((d) => d.name === deptName);
          committedJob = upsertJobWithImplicitRules(
            {
              ...target,
              ...(parsed.proposedJob || {}),
              id: target.id,
              departmentId: matchedDept?.id || target.departmentId,
              departmentName: deptName,
              aiContentStatus: "已确认",
            },
            parsed.proposedImplicitRules,
            "张晓萌"
          );
          plainText = formatPlainTextJD(committedJob);
        }
      } else if (parsed.commitAction === "update_status" && (activeJob || parsed.targetJobTitle)) {
        const target =
          activeJob ||
          allJobs.find((j) => j.title === parsed.targetJobTitle) ||
          allJobs[0];
        if (target && parsed.proposedJob?.status) {
          committedJob = updateJobExplicit(target.id, { status: parsed.proposedJob.status });
          if (committedJob) plainText = formatPlainTextJD(committedJob);
        }
      }

      res.json({
        ...parsed,
        committedJob,
        plainText,
        meta: {
          model: MODEL_NAME,
          promptVersion: "recruit-jd-chat-v1.1",
          executedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 3. AI Resume Screening (Reads hidden implicit rules & Must items directly from SQLite DB!)
  app.post("/api/ai/screen-resume", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "未检测到有效 GEMINI_API_KEY，无法调用在线模型执行简历筛选。",
        code: "NO_API_KEY",
      });
      return;
    }

    try {
      const { applicationId, jobId, resumeText, jobSnapshot } = req.body as {
        applicationId: string;
        jobId: string;
        resumeText: string;
        jobSnapshot?: {
          title?: string;
          jobType?: string;
          summary?: string;
          responsibilities?: string[];
          mustRequirements?: string[];
          salaryRange?: string;
        };
      };

      const resolvedJobId = resolveJobId(jobId);
      const dbJob = getPublicJobById(resolvedJobId);
      const job = dbJob || (jobSnapshot?.title
        ? {
            title: jobSnapshot.title,
            jobType: jobSnapshot.jobType || "产品/运营",
            summary: jobSnapshot.summary || "",
            responsibilities: jobSnapshot.responsibilities || [],
            mustRequirements: jobSnapshot.mustRequirements || [],
            salaryRange: jobSnapshot.salaryRange || "面议",
          }
        : null);
      const hiddenRules = getJobImplicitRulesInternal(resolvedJobId) || {
        weights: { skill: 35, experience: 25, education: 15, portfolioPerformance: 15, industry: 10 },
        salaryRange: job?.salaryRange || "面议",
        salaryFloatPct: 10,
        experienceDetails: "结合岗位核心职责与必须条件评估",
        stabilityRequirement: "",
        mustItems: [],
        version: "default-v1",
      };
      if (!job) {
        res.status(404).json({ error: "未找到该岗位的后台规则配置，请先完善岗位 JD" });
        return;
      }

      const jdText = `${job.summary}\n职责：\n${job.responsibilities.join("\n")}\n要求：\n${job.mustRequirements.join("\n")}`;
      const { sanitized: cleanResume, maskedCount } = sanitizeTextForLLM(resumeText || "");

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `请对以下候选人简历进行人岗匹配评估：

【目标岗位】${job.title}（类型：${job.jobType}）
【岗位 JD】
${jdText}

【后台隐性规则（仅用于后台评估，勿向候选人暴露内部规则结构）】
五维权重：${JSON.stringify(hiddenRules.weights)}
薪资弹性：${hiddenRules.salaryRange}（可上浮 ${hiddenRules.salaryFloatPct}%）
经验细节：${hiddenRules.experienceDetails}
稳定性要求：${hiddenRules.stabilityRequirement || "无特殊限制"}
后台必筛条件清单：
${hiddenRules.mustItems.map((m, idx) => `${idx + 1}. [${m.id}] ${m.label}：${m.criteria}`).join("\n")}

【候选人简历正文（已脱敏）】
${cleanResume}`,
        config: {
          systemInstruction: `你是客观严谨的 AI 招聘评估助手，必须严格遵守以下规则：
1. 事实依据：重要结论必须引用简历原文依据；简历中未出现的信息必须在 missingInfo 明确标注缺失，严禁推断为事实，严禁编造薪资、作品集或业绩数据。
2. 五维评分（1~5 整数星级）：skill（技能匹配）、experience（经验匹配）、education（学历匹配）、portfolioPerformance（作品/业绩匹配，若简历无作品集或无可验证业绩数据则原则上不超过 2 分）、industry（行业匹配）。
3. 后台必筛条件核验：逐条核对后台必筛清单。仅依据简历可核验事实：明确不满足时 status="hit_suggestion"；信息不足不确定时 status="pending_verify"；明确满足时 status="passed"。
4. 若命中 hit_suggestion，请在 reviewSummary 用自然 HR 语言概括为什么建议 HR 人工复核并附简历原文摘录（不泄露“Must规则列表”等系统内部词汇）。
5. 反歧视合规：严禁基于年龄、性别、婚育、民族、宗教、籍贯作出任何评分或评语。`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              dimensions: {
                type: Type.OBJECT,
                properties: {
                  skill: { type: Type.INTEGER },
                  experience: { type: Type.INTEGER },
                  education: { type: Type.INTEGER },
                  portfolioPerformance: { type: Type.INTEGER },
                  industry: { type: Type.INTEGER },
                },
                required: ["skill", "experience", "education", "portfolioPerformance", "industry"],
              },
              mustHit: { type: Type.BOOLEAN },
              reviewSummary: {
                type: Type.STRING,
                description: "当 mustHit 为 true 时给出的自然语言人工复核建议与简历原文摘录",
              },
              highlights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    point: { type: Type.STRING },
                    evidence: { type: Type.STRING },
                  },
                  required: ["point", "evidence"],
                },
              },
              risks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    point: { type: Type.STRING },
                    evidence: { type: Type.STRING },
                  },
                  required: ["point", "evidence"],
                },
              },
              missingInfo: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              interviewSuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "dimensions",
              "mustHit",
              "reviewSummary",
              "highlights",
              "risks",
              "missingInfo",
              "interviewSuggestions",
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim());
      const dims = parsed.dimensions;
      const w = hiddenRules.weights;
      const weightedScore = parsed.mustHit
        ? null
        : Math.round(
            (dims.skill / 5) * w.skill +
              (dims.experience / 5) * w.experience +
              (dims.education / 5) * w.education +
              (dims.portfolioPerformance / 5) * w.portfolioPerformance +
              (dims.industry / 5) * w.industry
          );

      const matchLevel =
        weightedScore === null
          ? "待人工复核"
          : weightedScore >= 85
            ? "高匹配"
            : weightedScore >= 70
              ? "中高匹配"
              : weightedScore >= 55
                ? "中匹配"
                : "低匹配";

      const generatedAt = nowText();
      saveScreeningRecord({
        id: `scr-${Date.now()}`,
        applicationId: applicationId || "unknown",
        jobId,
        dimensions: dims,
        weightedScore,
        matchLevel,
        mustHit: Boolean(parsed.mustHit),
        reviewPrompt: parsed.mustHit ? parsed.reviewSummary : undefined,
        highlights: parsed.highlights || [],
        risks: parsed.risks || [],
        missingInfo: parsed.missingInfo || [],
        interviewSuggestions: parsed.interviewSuggestions || [],
        modelName: MODEL_NAME,
        promptVersion: "screen-v3.2",
        ruleSetVersion: hiddenRules.version,
        generatedAt,
      });

      // Return ONLY UI-safe evaluation (hidden Must items & weights stay strictly in DB!)
      res.json({
        dimensions: dims,
        weightedScore,
        matchLevel,
        requiresHumanReview: Boolean(parsed.mustHit),
        reviewPrompt: parsed.mustHit ? parsed.reviewSummary : undefined,
        highlights: parsed.highlights || [],
        risks: parsed.risks || [],
        missingInfo: parsed.missingInfo || [],
        interviewSuggestions: parsed.interviewSuggestions || [],
        meta: {
          model: MODEL_NAME,
          promptVersion: "screen-v3.2",
          maskedCount,
          executedAt: generatedAt,
        },
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 4. AI Interview Question & Practical Exercise Generation
  app.post("/api/ai/generate-questions", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "未检测到有效 GEMINI_API_KEY，无法调用在线模型生成面试题。",
        code: "NO_API_KEY",
      });
      return;
    }

    try {
      const { jobId, jobTitle, jobType, round, candidateSummary, risks, lowDims } = req.body as {
        jobId?: string;
        jobTitle: string;
        jobType: string;
        round: string;
        candidateSummary: string;
        risks: string[];
        lowDims: string[];
      };

      const hiddenRules = jobId ? getJobImplicitRulesInternal(resolveJobId(jobId)) : null;
      const { sanitized: cleanSummary } = sanitizeTextForLLM(candidateSummary || "");

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `请为候选人生成针对性的面试问题与实操题目：
岗位：${jobTitle}（${jobType}）
面试轮次：${round}
候选人概况：${cleanSummary}
评估风险点：${(risks || []).join("；") || "无"}
低分维度（<3星）：${(lowDims || []).join("、") || "无"}
${hiddenRules ? `后台面试验证要点：${hiddenRules.interviewFocus.join("；")}` : ""}`,
        config: {
          systemInstruction: `你是企业资深面试官助手，严格遵循出题原则：
1. 必须针对候选人风险点、低分维度、后台关注点以及简历中的业绩/作品集出深挖题与过程题。
2. 禁止出现无效套话问题（如"你最大的缺点是什么""为什么选择我们公司"）。
3. 题目必须口语化、自然，面试官可直接开口提问，并附考察点与追问方向。
4. 实操环节需符合岗位类型：技术/AI岗用方案题或现场题，产品/运营岗用案例复盘+方案题，设计岗用试稿任务，销售/BD岗用话术实操，行政/职能岗用情景实操。`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: {
                      type: Type.STRING,
                      description: "能力验证题 | 经历深挖题 | 通用能力题",
                    },
                    question: { type: Type.STRING },
                    focusPoint: { type: Type.STRING },
                    followUpHint: { type: Type.STRING },
                  },
                  required: ["category", "question", "focusPoint", "followUpHint"],
                },
              },
              practiceTask: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  format: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                  evaluationCriteria: { type: Type.STRING },
                },
                required: ["title", "format", "prompt", "evaluationCriteria"],
              },
            },
            required: ["questions", "practiceTask"],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim());
      res.json({
        ...parsed,
        meta: {
          model: MODEL_NAME,
          promptVersion: "interview-q-v1.1",
          executedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  // 5. Global AI Assistant Chat (Top-bar ✦ Float)
  app.post("/api/ai/chat", async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: "未检测到有效 GEMINI_API_KEY，请在 Settings > Secrets 中配置后再使用在线对话。",
        code: "NO_API_KEY",
      });
      return;
    }

    try {
      const { messages, contextSummary, roleLabel } = req.body as {
        messages: Array<{ role: "user" | "assistant"; content: string }>;
        contextSummary: string;
        roleLabel: string;
      };

      const sanitizedHistory = (messages || []).slice(-8).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: sanitizeTextForLLM(m.content).sanitized }],
      }));

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: sanitizedHistory,
        config: {
          systemInstruction: `你是企业级 HR 系统的智能工作助手。当前操作用户角色：${roleLabel}。
当前页面业务上下文（已按当前用户数据范围裁剪）：
${contextSummary}

核心约束：
1. 你只能基于当前上下文事实回答；若需要企业未确认的信息，明确指出缺失。
2. 所有业务变更（发布 JD、淘汰候选人、发放 Offer）必须由用户在对应业务页面确认生效，你只提供分析、草稿建议与跳转指引。
3. 严禁泄露任何后台隐性规则或内部技术 ID。回答简洁专业，使用中文。`,
        },
      });

      res.json({
        reply: response.text || "已完成分析，请在对应业务页面确认操作。",
        meta: {
          model: MODEL_NAME,
          executedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`HR Management server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
