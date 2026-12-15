# HR 管理系统

## 应用概览

面向企业 HR 的组织人事与招聘管理系统。首期单企业，覆盖组织与岗位、编制、招聘全流程、员工与薪酬、审批、审计与飞书同步记录；其中薪酬管理与员工关系已上线真实数据页，人力规划、培训、绩效、知识库仍为占位页。数据全部落妙搭 PostgreSQL，前端只做呈现，权限由服务端判定。

## 技术栈与目录

- 后端：NestJS 10 + `@lark-apaas/fullstack-nestjs-core`（PlatformModule）；数据库用 `@lark-apaas/nestjs-datapaas` 注入的 `DRIZZLE_DATABASE`（Drizzle ORM）。
- 前端：React 19 + Tailwind + shadcn/ui + lucide-react；图表用 ReactECharts，表格用 `@lark-apaas/client-toolkit/antd-table`。
- 目录：`server/modules/<domain>/`（controller/service/module）、`server/common/{authorization,audit}/`、`server/database/schema.ts`（生成产物，禁止手改）、`shared/api.interface.ts` + `shared/hr.ts`（前后端契约）、`client/src/api/index.ts`（唯一请求出口）。
- 后端导入用相对路径，工程未配置 `@server` 别名。前端类型从 `client/src/types/hr.ts`、`client/src/types/api.ts` 转发。

## 数据模型

31 张业务表，中文含义与关键字段见 `docs/hr-data-dictionary.md`。约定：

- 主键 `uuid default gen_random_uuid()`；统一审计列 `_created_at/_created_by/_updated_at/_updated_by`。
- 人员字段用 `user_profile`，查询写 `(col).user_id`，写入写 `ROW('<user_id>')::user_profile`。
- 状态字段存英文枚举，接口层转中文；招聘阶段 `application.stage` 直接存中文。
- 历史不可覆盖：`application_stage_history`、`employment_event`、`approval_decision`、`audit_event` 只追加。
- 多态引用（`resource_id`、`subject_id`、`local_id`）由服务层校验，不建注册表。
- 文件只存 URL，本体用平台文件服务；禁止在库里存二进制。

## 权限模型

- 账号走平台内置用户系统，**禁止实现登录、注册、密码与会话**。角色成员分配由平台角色服务或 `lark-cli apps +role-member-add` 完成，应用内不提供授权入口。
- 角色走平台角色服务，固定 7 个：`hr_lead`、`hrbp`、`recruiter`、`ssc`、`hiring_manager`、`executive`、`sys_admin`。面试官/内推人/审批人是 `task_grant` 临时授权，不是角色。
- 判定顺序：登录态 → 角色 → 部门范围（`user_data_scope`，`null` 表示全企业）→ 任务授权（`task_grant`）→ 字段范围（`fieldAccess`）→ 审计。
- 服务端实现：`AuthorizationService.getEntitlements(userId)`、`assertDepartment`、`hasTaskGrant`。前端只消费 `GET /api/me/entitlements`，不自行判定权限，也不提供角色切换入口。
- 敏感字段：员工手机/邮箱/月薪、候选人手机/邮箱/期望薪资、Offer 薪资、简历正文。无权限时手机邮箱脱敏、薪资返回 `null`、简历正文返回空串。
- 所有写接口加 `@NeedLogin()`，并写 `audit_event`；敏感字段读取写 `action='field_read'`。

## 接口约定

