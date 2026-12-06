import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, MessageSquarePlus, Send, Sparkles } from "lucide-react";
import { useHRStore } from "../context/HRStoreContext";
import { authFetch } from "../lib/authFetch";
import { JobPosting, JobTypeKey } from "../types/hr";

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  stage?: string;
  proposedJob?: Partial<JobPosting> & { title?: string; jobType?: string };
  proposedImplicitRules?: Record<string, unknown>;
  committedJobId?: string;
  plainText?: string;
  confirmedByButton?: boolean;
}

const JOB_TYPES: JobTypeKey[] = [
  "行政/职能",
  "技术研发",
  "AI/算法",
  "产品/运营",
  "销售/BD",
  "设计/创意",
];

function buildWelcomeMessage(mode: "new" | "current", activeJob?: JobPosting): ChatEntry {
  if (mode === "current" && activeJob) {
    return {
      id: `welcome-${Date.now()}`,
      role: "assistant",
      content: `你好！已关联当前岗位「${activeJob.title}」（${activeJob.departments?.join("、") || activeJob.departmentName} · ${activeJob.status}）。\n你可以直接告诉我需要如何调整职责要求、薪资或招聘状态（如暂停/招满关闭），也可以补充简历筛选的隐性侧重点，我会在你确认后更新岗位库。`,
    };
  }
  return {
    id: `welcome-${Date.now()}`,
    role: "assistant",
    content:
      "你好！我是对话式招聘 JD 助理。请告诉我你想招聘什么岗位，或先选择下方的岗位类型：\n我会结合公司档案分两轮与你确认——先梳理对外发布的岗位 JD，再悄悄确认后台 AI 筛选关注点，全部由你确认后再写入岗位库。",
  };
}

