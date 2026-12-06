import React, { useState } from "react";
import { ArrowRight, Send, Sparkles, X } from "lucide-react";
import { useHRStore } from "../context/HRStoreContext";
import { ROLE_META } from "../data/seedData";
import { authFetch } from "../lib/authFetch";
import { PAGE_LABELS } from "./LayoutShell";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  actionPage?: "rec_jobs" | "rec_screening" | "workflow";
  actionLabel?: string;
}

export function GlobalAIChatFloat() {
  const {
    aiChatOpen,
    setAiChatOpen,
    activePage,
    currentRole,
    jobs,
    applications,
    selectedJobId,
    setActivePage,
  } = useHRStore();

  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "你好！我是你的智能 HR 工作伙伴。我可以感知你当前所在业务页面与权限范围，辅助分析招聘进展、起草 JD 或梳理待复核候选人；所有业务变更仍由你在对应页面确认生效。",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  if (!aiChatOpen) return null;

  const pageInfo = PAGE_LABELS[activePage];
  const currentJob = jobs.find((j) => j.id === selectedJobId);
  const roleMeta = ROLE_META[currentRole];
  const pendingReviewCount = applications.filter((a) => a.stage === "待复核").length;

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;
    const nextHistory: ChatMsg[] = [...messages, { role: "user", content }];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const contextSummary = `当前页面：${pageInfo.title}（${pageInfo.breadcrumb}）
当前焦点岗位：${currentJob ? `${currentJob.title}（${currentJob.departmentName}，状态：${currentJob.aiContentStatus}）` : "无"}
待 HR 人工复核候选人数：${pendingReviewCount}
在招岗位数：${jobs.length}，总申请数：${applications.length}`;

      const resp = await authFetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          contextSummary,
          roleLabel: roleMeta.label,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.error || "AI 对话服务暂不可用。" },
        ]);
        return;
      }

      const lower = content.toLowerCase();
      let actionPage: ChatMsg["actionPage"];
      let actionLabel: string | undefined;
      if (lower.includes("jd") || lower.includes("岗位")) {
        actionPage = "rec_jobs";
        actionLabel = "前往岗位与 JD 确认草稿";
      } else if (lower.includes("复核") || lower.includes("筛选") || lower.includes("候选人")) {
        actionPage = "rec_screening";
        actionLabel = "前往 AI 筛选工作区";
      } else if (lower.includes("审批")) {
        actionPage = "workflow";
        actionLabel = "前往审批中心";
      }

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply, actionPage, actionLabel },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "网络请求失败，请确认服务连接正常。" },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 w-[380px] max-w-[calc(100vw-2rem)] h-[520px] bg-white rounded-2xl border border-slate-200 shadow-2xl z-40 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-[#1D2536] text-white flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">AI 对话工作台</div>
            <div className="text-[11px] text-slate-300 truncate">
              当前页面：{pageInfo.title}
              {currentJob ? ` · ${currentJob.title}` : ""}
            </div>
          </div>
        </div>
        <button
          onClick={() => setAiChatOpen(false)}
          className="p-1 text-slate-300 hover:text-white rounded"
          aria-label="收起 AI 对话窗口"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto thin-scrollbar p-4 space-y-3 bg-slate-50/70">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[86%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-[#2E6CF6] text-white"
                  : "bg-white border border-slate-200 text-slate-800"
              }`}
            >
              {m.content}
            </div>
            {m.actionPage && m.actionLabel && (
              <button
                onClick={() => {
                  setActivePage(m.actionPage!);
                  setAiChatOpen(false);
                }}
                className="mt-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-medium flex items-center gap-1"
              >
                {m.actionLabel} <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        {loading && (
          <div className="text-xs text-slate-400">AI 正在结合当前业务权限上下文分析…</div>
        )}
      </div>

      {/* Quick Chips + Input */}
      <div className="p-3 bg-white border-t border-slate-100 space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            "分析本月招聘完成情况",
            "梳理待复核候选人风险",
            "生成岗位 JD 要点",
          ].map((prompt) => (
            <button
              key={prompt}
              onClick={() => sendMessage(prompt)}
              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-[11px] text-slate-600 whitespace-nowrap shrink-0"
            >
              {prompt}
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
            placeholder="输入你的 HR 问题…"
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