- 契约以 `shared/api.interface.ts` 为准，路径统一 `/api/*`，响应 camelCase。
- 薪酬：`GET /api/compensation/overview` 一次返回带宽、员工当前薪酬与调薪申请；写操作走 `POST /api/salary-bands`、`POST /api/compensation-changes`、`POST /api/compensation-changes/:id/approve`（仅 `hr_lead`）。
- 员工关系：`GET /api/employee-relations/overview` 返回统计、合同到期提醒与任职事件；写操作走 `POST /api/employees/:id/contracts`、`POST /api/employees/:id/events`（`hr_lead`/`ssc`），办理转正/离职同步更新员工主档状态，调岗同步部门与岗位。
- 岗位来源：招聘需求审批通过后由 `server/modules/recruitment/job-provision.ts` 的 `provisionJobFromRequisition` 自动生成 1 条岗位（`requisition_id` 关联，按需求去重幂等），同步写入 v1 规则集并回填 `job.rule_set_id`；岗位页不再提供空白新建入口，AI 助手仍可新建岗位（无 `requisition_id`）。建岗失败只记日志不回滚审批，用 `POST /api/jobs/backfill-from-requisitions`（`hr_lead`/`recruiter`，幂等）补建历史已通过需求。
- 岗位状态：DB 值 `draft` = 待招聘（审批通过初始态）/ `open` 招聘中 / `paused` 暂停招聘 / `closed` 已完成，接口层转中文；不再有「待发布」。岗位列表卡片上的状态是**下拉框**（`RecruitmentCoreView`，值 `待招聘/招聘中/暂停招聘/已完成`），选中即调 `updateJobInDB` → `PATCH /api/jobs/:id` 写 `job.status`，不另设状态接口。
- 岗位归属：`candidate` 表没有 `job_id`，归属由 `application(candidate_id, job_id)` 表达，一个候选人可有多条申请。人才库「岗位归属操作」下拉初值取该候选人现有申请的 `jobId`（无申请显示「未归属岗位」），确认时走 `PATCH /api/applications/:id/job`（`ApplicationService.changeJob`：角色校验 + 原/新岗位部门范围校验、目标岗位 `closed` 拒绝「已删除或已完成」、终态申请拒绝、同候选人同岗位重复申请拒绝、同岗位幂等直接返回不写历史、写 `application_stage_history` 的 `reason='岗位变更：A → B'` 并审计 `application.job.change`）；无申请的候选人确认归属走 `POST /api/applications` 新建申请。`screening_record` 绑 `application_id` 不随换岗迁移，页面提示「建议重新发起筛选」；禁止只在前端 state 记归属。
- 岗位 JD 描述：`job.description` 是**唯一的描述字段**——原 `summary`（岗位概述）与 `responsibilities`（职责数组）两列已于 2026-12-10 合并进 `description` 并从表删除，不要再新增同义列或在前端拆成多个输入框。`composeJobDescription`（`job.service.ts`，已导出）只用于把 AI 草稿或 MCP 入参的概述+职责合成 `description` 文本；读取侧（岗位列表、纯文本 JD、AI 上下文、简历筛选、agent-tools）一律只读 `description`。`must_requirements`/`preferred_requirements`/`benefits` 仍作为独立列保留。
- 岗位基础字段：`job.experience_years` 存经验年限（文本，如「3-5 年」），接口字段 `experienceYears`，岗位表单展示为「经验年限」；原 `report_to`（汇报对象）已下线。
- 岗位隐性规则：`job_rule_set` 按岗位版本化保存（weights 五维 / mustItems / rules / confirmed_by）；创建岗位时按 `jobType` 六类模板（`server/modules/recruitment/job-type-template.ts`）自动生成 v1，`status=draft` 表示未经人工确认。删除岗位（`DELETE /api/jobs/:id`）仍是归档（`status=closed`，不物理删 job 行，避免申请/审批外键断裂），但同一次写入内必须**物理删除该岗位全部 `job_rule_set` 行**并把 `job.rule_set_id` 置空（`JobService.remove`），审计 `afterValue` 记 `removedRuleSetCount`；`job_rule_set` 不得残留与 `job` 表无对应关系的记录，新增删除/归档入口时同步处理。
- 权重口径：五维权重统一为百分数整数（0–100，前端可编辑），服务端计算时除以 100；读取规则集用 `normalizeWeights` 归一，兼容历史上 0–1 比例数据。
- JD 生成：`POST /api/ai/jd-chat` 返回 `{ reply, draft, draftSource }`，`draft.explicit` 为显性 JD、`draft.implicit` 为五维权重/Must 项/经验口径；结构化解析失败回落岗位类型模板（`draftSource=fallback`，前端不出确认卡）。HR 确认后岗位与规则集一次写入：`job_rule_set` 版本 +1、`status=active`、记录 `confirmed_by`，规则集写入失败只提示、不回滚已保存岗位。
- 简历渠道分类：`shared/hr.ts` 的 `CANDIDATE_SOURCES`（内推/BOSS直聘/猎聘/智联招聘/前程无忧/拉勾/脉脉/猎头推荐/官网投递/校园招聘/飞书导入/未标注）是唯一取值来源，`candidate.source` 保持 `varchar` 文本列存中文值，靠前端下拉约束；候选人录入弹窗与批量上传弹窗均提供下拉，批量导入未选时后端记「未标注」，`BatchImportResumesRequest.source` 透传。
- 简历解析状态与重新解析：`candidate.parse_status` 三态 `pending/parsed/verified`，接口层转「待解析/已解析/已核验」。`POST /api/candidates/:id/reparse`（单个）与 `POST /api/candidates/reparse-pending`（批量，单次上限 5 条）由 `CandidateService.reparseResumes` 处理：无正文时先调文档解析取正文，再调 `extractResumeBasics`，**只补空字段**、写回 `resume.raw_text/parse_result/parsed_at` 并置 `parsed`，写 `candidate.reparse` 审计；人才库页对「待解析」行提供「重新解析」按钮与顶部「补全待解析简历」入口。
- 抽取兜底：`extractResumeBasics` 的 prompt 明确要求纯 JSON 与各字段口径；AI 漏抽时用正则从原文补姓名（「姓名：」或首行）、手机（`1[3-9]\d{9}`）、邮箱、工作年限；`parseAiJson` 在 JSON 外有解释文字时会截取首个 `{...}` 再解析。
- 简历附件：`POST /api/candidates` 接受 `resumeFileUrl`（应用存储 `download_url`，可为 http(s) 或应用内相对路径 `/...`），后端写入 `resume.file_url` 并同步 `resume_file_name`；列表/详情仅在具备 `resumeText` 字段权限时返回 `resumeFileUrl`，且返回前统一用 `FileService.from(bucket).createSignedUrl(path, 3600)` 把 `/spark/...` 相对路径换成 1 小时签名链接（`CandidateService.signResumeFileUrl`，失败返回空并不阻断列表），否则前端无法打开原件。前端上传走 `dataloom.storage.from(getDefaultBucketId()).uploadFile()`，上传成功后调用 `POST /api/ai/parse-resume` 填充正文，解析失败只提示、不阻断入库；人才库列表对「有文件名但无链接」显示「附件无查看权限」，两者都无显示「未上传附件」。
- 简历多版本留存：`resume` 按 `candidate_id + version` 一个候选人保留多份（唯一索引 `uq_resume_candidate_version`），`candidate.resume_file_name` 只是冗余展示列，附件 URL 只在 `resume.file_url`。最新版本（`version` 最大）作为当前简历参与列表展示与 AI 筛选。`GET /api/candidates/:id/resumes` 返回 `{ items: [{ id, version, fileName, uploadedAt, parsed, fileUrl }] }`（按版本倒序，`fileUrl` 逐条签名，无 `resumeText` 字段权限时为 `null`）；`POST /api/candidates/:id/resumes` 追加新版本（`version = max+1`，同步 `candidate.resume_file_name` 与 `parse_status`，审计 `candidate.resume.append`，唯一索引冲突转 400）；重新解析只作用于最新版本，历史版本保留原解析结果；列表接口额外返回 `resumeVersionCount` 供人才库「共 N 版」入口，前端弹窗为 `client/src/components/recruitment/CandidateResumeVersionsDialog.tsx`（原生表格版本列表 + `ResumeUploadField` 上传新版本；不用 antd-table——它在弹窗容器内曾出现有数据却渲染空态）。
- 重复简历拦截：`CandidateService.findDuplicateResume` 在 resume 表层面查重，**正文相同（`btrim(raw_text)` 相等）即视为同一份简历**，跨候选人命中时 `POST /api/candidates` 返回 400「相同简历已存在于候选人「X」的档案，请勿重复建档」；正文为空时只在同一候选人下按文件名判重（避免「简历.pdf」这类通用文件名跨候选人误拦）。`POST /api/candidates/:id/resumes` 命中同候选人返回 400「该候选人第 N 版简历与本次内容相同」，命中他人同样 400。批量导入在手机/邮箱去重之后复用它，命中记 `duplicated` 而不是失败。新增写 resume 的入口必须调用该方法。
- 候选人主档字段呈现：人才库列表除解析状态外还展示 `candidate.status`（`active/inactive/archived` → 在库/停用/已归档）、`retention_until`（空显示「长期」）与 `duplicate_of_id`（接口额外批量反查 `duplicateOfName` 供页面显示「重复于 XXX」，列表和详情共用 `loadDuplicateNames`）；新增主档字段时同步 `CandidateRowShape`、两处 `candidateSelection()`（`candidate.service` / `application.service`）、`mapCandidateRow` 与表格列。
- AI 文档解析调用约定：`ai_document_parse`（插件 `@official-plugins/ai-doc-parser`）入参必须是 `{ resume_file: [文件URL] }`（数组，`formValue` 把它映射成内部 `fileUrl`），传 `{ fileUrl }` 会因必填项 `resume_file` 缺失直接 502；且插件只能读公网链接，应用存储的 `/spark/app/...` 相对路径访问会被重定向到登录页（插件报 `generate public url failed`）。`AiService.parseResumeFile` 统一先用 `FileService.from(bucket).createSignedUrl(path, 3600)` 转成 1 小时签名链接再交插件，调用方（单份录入、批量导入）传 `download_url` 原值即可，不要自己拼接域名。
- 批量导入简历：人才库页「批量上传简历」按钮（`client/src/components/recruitment/BatchResumeUploadDialog.tsx`）支持一次多选 PDF/Word（单份 ≤20MB、单次 ≤20 份）。前端逐文件上传应用存储（`getDefaultBucketId() ?? fetchUploadBucketId()`）后调 `POST /api/ai/parse-resume` 取正文（并发 3，失败不阻断），再按每批 5 份调 `POST /api/candidates/batch-import`（`hr_lead`/`recruiter`，`ResumeBatchService`）：入参 `files[{ fileName, fileUrl, resumeText }]` + 可选 `jobId`；后端用 `ai_text_generation` 抽取姓名/手机/邮箱/城市/公司/职位/年限/学历/院校/期望薪资后建档（抽取失败或正文为空时按文件名建档并在 `message` 提示），按 `phone_hash`/`email_hash` 去重命中返回 `duplicated` 不写库，传 `jobId` 时同时创建申请；返回逐条 `results` 与 created/duplicated/failed 汇总，前端完成后刷新候选人列表。
- 写接口引用部门、岗位等 uuid 外键时，必须先校验格式（`server/common/utils/uuid.ts` 的 `isUuid`）与记录存在性，非法值返回 400 中文提示，禁止让数据库 22P02 冒成 500。
- 写接口接收日期时，空串必须先归一为 `null` 再写入 `date` 列；必填日期先做格式校验返回 400，禁止让 PostgreSQL 无效日期输入冒成 500。
- 列表分页返回 `PageResult<T>`（items/total/page/pageSize）。
- 前端请求一律走 `client/src/api/index.ts` 的 `axiosForBackend`，禁止 `fetch`。
- 平台 axios 拦截器会把 **403 降级为正常响应返回**（`toolkit_axios_403_downgrade`），调用方拿到的是错误体而非异常，直接取字段会报成难定位的 TypeError。请求封装里的 `unwrap` 统一把 `status >= 400` 还原为异常并抛后端中文 message，新增请求封装必须走它，禁止直接 `response.data`。
- 无任何角色的账号（典型是外部飞书用户）不进入初始化向导：`App.tsx` 的 `NoRoleGate` 直接提示联系管理员授权，避免其填写后保存被服务端 403 拒绝。
- 审批：提交时存快照与 md5 哈希；申请人本身具备待审角色时升级到 `hr_lead`/`executive`，同时把申请人写入 `approval_task.assignee_user` 作为后备处理人，避免管理层无成员时审批卡死；内容变化由 `/api/approvals/:id/void` 作废旧审批。
- 审批实例由业务模块创建：`ApprovalService.createForSubject()` 幂等复用同 subject 的未作废实例，并回填 `requisition.approval_instance_id`；招聘需求在 `POST /api/requisitions` 内同步发起审批，快照（岗位、部门、编制、原因、申请人）以服务端数据为准，前端不参与生成。
- 审批决策幂等：`POST /api/approvals/:id/decision` 遇到已结束实例时，若本次决策与终态一致（approved/rejected 相同）直接返回当前实例，不重复写 `approval_decision`/`approval_task`/审计、不重复回写业务；与终态冲突才返回 400「已结束（已通过），无法再次处理」。前端 `handleApproval` 用 busy 集合对同一实例串行处理，防连点重复提交，失败后自动刷新列表。
- 历史 pending 需求补建审批：`POST /api/approvals/backfill-requisitions`（仅 `hr_lead`/`sys_admin`），幂等，返回 `{ created, skipped }`；补建记录无提交时姓名，申请人展示为空。
- 招聘需求审批通过联动：`writeBackSubject` 先回写 `approval_status`，再按需求生成岗位（见「岗位来源」）；驳回不生成岗位，同一需求重复通过不重复建岗。
- AI：统一走平台 AI 插件，实例为 `ai_text_generation`（action `textGenerate`，流式）、`ai_text_to_json`（action `textToJson`）、`ai_document_parse`（action `parseDocToMarkdown`）；结果写 `ai_execution`；简历筛选 Must 命中只置 `pending` 待复核，禁止自动终止申请。
- AI 面试题：`POST /api/ai/generate-questions`（`hr_lead`/`recruiter`）入参 `{ jobId, count }`，`jobId` 非 uuid 返回 400「请先选择应聘岗位」；岗位信息用显式列查询（`title/jobType/description/mustRequirements`），**禁止 `select()` 全字段**，避免岗位表结构调整把该接口打成 500；生成结果直接写 `question_bank`（`status=draft`）并记 `ai_execution`（`task_type='question_generate'`）。同类风险：AI 模块读岗位一律显式列（`ai.service.ts` 的 `AI_JOB_COLUMNS`、`screening.service.ts` 的 `ScreeningJobRow`）。
- 简历筛选：走 `ai_text_generation` 自定义 prompt 输出 JSON（`ai_text_to_json` 的 resume 任务只有固定五维，表达不了 Must 逐条判定）；五维按技能/经验/学历/作品绩效/行业打分，权重取 `job_rule_set`（缺失维度用岗位类型模板兜底并对齐到 100），加权阈值 `85/70/55` 对应高/中高/中；Must 项逐条输出 `hit/uncertain/evidence`，命中置 `pending_review` + `pending` 且风险点带简历原文依据，无依据项写入风险与缺失信息并标「待核实」；筛选记录的 `dimensions` 随记录返回。
- 面试动线：复核通过 = `reviewScreening(confirmed)` + 阶段推进到「面试中」并跳转面试页；排期（`POST /api/interviews`）成功后申请自动从待筛选/筛选中/待复核推进到「面试中」；面试评价结果为「通过」时推进到「待决策」。阶段推进只从上述前态触发，已是面试中/待决策的不重复写入历史。
- Offer：`POST /api/offers` 建单并发起审批；审批服务在 `writeBackSubject` 里回写业务单据——offer 批准置 `status=approved` 并把申请从非终态推进到「已录用」+ 写 `application_stage_history`（已录用/已终止/已撤回不重复推进）；驳回退回 `draft`。
- 办理入职：`POST /api/employees/onboard-from-offer`（`hr_lead`/`ssc`）以 `offerId` 为入口，要求 offer 已批准且 `onboarding_status != 'onboarded'`；姓名/部门/手机/邮箱/薪资缺省时取候选人、岗位与 Offer 值，工号按现有最大序号延续前缀自动分配（如 `XL0019`），复用 `createEmployee` 写员工主档 + 入职事件 + 当前薪酬，成功后回写 `offer.onboarding_status='onboarded'`；前端只在已录用且未入职的卡片上展示「办理入职」。
- 企业初始化向导只采集企业画像字段，所属部门不再由表单填写；完成/暂存向导不创建部门，部门后续在组织架构页手动新增，或由飞书组织架构同步写入。
- 员工档案编辑：`client/src/components/employee/EmployeeEditDialog.tsx`（员工详情抽屉「编辑」按钮，`hr_lead`/`ssc`/`sys_admin` 可见），维护姓名、部门、直属上级、平台账号、联系方式、学历、办公地点、月薪（仅 `hr_lead`，其余角色不展示）与工作经历附件；写库走 `PATCH /api/employees/:id`。
- 直属上级：`employee.manager_user` 存上级的平台 `userId`，接口入参是 `managerEmployeeId`（员工主键）；上级未绑定平台账号时返回 400 并提示先绑定，禁止把空值静默写入；读取时由 `user_profile` 反查上级姓名与员工 id（`loadManagers` 批量反查，避免 N+1）。
- 平台账号：`employee.user_profile` 是「员工 ↔ 妙搭账号」映射，角色权限（`sys_admin`/`hr_lead` 等）由平台角色服务分配在该账号上，与员工人事档案是两层；同一 `userId` 只能绑定一个员工，冲突返回 400；候选来自 `GET /api/employees/account-candidates`（必须注册在 `:id` 之前）。
- 工作经历附件：`employee.attachments` 存 `{ name, size, url, kind, uploadedAt }`，最多 10 个，仅接受 http(s) 链接，归一化在 `server/modules/employee/employee-attachments.ts`；候选人办理入职（`POST /api/employees/onboard-from-offer`）时把该候选人最新简历作为 `kind=简历` 的附件写入员工档案。列表与详情返回真实附件，不得写死空数组。

