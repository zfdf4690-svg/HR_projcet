import React, { useState } from "react";
import {
  CheckCircle2,
  Link2,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
} from "lucide-react";
import { useHRStore } from "../context/HRStoreContext";
import { ROLE_META } from "../data/seedData";
import { RoleId } from "../types/hr";

export function IntegrationView() {
  const {
    enterprise,
    feishuLogs,
    aiHealth,
    triggerFeishuSync,
    retryFeishuSync,
  } = useHRStore();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">系统集成（飞书与模型网关）</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          首期实现飞书组织与员工单向同步及字段级主责策略；大模型统一经服务端受控网关调用
        </p>
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                <Link2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">飞书开放平台 OAuth 集成</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {enterprise.feishuConnected
                    ? "已授权 · 部门/员工/汇报关系单向同步（飞书 → HR）"
                    : "未连接"}
                </div>
              </div>
            </div>
            <button
              onClick={() => triggerFeishuSync("手动同步")}
              className="px-3.5 py-2 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5 shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" /> 立即同步
            </button>
          </div>

          <div className="border-t border-slate-100 pt-3 text-xs space-y-1.5 text-slate-600">
            <div className="font-semibold text-slate-800">字段级主责规则（禁止无规则互相覆盖）：</div>
            <div>· 部门树、联系手机、工作邮箱、直属汇报线：以飞书为准</div>
            <div>· 入职日期、合同附件、职级体系、薪酬带宽：以 HR 系统为准</div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">AI 模型服务网关</div>
                <div className="text-xs text-slate-500 mt-0.5 font-mono-num">
                  模型：{aiHealth.model} · 出站前自动执行 PII 脱敏
                </div>
              </div>
            </div>
            <span
              className={`text-xs font-medium ${
                aiHealth.aiConfigured ? "text-emerald-600" : "text-amber-600"
              }`}
            >
              {aiHealth.aiConfigured ? "服务端已就绪" : "待配置服务密钥"}
            </span>
          </div>

          <div className="border-t border-slate-100 pt-3 text-xs space-y-1.5 text-slate-600">
            <div>· 所有模型调用均通过后端受控接口执行，前端不接触任何密钥。</div>
            <div>· 调用前自动脱敏身份证号、银行卡号、手机号与邮箱，且严禁传入性别/民族等敏感属性。</div>
          </div>
        </div>
      </div>

      {/* Feishu Sync Logs */}
      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">飞书同步批次日志</h2>
          <span className="text-xs text-slate-400">支持幂等重试与冲突追踪</span>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
              <th className="py-3 px-4">批次号</th>
              <th className="py-3 px-4">触发方式</th>
              <th className="py-3 px-4">同步范围</th>
              <th className="py-3 px-4 text-right">同步数 / 冲突</th>
              <th className="py-3 px-4">状态</th>
              <th className="py-3 px-4">执行时间 / 操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[13px]">
            {feishuLogs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50/70">
                <td className="py-3 px-4 font-mono-num text-xs text-slate-700">{log.batchNo}</td>
                <td className="py-3 px-4 text-xs text-slate-600">{log.triggerType}</td>
                <td className="py-3 px-4 text-xs text-slate-700">
                  <div>{log.scope}</div>
                  {log.errorReason && (
                    <div className="text-rose-600 mt-0.5">{log.errorReason}</div>
                  )}
                </td>
                <td className="py-3 px-4 text-right font-mono-num text-xs">
                  {log.syncedCount} / {log.conflictCount}
                </td>
                <td className="py-3 px-4 text-xs font-medium">
                  <span
                    className={
                      log.status === "已完成"
                        ? "text-emerald-600"
                        : log.status === "部分冲突"
                          ? "text-amber-600"
                          : "text-rose-600"
                    }
                  >
                    {log.status}
                  </span>
                </td>
                <td className="py-3 px-4 text-xs font-mono-num text-slate-500">
                  <div className="flex items-center gap-2">
                    <span>{log.executedAt}</span>
                    {log.status !== "已完成" && (
                      <button
                        onClick={() => retryFeishuSync(log.id)}
                        className="text-blue-600 hover:underline font-sans"
                      >
                        重试
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SystemSettingsView() {
  const {
    enterprise,
    templates,
    skillExecutions,
    auditLogs,
    terminationReasons,
    resumeRetentionMonths,
    confirmEnterpriseField,
    updateEnterpriseFieldValue,
    launchInitializationWizard,
    updateTemplateWeights,
    updateRetentionMonths,
    resetDemoData,
  } = useHRStore();

  const [section, setSection] = useState<
    "enterprise" | "rbac" | "ai_config" | "recruit_config" | "audit"
  >("enterprise");
  const [auditFilter, setAuditFilter] = useState("");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">系统设置</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            企业信息与画像版本、三层权限矩阵、AI 配置资产与全站审计日志中心
          </p>
        </div>
        <button
          onClick={resetDemoData}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> 恢复初始演示数据
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Settings Nav */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200/80 p-2 space-y-1 text-xs">
          {(
            [
              ["enterprise", "企业信息与画像"],
              ["rbac", "用户与三层权限"],
              ["ai_config", "AI 配置与任务日志"],
              ["recruit_config", "招聘配置与合规策略"],
              ["audit", "全站审计日志"],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => setSection(k)}
              className={`w-full text-left px-3 py-2.5 rounded-lg font-medium transition-colors ${
                section === k
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-9 bg-white rounded-xl border border-slate-200/80 p-6 space-y-5">
          {section === "enterprise" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    企业信息与业务画像（{enterprise.currentVersion}）
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    初始化向导提交后在此长期维护并保留历史版本，AI 招聘严格读取已确认字段
                  </p>
                </div>
                <button
                  onClick={launchInitializationWizard}
                  className="px-3.5 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-medium"
                >
                  重演首次初始化向导
                </button>
              </div>

              <div className="space-y-3">
                {enterprise.fields.map((f) => (
                  <div
                    key={f.key}
                    className="p-4 rounded-xl border border-slate-200/80 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{f.label}</span>
                      <div className="flex items-center gap-3">
                        <span className={f.status === "confirmed" ? "text-emerald-600 font-medium" : "text-amber-600 font-medium"}>
                          {f.status === "confirmed" ? "已确认生效" : "待确认"}
                        </span>
                        {f.status !== "confirmed" && (
                          <button
                            onClick={() => confirmEnterpriseField(f.key)}
                            className="px-2.5 py-1 rounded bg-[#2E6CF6] text-white font-medium"
                          >
                            确认生效
                          </button>
                        )}
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={f.value}
                      onChange={(e) => updateEnterpriseFieldValue(f.key, e.target.value, "manual")}
                      className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                ))}
              </div>

              {(enterprise.recruitingChannels?.length || enterprise.customSchemaFields?.length) ? (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3 text-xs">
                  {enterprise.recruitingChannels && enterprise.recruitingChannels.length > 0 && (
                    <div>
                      <div className="font-semibold text-slate-800 mb-1">
                        已启用的招聘渠道（{enterprise.recruitingChannels.length}）
                      </div>
                      <div className="text-slate-600 leading-relaxed">
                        {enterprise.recruitingChannels.join(" · ")}
                      </div>
                    </div>
                  )}
                  {enterprise.customSchemaFields && enterprise.customSchemaFields.length > 0 && (
                    <div className="border-t border-slate-200/70 pt-2.5">
                      <div className="font-semibold text-slate-800 mb-1">
                        已定制扩展字段 / 看板项（{enterprise.customSchemaFields.length}）
                      </div>
                      <div className="text-slate-600 leading-relaxed">
                        {enterprise.customSchemaFields.join(" · ")}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </>
          )}

          {section === "rbac" && (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">默认角色三层权限矩阵</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  入口菜单权限 + 数据范围隔离 + 敏感字段权限（支持在右上角头像切换角色实时验证）
                </p>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {(Object.keys(ROLE_META) as RoleId[]).map((rk) => {
                  const rm = ROLE_META[rk];
                  return (
                    <div key={rk} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                      <div className="space-y-1">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-blue-600" />
                          {rm.label}（示例账号：{rm.userName}）
                        </div>
                        <div className="text-slate-500">{rm.description}</div>
                      </div>
                      <div className="flex items-center gap-4 font-mono-num text-slate-600">
                        <span>数据范围：{rm.departmentScope ? "仅授权部门" : "全公司"}</span>
                        <span>薪资明文：{rm.canViewSalary ? "允许" : "脱敏"}</span>
                        <span>联系明文：{rm.canViewContact ? "允许" : "脱敏"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {section === "ai_config" && (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">AI 配置资产与 SkillExecution 执行台账</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  版本化管理 6 类岗位模板默认权重（修改生成新版本），C 层行业参考仅作提示参考，不自动写入默认提示词
                </p>
              </div>

              <div className="space-y-2.5">
                {templates.map((t) => (
                  <div key={t.type} className="p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {t.type} <span className="font-mono-num text-slate-400 ml-1">({t.version})</span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        实操形式：{t.practiceFormat}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 font-mono-num text-slate-700">
                      <span>
                        权重：{t.defaultWeights.skill}/{t.defaultWeights.experience}/
                        {t.defaultWeights.education}/{t.defaultWeights.portfolioPerformance}/
                        {t.defaultWeights.industry}
                      </span>
                      <button
                        onClick={() => updateTemplateWeights(t.type, { ...t.defaultWeights })}
                        className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 font-sans"
                      >
                        发布新版
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <div className="text-xs font-semibold text-slate-800 mb-2">最近 AI 任务执行记录（SkillExecution）</div>
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                  {skillExecutions.slice(0, 8).map((se) => (
                    <div key={se.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <span className="font-medium text-slate-900">{se.taskType}</span>
                        <span className="text-slate-500 ml-2">{se.targetName}</span>
                      </div>
                      <div className="flex items-center gap-3 font-mono-num text-slate-500 shrink-0">
                        <span>{se.model}</span>
                        <span>{se.promptVersion}</span>
                        <span className={se.status === "已失败" ? "text-rose-600" : se.status === "等待人工确认" ? "text-amber-600" : "text-emerald-600"}>
                          {se.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {section === "recruit_config" && (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">招聘配置与数据合规策略</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  配置标准终止原因码与候选人简历保存期限（PRD V1.1 合规要求）
                </p>
              </div>
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-semibold text-slate-800">标准终止原因码（强制枚举）</div>
                  <div className="flex flex-wrap gap-2 text-slate-700">
                    {terminationReasons.map((r) => (
                      <span key={r} className="px-2.5 py-1 bg-white border border-slate-200 rounded-md">
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-800">候选人简历保存期限</div>
                    <div className="text-slate-500 mt-0.5">到期自动提示归档或匿名化清理</div>
                  </div>
                  <select
                    value={resumeRetentionMonths}
                    onChange={(e) => updateRetentionMonths(Number(e.target.value))}
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white font-mono-num"
                  >
                    <option value={12}>12 个月</option>
                    <option value={18}>18 个月</option>
                    <option value={24}>24 个月</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {section === "audit" && (
            <>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">全站操作与脱敏访问审计日志</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    记录敏感明文查看、状态流转、AI 复核与系统配置变更
                  </p>
                </div>
                <input
                  value={auditFilter}
                  onChange={(e) => setAuditFilter(e.target.value)}
                  placeholder="按操作人、模块、对象筛选…"
                  className="h-8 px-3 rounded-lg border border-slate-200 text-xs w-56 outline-none"
                />
              </div>
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                {auditLogs
                  .filter((l) => {
                    const q = auditFilter.trim().toLowerCase();
                    return (
                      !q ||
                      l.operator.toLowerCase().includes(q) ||
                      l.module.toLowerCase().includes(q) ||
                      l.objectName.toLowerCase().includes(q) ||
                      l.action.toLowerCase().includes(q)
                    );
                  })
                  .map((l) => (
                    <div key={l.id} className="p-3.5 flex items-start justify-between gap-4">
                      <div className="space-y-0.5">
                        <div className="font-medium text-slate-900">
                          {l.operator}（{l.role}）· {l.module} · {l.action}
                        </div>
                        <div className="text-slate-600">
                          对象：{l.objectName}
                          {l.afterValue ? ` · 变更后：${l.afterValue}` : ""}
                          {l.reason ? ` · 说明：${l.reason}` : ""}
                        </div>
                      </div>
                      <span className="font-mono-num text-slate-400 shrink-0">{l.time}</span>
                    </div>
                  ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
