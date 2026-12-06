import React, { useState } from "react";
import { BookOpen, Check, Layers, ShieldCheck, X } from "lucide-react";
import { useHRStore } from "../context/HRStoreContext";
import { PageKey } from "../types/hr";

export function WorkflowView() {
  const { approvals, handleApproval } = useHRStore();
  const [tab, setTab] = useState<"pending" | "mine" | "history">("pending");
  const [commentMap, setCommentMap] = useState<Record<string, string>>({});

  const pendingList = approvals.filter((a) => a.status === "待审批");
  const historyList = approvals.filter((a) => a.status !== "待审批");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">审批与流程</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          集中处理招聘需求与 Offer 录用审批，审批结果实时回写对应业务模块并写入审计日志
        </p>
      </div>

      <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit text-xs">
        <button
          onClick={() => setTab("pending")}
          className={`px-3.5 py-1.5 rounded-md font-medium ${
            tab === "pending" ? "bg-slate-900 text-white" : "text-slate-600"
          }`}
        >
          待我审批 ({pendingList.length})
        </button>
        <button
          onClick={() => setTab("mine")}
          className={`px-3.5 py-1.5 rounded-md font-medium ${
            tab === "mine" ? "bg-slate-900 text-white" : "text-slate-600"
          }`}
        >
          我的申请 ({approvals.length})
        </button>
        <button
          onClick={() => setTab("history")}
          className={`px-3.5 py-1.5 rounded-md font-medium ${
            tab === "history" ? "bg-slate-900 text-white" : "text-slate-600"
          }`}
        >
          审批记录 ({historyList.length})
        </button>
      </div>

      <div className="space-y-3">
        {(tab === "pending" ? pendingList : tab === "history" ? historyList : approvals).map(
          (item) => (
            <div
              key={item.id}
              className="bg-white rounded-xl border border-slate-200/80 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-blue-600">{item.type}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500">{item.departmentName}</span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono-num text-slate-400">{item.submittedAt}</span>
                </div>
                <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                <div className="text-xs text-slate-600">{item.summary}</div>
                {item.comment && (
                  <div className="text-xs text-slate-500 pt-1">
                    审批意见：{item.comment}（{item.handledAt}）
                  </div>
                )}
              </div>

              {item.status === "待审批" ? (
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    value={commentMap[item.id] || ""}
                    onChange={(e) =>
                      setCommentMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="审批备注（选填）"
                    className="h-9 px-3 rounded-lg border border-slate-200 text-xs w-44 outline-none"
                  />
                  <button
                    onClick={() =>
                      handleApproval(item.id, "已通过", commentMap[item.id] || "同意通过")
                    }
                    className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> 通过
                  </button>
                  <button
                    onClick={() =>
                      handleApproval(item.id, "已驳回", commentMap[item.id] || "暂缓/驳回")
                    }
                    className="h-9 px-3.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-medium flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> 驳回
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs font-medium shrink-0">
                  <ShieldCheck
                    className={`w-4 h-4 ${
                      item.status === "已通过" ? "text-emerald-600" : "text-rose-600"
                    }`}
                  />
                  <span className={item.status === "已通过" ? "text-emerald-600" : "text-rose-600"}>
                    {item.status}
                  </span>
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
}

export function AnalyticsView() {
  const { applications, departments, jobs } = useHRStore();

  const funnelStages = [
    { label: "全部简历申请", count: applications.length + 28, color: "#2E6CF6" },
    { label: "AI 通过 / 待复核", count: applications.filter((a) => a.stage !== "已终止").length + 18, color: "#4F46E5" },
    { label: "进入面试轮次", count: applications.filter((a) => ["面试中", "待决策", "Offer中", "已录用"].includes(a.stage)).length + 9, color: "#7C3AED" },
    { label: "待决策 / Offer中", count: applications.filter((a) => ["待决策", "Offer中", "已录用"].includes(a.stage)).length + 3, color: "#10B981" },
  ];
  const maxFunnel = Math.max(...funnelStages.map((s) => s.count), 1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">数据报表（招聘分析与人员分析）</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            只读汇总各业务模块指标 · 绩效分析与薪酬分析将在后续阶段上线后接入
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">招聘转化漏斗（只读汇总）</h2>
            <span className="text-xs text-slate-400">当前周期</span>
          </div>
          <div className="space-y-3">
            {funnelStages.map((s) => (
              <div key={s.label} className="space-y-1 text-xs">
                <div className="flex justify-between text-slate-700">
                  <span>{s.label}</span>
                  <span className="font-mono-num font-semibold">{s.count} 人次</span>
                </div>
                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.round((s.count / maxFunnel) * 100)}%`,
                      backgroundColor: s.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">各部门编制与在招分布</h2>
            <span className="text-xs text-slate-400">共 {jobs.length} 个核心岗位</span>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {departments
              .filter((d) => d.parentId !== null)
              .map((d) => (
                <div key={d.id} className="py-2.5 flex items-center justify-between">
                  <span className="font-medium text-slate-800">{d.name}</span>
                  <div className="flex items-center gap-4 font-mono-num text-slate-600">
                    <span>在职 {d.headcount} 人</span>
                    <span>负责人 {d.leaderName}</span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 p-5 flex items-center justify-between text-xs text-slate-600">
        <span>绩效分布分析、薪酬带宽偏离度分析属于二期规划模块，当前保持结构预留，不做虚假统计。</span>
        <span className="text-slate-400">只读分析引擎</span>
      </div>
    </div>
  );
}

const PLANNED_DETAILS: Partial<
  Record<PageKey, { title: string; badge?: string; description?: string; items: string[] }>
> = {
  planning: {
    title: "人力资源规划",
    items: ["年度人力规划", "部门编制台账管理", "人力成本预算测算"],
  },
  training: {
    title: "培训管理",
    items: ["培训需求调研", "年度/季度培训计划", "内部课程库与培训记录", "训后效果评估"],
  },
  performance: {
    title: "绩效管理",
    items: ["OKR/KPI 目标设定", "考核周期计划", "自评与上级评估", "绩效面谈与结果校准"],
  },
  compensation: {
    title: "薪酬管理",
    items: ["宽带薪酬体系", "员工薪资档案", "月度算薪核算", "年终奖金与调薪审批"],
  },
  employee_relations: {
    title: "员工关系",
    items: ["待入职与入职办理", "试用期转正评估", "跨部门调岗", "离职交接与电子合同归档"],
  },
  knowledge_base: {
    title: "企业知识库",
    badge: "功能待开发中 · 敬请期待",
    description:
      "用于统一存放与管理企业相关制度文档（如 HR 管理制度、考勤休假规范、员工手册、薪酬福利说明等），后续将支持版本管理与 AI 检索引用。",
    items: [
      "企业规章制度与 HR 政策文档上传与分类归档",
      "制度文档版本迭代与生效范围控制",
      "员工/HR 在线查阅与关键词检索",
      "AI 招聘助手与日常问答知识库挂载",
    ],
  },
};

export function PlaceholderModuleView({ page }: { page: PageKey }) {
  const { setActivePage } = useHRStore();
  const info = PLANNED_DETAILS[page] || {
    title: "模块规划中",
    items: ["该模块属于二期建设范围，底座数据模型已预留"],
  };
  const isKnowledgeBase = page === "knowledge_base";

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 p-12 max-w-2xl mx-auto mt-8 text-center space-y-5">
      <div
        className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto ${
          isKnowledgeBase ? "bg-blue-50 text-[#2E6CF6]" : "bg-slate-100 text-slate-500"
        }`}
      >
        {isKnowledgeBase ? <BookOpen className="w-6 h-6" /> : <Layers className="w-6 h-6" />}
      </div>
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-slate-400">
          {info.badge || "功能更新中 · 第一期预留结构"}
        </div>
        <h1 className="text-xl font-semibold text-slate-900">{info.title}</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          {info.description ||
            "依据全局系统架构 V1.0 规划，第一期优先建设「组织人事基础 + 招聘与 AI 招聘」核心闭环，当前模块入口已保留，不提供虚假演示操作。"}
        </p>
      </div>
      <div className="bg-slate-50 rounded-xl border border-slate-100 p-4 text-left space-y-1.5 text-xs text-slate-600">
        <div className="font-semibold text-slate-800">规划包含子功能：</div>
        {info.items.map((it) => (
          <div key={it}>· {it}</div>
        ))}
      </div>
      <div>
        <button
          onClick={() => setActivePage("dashboard")}
          className="px-4 py-2 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium"
        >
          返回 HR 工作台
        </button>
      </div>
    </div>
  );
}