## 招聘流程与面试合并页

- 导航：招聘管理只有一个入口「招聘流程与面试」（page `rec_pipeline`）；`rec_interviews` 仅作为兼容别名由 `App.tsx` 重定向到同一页面，侧边栏不再展示独立入口。工作台待办、仪表盘待办、AI 筛选通过复核后的跳转统一指向 `rec_pipeline`。
- 结构：`client/src/components/recruitment/PipelineInterviewBoard.tsx`（阶段切分器 + 主 tab + 卡片/表格切换）、`ApplicationSquareCard.tsx`（单个应聘的正方形卡片，紧凑内边距 `p-4`）、`QuestionBankPanel.tsx`（企业题库列表）、`stages.ts`（`ALL_STAGES`）。弹窗（AI 出题、安排面试、面试评价、终止流程、办理入职）仍由 `RecruitmentCoreView` 承载并传入回调。
- 阶段切分器：`全部` + `ALL_STAGES` 8 个阶段（待筛选/筛选中/待复核/面试中/待决策/Offer中/已录用/已终止），每项带计数，选中即过滤卡片；`已撤回` 只出现在「全部」。
- 主 tab：`应聘卡片`（默认）、`面试安排`、`企业题库`。卡片按 `InterviewRecord.applicationId` 关联该应聘最近一场面试（`scheduledTime` 降序）。
- 卡片操作：查看评估（跳 AI 简历筛选并带选中应聘）、安排面试、填写评价、流转阶段下拉（「终止流程」走原因确认弹窗）；已录用卡片显示「办理入职」或「已入职」。
- 阶段边界：原「看板视图（按阶段分列）」不再保留，改由阶段切分器 + 正方形卡片网格承载；表格视图作为卡片 tab 内的次要视图保留。