export function JDChatAssistant({ activeJob }: { activeJob?: JobPosting }) {
  const {
    enterprise,
    departments,
    syncJobToFirestore,
    saveJobToDB,
    setSelectedJobId,
    recordSkillExecution,
    showToast,
  } = useHRStore();

  const [chatMode, setChatMode] = useState<"new" | "current">(activeJob ? "current" : "new");
  const [messages, setMessages] = useState<ChatEntry[]>(() => [
    buildWelcomeMessage(activeJob ? "current" : "new", activeJob),
  ]);
  const [draftJob, setDraftJob] = useState<Record<string, unknown> | null>(null);
  const [draftImplicitRules, setDraftImplicitRules] = useState<Record<string, unknown> | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [committingMsgId, setCommittingMsgId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, loading]);

  useEffect(() => {
    if (chatMode === "current" && messages.length === 1 && messages[0]?.role === "assistant") {
      setMessages([buildWelcomeMessage("current", activeJob)]);
    }
  }, [activeJob?.id, chatMode]);

  const resetConversation = (nextMode: "new" | "current") => {
    setChatMode(nextMode);
    setDraftJob(null);
    setDraftImplicitRules(null);
    setMessages([buildWelcomeMessage(nextMode, activeJob)]);
  };

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;

    const userMsg: ChatEntry = {
      id: `u-${Date.now()}`,
      role: "user",
      content,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const confirmedFacts = enterprise.fields
        .filter((f) => f.status === "confirmed")
        .reduce<Record<string, string>>((acc, f) => {
          acc[f.label] = f.value;
          return acc;
        }, {});
      confirmedFacts["公司名称"] = enterprise.name;
      confirmedFacts["所属行业"] = enterprise.industry;
      confirmedFacts["发展阶段"] = enterprise.stage;

      const resp = await authFetch("/api/ai/jd-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          activeJobId: chatMode === "current" ? activeJob?.id : undefined,
          enterpriseContext: confirmedFacts,
          departments: departments
            .filter((d) => d.parentId !== null && d.status === "启用")
            .map((d) => ({ id: d.id, name: d.name })),
          draftJob,
          draftImplicitRules,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: data.error || "对话式 JD 助手暂时不可用，请检查模型配置。",
          },
        ]);
        recordSkillExecution({
          taskType: "JD与规则集生成",
          targetName: activeJob?.title || "对话式建岗",
          model: "gemini-4-hydrogen",
          promptVersion: "recruit-jd-chat-v1.1",
          status: "已失败",
          errorMessage: data.error,
        });
        return;
      }

      if (data.proposedJob) setDraftJob(data.proposedJob);
      if (data.proposedImplicitRules) setDraftImplicitRules(data.proposedImplicitRules);

      const committed = data.committedJob as JobPosting | null | undefined;
      if (committed) {
        await syncJobToFirestore(committed);
        setSelectedJobId(committed.id);
        setDraftJob(null);
        setDraftImplicitRules(null);
        recordSkillExecution({
          taskType: "JD与规则集生成",
          targetName: committed.title,
          model: data.meta?.model || "gemini-4-hydrogen",
          promptVersion: data.meta?.promptVersion || "recruit-jd-chat-v1.1",
          status: "已完成",
        });
        showToast(`已确认并写入岗位库：${committed.title}`);
      } else if (data.proposedJob) {
        recordSkillExecution({
          taskType: "JD与规则集生成",
          targetName: data.proposedJob.title || activeJob?.title || "对话草稿",
          model: data.meta?.model || "gemini-4-hydrogen",
          promptVersion: data.meta?.promptVersion || "recruit-jd-chat-v1.1",
          status: "等待人工确认",
        });
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply || "已整理建议，请确认。",
          stage: data.stage,
          proposedJob: data.proposedJob,
          proposedImplicitRules: data.proposedImplicitRules,
          committedJobId: committed?.id,
          plainText: data.plainText || undefined,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: "网络请求失败，请确认服务连接正常。",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmProposal = async (msg: ChatEntry) => {
    if (!msg.proposedJob?.title) return;
    setCommittingMsgId(msg.id);
    try {
      const deptName = msg.proposedJob.departments?.[0] || activeJob?.departmentName || "产品研发部";
      const matchedDept = departments.find((d) => d.name === deptName);
      const payload: Partial<JobPosting> & { title: string; jobType: string } = {
        ...(chatMode === "current" && activeJob ? { id: activeJob.id } : {}),
        ...msg.proposedJob,
        title: msg.proposedJob.title,
        jobType: (msg.proposedJob.jobType as JobTypeKey) || activeJob?.jobType || "产品/运营",
        departmentId: matchedDept?.id || activeJob?.departmentId || "dept-rd",
        departmentName: deptName,
        aiContentStatus: "已确认",
        status: msg.proposedJob.status || "招聘中",
      };
      const saved = await saveJobToDB(payload, msg.proposedImplicitRules);
      if (saved) {
        let plain = "";
        try {
          const r = await authFetch(`/api/jobs/${saved.id}/plain-text`);
          if (r.ok) {
            const pt = await r.json();
            plain = pt.plainText || "";
          }
        } catch {
          // ignore
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? { ...m, committedJobId: saved.id, confirmedByButton: true, plainText: plain }
              : m
          )
        );
        setDraftJob(null);
        setDraftImplicitRules(null);
        showToast(`已将「${saved.title}」写入岗位库`);
      }
    } finally {
      setCommittingMsgId(null);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200/80 flex flex-col h-[700px] overflow-hidden">
      {/* Assistant Header */}
      <div className="px-4 py-3.5 border-b border-slate-100 space-y-2.5 bg-slate-50/60">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#2E6CF6] shrink-0" />
            <span className="text-sm font-semibold text-slate-900 truncate">对话式 AI 招聘助理</span>
          </div>
          <button
            type="button"
            onClick={() => resetConversation(chatMode)}
            className="text-[11px] text-slate-500 hover:text-blue-600 flex items-center gap-1 shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            新对话
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg text-[11px]">
          <button
            type="button"
            onClick={() => resetConversation("current")}
            disabled={!activeJob}
            className={`py-1 rounded-md font-medium transition-colors truncate px-2 ${
              chatMode === "current"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900 disabled:opacity-40"
            }`}
          >
            优化当前岗位
          </button>
          <button
            type="button"
            onClick={() => resetConversation("new")}
            className={`py-1 rounded-md font-medium transition-colors truncate px-2 ${
              chatMode === "new"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            新建开岗对话
          </button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto thin-scrollbar p-4 space-y-3 bg-slate-50/40">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-[#2E6CF6] text-white"
                  : "bg-white border border-slate-200/90 text-slate-800"
              }`}
            >
              {m.content}
            </div>

            {/* Explicit JD Preview Card (NEVER expose implicit weights or Must rules on UI) */}
            {m.role === "assistant" && m.proposedJob?.title && (
              <div className="mt-2 w-[94%] bg-white rounded-xl border border-blue-200/90 p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <div className="font-semibold text-slate-900 truncate">
                    {m.proposedJob.title}
                  </div>
                  <span className="text-[11px] font-medium text-blue-600 shrink-0">
                    {m.committedJobId ? "已写入岗位库" : "待确认 JD 草稿"}
                  </span>
                </div>

                <div className="text-[11px] text-slate-500 space-y-0.5">
                  <div>
                    {(m.proposedJob.departments || []).join("、") || "待定部门"} ·{" "}
                    {m.proposedJob.location || "杭州"} · {m.proposedJob.employmentType || "全职"} · 招{" "}
                    {m.proposedJob.headcount || 1} 人
                  </div>
                  {m.proposedJob.salaryRange && (
                    <div>薪资范围：{m.proposedJob.salaryRange}</div>
                  )}
                </div>

                {m.proposedJob.summary && (
                  <div className="text-[11px] text-slate-700 leading-relaxed line-clamp-3">
                    {m.proposedJob.summary}
                  </div>
                )}

                {Array.isArray(m.proposedJob.responsibilities) &&
                  m.proposedJob.responsibilities.length > 0 && (
                    <div className="bg-slate-50 rounded-lg p-2 space-y-1 text-[11px] text-slate-600">
                      <div className="font-medium text-slate-700">核心职责（共 {m.proposedJob.responsibilities.length} 条）</div>
                      {m.proposedJob.responsibilities.slice(0, 3).map((r, i) => (
                        <div key={i} className="truncate">
                          {i + 1}. {r}
                        </div>
                      ))}
                    </div>
                  )}

                {m.proposedImplicitRules && !m.committedJobId && (
                  <div className="text-[11px] text-slate-400">
                    已同步整理后台匹配标准，确认后随岗位加密存库（不在前台展示）
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  {!m.committedJobId ? (
                    <button
                      type="button"
                      disabled={committingMsgId === m.id}
                      onClick={() => handleConfirmProposal(m)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-medium flex items-center justify-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {committingMsgId === m.id ? "写入中…" : "确认写入岗位库"}
                    </button>
                  ) : (
                    m.plainText && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(m.plainText!);
                          showToast("已复制纯文本对外发布版 JD");
                        }}
                        className="flex-1 py-1.5 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-medium flex items-center justify-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        复制纯文本发布版 JD
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            {/* Plain-text copy button if committed without proposedJob card */}
            {m.role === "assistant" && !m.proposedJob?.title && m.plainText && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(m.plainText!);
                  showToast("已复制纯文本对外发布版 JD");
                }}
                className="mt-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-medium flex items-center gap-1"
              >
                <Copy className="w-3 h-3" />
                复制纯文本版 JD
              </button>
            )}
          </div>
        ))}

        {loading && (
          <div className="text-xs text-slate-400 px-1">
            AI 助理正在结合企业档案思考中…
          </div>
        )}
      </div>

      {/* Quick Chips & Input */}
      <div className="p-3 bg-white border-t border-slate-100 space-y-2">
        {chatMode === "new" && messages.length <= 2 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {JOB_TYPES.map((jt) => (
              <button
                key={jt}
                type="button"
                onClick={() => sendMessage(`我想新建一个「${jt}」类型的岗位`)}
                className="px-2 py-1 rounded-md bg-blue-50/80 hover:bg-blue-100 text-[11px] text-blue-700 whitespace-nowrap shrink-0"
              >
                {jt}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(chatMode === "current" && activeJob
            ? [
                "帮我优化当前岗位职责与要求",
                "补充薪资弹性与到岗时间偏好",
                "将当前岗位设为暂停招聘",
                "查询当前所有在招岗位",
              ]
            : [
                "新建高级前端工程师岗位",
                "查询当前所有在招岗位",
                "调整现有岗位经验要求",
              ]
          ).map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => sendMessage(chip)}
              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-[11px] text-slate-600 whitespace-nowrap shrink-0"
            >
              {chip}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="输入岗位需求、修改意见或状态指令…"
            className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="w-9 h-9 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