## 设计规范

- 色彩：slate 中性色 + 白色卡片，页面底色 `#f3f6fb`；主色用于主按钮与选中态，状态色只用绿/琥珀/红三档。
- 间距档位：`4 / 8 / 12 / 16 / 24`（`gap-1/2/3/4/6`、`p-4/p-5/p-6`）；卡片内边距统一 `p-5`，页面内容区 `p-6`，并列元素用 `gap-4`。
- 字号层级：页面标题 `text-xl font-semibold`，区块标题 `text-base font-semibold`，正文 `text-sm`，辅助说明 `text-xs text-slate-500`。
- 卡片：白底、`border border-slate-200`、`rounded-xl`、不叠阴影；禁止卡片嵌套卡片。
- 列表：表头 `text-xs text-slate-500`，行高 `py-3`；空态统一文案 + 说明，禁止空白页。
- 交互：写操作后刷新对应列表；失败用 toast 展示服务端错误文案；加载中显示骨架或 loading 态。
- 岗位输入卡片：`client/src/components/recruitment/JobDraftCard.tsx` 采用与招聘平台一致的两段式纵向表单（序号标题「1 职位基本信息」「2 职位要求」+ 副说明）；每行左侧 88px 灰色右对齐标签、右侧控件，控件 `h-10` + `rounded-md` + `border-slate-300`，聚焦 `border-[#2E6CF6]` + `ring-blue-100`；招聘类型为 chip 组（社招全职/应届校园招聘/实习生招聘/兼职招聘/外包，值分别对应 `全职/校园/实习/兼职/外包`），选中态 `border-[#2E6CF6] bg-[#EAF1FF] text-[#2E6CF6]`；职位描述为单个大 textarea（绑定 `job.description`，已合并简介/职责/任职要求/福利），底部左侧「AI 帮写」（滚动到右列 AI 助手）与右侧字数统计（上限 5000）；卡片底部右对齐主按钮「保存修改」，AI 草稿时额外提供描边「确认发布」。
- 薪资范围：`SalaryRangeInput`（`client/src/components/recruitment/SalaryRangeInput.tsx`）三格输入（月薪下限 K / 月薪上限 K / 年薪月份月），存储仍为 `job.salary_range` 单字符串，由组件解析回填与拼装（`15-30K·14薪`，无月份时 `15-30K`）；无薪资字段权限时退化为只读掩码单框。
- 必须项（简历门槛）：岗位卡片「必须项」行绑定 `job.mustRequirements`（textarea，每行一条，提示文案为「简历门槛」）；筛选时由 `server/modules/ai/must-items.ts` 的 `mergeMustItems` 与 `job_rule_set.mustItems` 合并去重（上限 8 条）进入 AI 逐条判定清单，命中即置待复核。对外展示的「公司简介」（`job.companyIntro`）不再在岗位卡片编辑，字段与 JD 导出保持不变。
- 部门多选：岗位编辑的「所属部门」用 `client/src/components/recruitment/DepartmentMultiSelect.tsx`（输入名称/编码过滤 + 下拉多选 + 已选标签可移除），下拉项只展示部门名称、编码仅用于搜索；允许删空，保存时校验至少一项并提示「请先选择所属部门」，第一项作为岗位主部门写 `departmentId`；部门下拉选项只取 `parentId !== null` 的启用部门。
- 筛选联动：工作台候选人队列的筛选态放全局 `screeningFilter`（`all` / `待复核` / `待筛选` / `高匹配`），仪表盘待办、通知栏、工作台与看板的待复核入口点击后统一置为「待复核」再跳转；队列 tab 显示各项真实计数。候选人看板列内按 `latestAnalysis.weightedScore` 降序，无分数排最后。

## Aily 智能体接入

- 原则：不建对话记录表，多轮上下文交给 Aily session 承载；只保留 `ai_action` 一张极简写入动作表做幂等与审计。
- `ai_action`：`agent_chat_id` 唯一索引（幂等键）、`session_id`、`job_id`、`action_type`、`payload`(jsonb)、`status`(`proposed/confirmed/rejected/executed`)、`operator`、`executed_at` + 审计列。
- `POST /api/ai/aily-chat`（`@NeedLogin`，`hr_lead`/`recruiter`/`hrbp`）：入参 `sessionId?`/`message`/`jobId?`；Aily 配置齐全时经 `AilyClientService`（建 session → runs → 轮询 agent_chat）返回 `{ reply, draft, sessionId, source: 'aily' }`；未配置或调用失败回落 `jdChat`，返回 `source: 'fallback'`，不报错白屏。`POST /api/ai/jd-chat` 保留为降级路径。
- 流式：平台网关不支持 SSE，服务端一次性返回，前端打字机渲染（`streamed: false`）。
- Aily 真实 API（已验证）：建会话 `POST /open-apis/aily/v1/agents/{agent_id}/sessions`（`data.session_id`）；发消息 `POST .../agents/{agent_id}/chats`，body `{ session_id, user_message: { content: [{ type: "text", text }] }, stream: false }`，返回 `data.agent_chat_id` + `data.session_id`；查结果 `GET .../agents/{agent_id}/chats/{agent_chat_id}`，`data.status`（`Running`/`Completed`/`Failed`）与 `data.content[{ type: "text", text }]`。旧路径 `/sessions/{sid}/runs`、`/agent_chats/*` 均 404，禁止再使用。
- 上下文注入：调用 Aily 前把企业画像与当前岗位拼成 `【当前上下文】` 前缀（`composeAilyMessage`），否则智能体不知道用户说的是哪个岗位；`buildJdDraft` 的 `message` 仍用原始诉求。引用字段（`composeJobContextLine`）：企业名称/行业/规模/地点 + 岗位标题/类型/地点/经验年限/薪资/招聘人数/现有职责/简历门槛（必须项）/现有 JD 正文（截断 1200 字），最后一行引导语「如用户在讨论岗位 JD、招聘要求或筛选标准，请围绕该岗位作答」。
- AI 帮写按钮：`JobDraftCard` 左下角「AI 帮写」由 `RecruitmentCoreView.handleAiHelp` 处理——滚动到右侧助手并递增 `aiHelpRequest`；`JDChatAssistant` 用 effect + ref 去重后直接把 `buildAiHelpPrompt(jobDraft)`（`client/src/components/recruitment/ai-help-prompt.ts`，含表单当前未保存值：名称/类型/部门/地点/经验/薪资/人数/职责/必须项/现有正文 1500 字 + 输出要求）交给 `sendMessage` 走 `POST /api/ai/aily-chat`，不再只做定位。
- Aily 轮询上限 `POLL_MAX_ATTEMPTS=25`（约 25 秒）：智能体长时间停在 `Running` 时不再挂 60 秒，超时即回落 `jdChat`，返回 `source: 'fallback'`。
- 草稿判据：`draft.explicit.title` 与 `responsibilities` 都空时不返回 `draft`（闲聊不出确认卡）；权重缺失维度用岗位类型模板补齐后再对齐到 100，避免只剩四维。
- `GET /api/agent-tools/jobs/:id/context`（只读：岗位、企业画像、现有 JD、现有规则集）与 `POST /api/agent-tools/jobs/write`：服务间令牌鉴权（`x-agent-tool-token` 与 `AGENT_TOOLS_TOKEN` 常量时间比较），不接受用户登录态；`server/main.ts` 为 `/api/agent-tools/*` 注入系统身份头走 `service_role`，因此读取部门等关联数据不需要用户角色。
- write 按 `agent_chat_id` 幂等：重复请求直接返回已写入的 `jobId`/`ruleSetId` 且 `duplicated=true`；内部复用 `JobService.agentWrite`（写岗位 + 规则集版本），审计 `module='agent_tools'`。`jobId` 为空时新建岗位，非空时更新岗位。
- 环境变量：`AILY_AGENT_ID`、`AILY_APP_ID`、`AILY_APP_SECRET`（回退 `LARK_APP_ID`/`LARK_APP_SECRET`）、`AILY_OPEN_BASE_URL`（默认 `https://open.feishu.cn`）、`AGENT_TOOLS_TOKEN`；未配置令牌时 agent-tools 返回 503。
- 本地密钥注入：沙箱 dev 进程读不到平台注入的环境变量，`dev:server` 启动时自动 source 根目录 `.env.local`（已加入 `.gitignore`，禁止提交）；`AILY_APP_SECRET`、`AGENT_TOOLS_TOKEN` 等密钥一律只写在该文件或平台环境变量里，禁止写回 `package.json` 或任何入库文件。发布态由平台按环境注入。
- 前端：`JDChatAssistant` 调 `ailyChat`，`sessionId` 存 localStorage（`hr-jd-aily-session:<jobId|new>`）以便刷新续聊，新对话清空；`source='fallback'` 显示提示条；写库仍只由确认卡触发（`saveJobToDB` → 建/改岗位 + 规则集），Aily 的写入意图不直接落库。

## MCP 工具层

- 平台内置 MCP Server（`@lark-apaas/nestjs-mcp`，随 `PlatformModule` 自动启用），端点 `POST /__innerapi__/mcp`；工具用 `@McpTools({ prefix })` + `@McpTool()` 定义，放在 `server/mcp/tools/*.tools.ts`，注册为所属业务模块的 provider（`HrProfileMcpTools` → `OrgModule`，`HrRecruitmentMcpTools` → `RecruitmentModule`）。
- 工具集（4 个）：`hr_profile_get` 企业画像当前版本；`hr_requisition_get` 按编号查已审批且人才画像已确认的需求；`hr_job_draft_create` 建岗位草稿（`status=draft`、`aiContentStatus=ai_draft`、写入完整 `jd_markdown`）；`hr_job_rule_set_draft_create` 建筛选规则集草稿（`status=draft`）。
- 写工具只产草稿，入参不提供发布开关；业务逻辑在 `server/modules/recruitment/recruitment-draft.service.ts`，权限复用 `AuthorizationService`（`hr_lead`/`recruiter` + 部门范围），并写 `audit_event`。
- 工具异常统一用 `McpToolError` 返回中文原因（`server/mcp/tools/tool-error.ts`），不把 Nest 异常冒成通用失败。
- 客户端业务说明在 `server/mcp/skills/hr-job-draft/SKILL.md`，作为 MCP Prompt 暴露。
- 外部客户端接入需平台侧该应用的 MCP 服务已开启；未开启时取连接信息返回 `40906 app MCP is not enabled`，应用侧无需也不能绕过。

## 飞书组织架构同步

- 模块：`server/modules/integration/feishu-org/`（`IntegrationModule`）。部门以数据库为唯一主数据，飞书同步只是写入通道之一；`department.owner_policy` 标记来源（`internal_owner` 本地手工 / `external_owner` 飞书）。`DepartmentService.create/update` 对 `hr_lead`/`sys_admin` 开放，手工新增写 `internal_owner`，保留编码唯一校验、上级部门 uuid 与环检测（不能是自己或子孙）、`path` 级联重算，写操作写 `audit_event`。
- 客户端：`FeishuTokenService` 取 tenant_access_token（按 `expire` 提前 5 分钟刷新，内存缓存）；`FeishuClientService` 用 `open_department_id` / `open_id` 体系递归拉子部门（`contact/v3/departments/:id/children`，page_size≤50）与部门直属成员（`contact/v3/users/find_by_department`），频控 99991400 指数退避（1s/2s/4s+抖动，最多 3 次），token 失效（99991663）清缓存重取一次。
- 权限最小化：只申请 `contact:department.base:readonly`、`contact:department.organize:readonly`、`contact:user.base:readonly`、`contact:user.employee:readonly`、`contact:user.department:readonly`（见 `feishu-scopes.ts`）；还需在后台配置通讯录权限范围并由管理员审核。
- 映射：每个部门/成员在 `integration_record` 写 `provider='feishu'`、`entity_type='department'|'user'`、`direction='inbound'`、`external_id`=飞书 ID、`local_id`=本地 uuid；每批次写 `kind='sync_batch'`，`counts` 含 added/updated/deactivated/failed/total，`result`/`error_summary`/`started_at`/`completed_at` 齐全。
- 字段映射：`department.code`=open_department_id；`parent_id` 按映射回溯（父先子后拓扑排序，父记录晚到也能对齐）；`path` 整树同步后按 `parentPath/code` 重建；`leader_user` 用 `AuthNPaasService.getBatchMiaodaUserIdsByOpenIds` 转妙搭 userId；飞书有效/停用映射 `status=active|inactive`。
- 删除策略：飞书侧删除的部门只置 `status='inactive'`，**禁止物理删除**，保护招聘需求、员工、审批引用。
- 映射唯一存储：`integration_record` 是部门/成员映射与批次记录的唯一去处（`kind='entity_mapping'` / `kind='sync_batch'`），`feishu_sync_state` 只承担连接状态机与游标，不存映射。
- 成员同步：`FeishuMemberSyncService` 把飞书成员写成 `employee` 最小档案——姓名、`department_id`（映射后的本地 uuid）、`status`（在职 `regular` / 离职退出 `left`）、`source='feishu_sync'`、`user_profile`（open_id→妙搭 userId）；**手机/邮箱/薪酬一律不取不存**（保持列默认值）；工号前缀 `FS` + 4 位序号，不与 HR 手工工号冲突；离职/退出和飞书侧消失的成员只置 `left`，不物理删除。
- 负责人：`leader_user` 必须经 open_id→妙搭 userId 解析后写入，解析不到时置空并计入批次 `failed` + `error_summary` 告警，**禁止把裸 open_id 写进 `department.leader_user`**。
- headcount：按「该部门直属在职成员数」回填（**不含子部门**），每次同步重算覆盖。
- 首次同步安全闸：检测到本地独有部门或字段变更时，先写 `feishu_sync_confirmation`（diff + 本地部门快照），返回差异清单且**不改任何部门**；`confirm` 请求体 `localOnlyAction` 决定本地独有部门处理——`keep`（默认，保留）或 `deactivate`（置停用），快照可通过 `GET .../confirmations/:id/snapshot` 下载留档。
- 接口（全部仅 `sys_admin`，写操作 `@NeedLogin` + `audit_event`）：`GET /api/integration/feishu-org/status|scopes|batches|confirmations|confirmations/latest|confirmations/:id/snapshot`、`POST .../connect|token-check|sync/full|sync/delta|confirmations/:id/confirm|confirmations/:id/reject`。
- 增量：当前运行时**不支持接收飞书事件回调**（平台边界，不要写 webhook/WSClient），增量用轮询差分实现（同一 `planDepartmentSync`，幂等，只看有变化的部门）。
- 定时：生产以妙搭平台 automation 触发（`@Automation` + `@BindTrigger`，入口为平台内置 `POST /__innerapi__/automation/invoke`，由 `PlatformModule` 自动挂载），平台侧两个触发器 `feishu_org_delta_sync` 与 `feishu_org_full_sync` 都固定 `*/30 * * * *` 唤起（不随后台设置变动），是否真正执行由入口读策略判断；应用内 `@nestjs/schedule` 仅为本地调试兜底，**默认关闭**，只有显式 `FEISHU_SYNC_LOCAL_CRON=on` 才启用。平台两个触发器创建后保持未激活，启用时机由管理员在通讯录范围放开、应用发布、首次同步确认替换全部完成后统一决定。
- 同步策略（管理后台可配置）：复用现有 `system_policy`（`kind='feishu_sync_strategy'`、`code='default'`，**不新建表**）持久化——`autoSyncEnabled` 写 `enabled` 列，`payload={ deltaIntervalMinutes, fullSyncTime }`；接口 `GET/PUT /api/integration/feishu-org/strategy`（仅 `sys_admin`，保存写 `audit_event`）。
- 到点判定（`feishu-sync-schedule.ts` 纯函数）：全量按 Asia/Shanghai 当日计划时刻已过且当日尚未成功；差分按距上次成功同步（全量/差分取较晚）满一个档位（30/60/120 分钟），从未同步视为到点。关开关或未到点都落 `result='skipped'` 批次且不报错；**手动同步不受自动开关影响**。下次自动同步时间由同一函数计算，`GET .../status` 一并返回，保证状态卡与设置页口径一致。
- 无人值守执行：平台触发没有登录态，`server/main.ts` 在 Nest 路由前为 automation 端点补 `x-larkgw-suda-webuser` 系统身份头（平台 `UserContextMiddleware` 只认该头），使数据库连接使用 `service_role`；否则写入被 RLS 拒绝（42501）。任务白名单与实例校验在 `feishu-automation-guard.ts`（生产要求 `instanceID`；配置 `FEISHU_SYNC_AUTOMATION_TOKEN` 时校验任务参数里的 token）。
- 任务编排：`FeishuSyncRunnerService` 统一负责跨实例重叠判定（`integration_record` 中 30 分钟内的 `running` 批次）、状态守卫（未连接、首次全量未完成时 delta 跳过）、连续失败计数（`feishu_sync_state.consecutive_failures`，成功清零）。被跳过的任务也落批次（`result='skipped'`）。
- 非交互态安全闸：`actorUserId=null` 时首次同步只生成/刷新 `feishu_sync_confirmation`，返回 `confirmation_required`，**绝不自动应用替换**；平台任务详见 `feishu-sync-automation.ts`。
- 批次可观测：`integration_record.trigger_source` 记录 `manual`/`cron`，`GET /api/integration/feishu-org/batches` 原样返回，前端状态卡展示触发来源与「已跳过」结果。
- 测试：`npx vitest run server/modules/integration`（纯函数覆盖树重建/path/乱序/停用/幂等/续跑/映射回溯，错误层覆盖频控退避与权限码）；**单测不得请求真实租户**。

## 集成应用参数配置

- 系统集成页（page `integration`）的「集成应用参数」面板 `client/src/components/integration/IntegrationAppConfigPanel.tsx` 维护 8 项凭证：`LARK_APP_ID`/`LARK_APP_SECRET`、`AILY_AGENT_ID`/`AILY_APP_ID`/`AILY_APP_SECRET`/`AILY_OPEN_BASE_URL`、`AGENT_TOOLS_TOKEN`、`FEISHU_SYNC_AUTOMATION_TOKEN`。
- 存储复用 `system_policy`（`kind='integration_config'`、`code='default'`，payload 为 key→值），不新建表；接口 `GET/PUT /api/integration/config` 仅 `sys_admin`，保存写 `audit_event`（`integration.config.update`，只记键名不记值）。
- `IntegrationConfigService` 在 `onModuleInit` 与每次保存后把库内配置写回 `process.env`，飞书 / Aily / agent-tools 等既有消费方继续读环境变量，不需逐个改造；清除某项时按启动时的 env 快照恢复，实现「回退环境变量」。
- 前端只回显掩码（secret 类字段），App ID 与域名明文显示；表单用项目原生 `input` + Tailwind，本项目未安装 shadcn/ui 与 react-hook-form，不要引入 RHF/zod 表单库。

## 飞书同步前端

- 前端接口统一在 `client/src/api/index.ts`：`fetchFeishuSyncStatus / fetchFeishuScopes / connectFeishuOrg / runFeishuFullSync / runFeishuDeltaSync / fetchFeishuBatches / fetchFeishuConfirmations / fetchLatestFeishuConfirmation / confirmFeishuSync / rejectFeishuSync / downloadFeishuConfirmationSnapshot`；全部仅 `sys_admin` 可用，非管理员只读展示。
- 角色缺口：`sys_admin` 没有成员时，所有 `feishu-org` 接口对任何账号都返回 403。`FeishuSyncStatusCard`、`FeishuSyncStrategyPanel`、`FeishuOrgConnectStep` 在 entitlements 未就绪或 `roles` 不含 `sys_admin` 时**不发起任何请求**，只显示「飞书组织架构同步仅系统管理员可查看」，禁止把 403 渲染成红色错误横幅。
- 初始化向导：只采集企业画像，**不含部门录入与飞书连接区块**（原先内嵌的 `FeishuOrgConnectStep` 已移除）；飞书组织架构连接与同步入口只在系统设置页「组织架构同步」分区；向导完成不传任何部门数据。
- 系统设置：`FeishuSyncStatusCard` 与 `FeishuSyncStrategyPanel` 同处 `settings` 页「组织架构同步」分区；分区状态由 `useHRStore().settingsSection` / `openSettingsSection()` 承载，供其他页面跳转定位。
- 组织架构页：`OrgAndPeopleView` 是正常组织结构界面——递归多级部门树（可展开收起、按 `code` 排序、任意层级缩进），`hr_lead`/`sys_admin` 可新增与编辑部门（名称、编码、上级部门、负责人、编制、职责）；页面数据只看数据库，飞书连接状态不参与任何判断，只在标题区保留一个「飞书同步」入口跳转 `settings` 页 `sync_strategy` 分区。部门 `ownerPolicy=external_owner` 显示「飞书」徽标。
- 空态：`departments.length === 0` 时展示「暂无部门」并提供「手动新增部门」「飞书同步」两个入口（按角色显隐）；员工档案空态为「暂无员工」。飞书连接状态不影响数据展示。员工档案展示姓名、工号、主部门、手机、邮箱、月薪、在职状态；无字段权限时手机/邮箱由服务端返回掩码、月薪返回 `null` 并展示「无权限」，查看明文写 `field_read` 审计。
- 部门选择器：`departments` 为空时全部下拉禁用并提示「暂无部门，请先在组织架构页新增或从飞书同步」（`RecruitmentCoreView`、`OnboardFromOfferModal`、`CompensationBandDialog`、`EmployeeEventDialog`、`IntegrationAndSettingsView`），禁止自由输入部门。
- 角色显隐：前端用 `useEntitlements()` 的 `roles` 判定 `sys_admin`，不作为权限边界（后端 `requireAdmin` 才是）；接口报错原样展示后端中文 message。
- 组件测试：`client/**/*.spec.tsx`（vitest + jsdom，文件首行 `// @vitest-environment jsdom`），覆盖状态卡计数/角色显隐、向导权限清单与差异确认；`vitest.config.ts` 的 include 已同时收录 server 与 client。

## 命令

- `npm run dev`：启动前后端。
- `npm run gen:db-schema`：DDL 变更后重新生成 `server/database/schema.ts`。
- 数据库变更只用 `lark-cli apps +db-execute`；禁止应用内 DDL。

## GitHub 镜像

- 平台主仓库仍是 `miaoda-git.feishu.cn` 的 `sprint/default`；GitHub 仓库 `zfdf4690-svg/HR-Management` 只是**单向镜像**，供 VS Code 阅读、本地运行与 PR 审阅。GitHub 侧的提交不会自动回流，需要回流时在沙箱 `git fetch github` 后合并，并确认平台构建产物仍由妙搭生成。
- 通道：`bash scripts/mirror-github.sh`（幂等，tree 未变则跳过）。脚本取当前 `HEAD` 的 tree 生成一条线性快照提交（父提交为 `refs/mirror/last`），推送到 GitHub `main`；镜像不含 `.env.local`、`.spark/`、`data/`、`node_modules`、`dist`。
- 凭据：`GITHUB_TOKEN`（fine-grained PAT，仅该仓库 Contents 读写）只存在 `.env.local`，该文件已忽略且从未入库；令牌泄漏时在 GitHub 撤销并重新生成。禁止把令牌写进任何入库文件或脚本参数。
