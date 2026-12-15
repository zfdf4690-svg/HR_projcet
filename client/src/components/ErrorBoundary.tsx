import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { logger } from '@lark-apaas/client-toolkit/logger';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  operationInfo?: {
    operationType?: string;
    path?: string | null;
    error?: string;
  };
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      if (parsed && typeof parsed.error === "string") {
        return {
          hasError: true,
          errorMessage: parsed.error,
          operationInfo: parsed,
        };
      }
    } catch {
      // non-JSON runtime error
    }
    return {
      hasError: true,
      errorMessage: raw || "页面发生异常，请刷新重试",
    };
  }

  componentDidCatch(error: unknown) {
    logger.error("Application ErrorBoundary caught:", String(error));
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isQuota = this.state.errorMessage.toLowerCase().includes("quota");
    const isPerm =
      this.state.errorMessage.toLowerCase().includes("permission") ||
      this.state.errorMessage.toLowerCase().includes("insufficient");

    return (
      <div className="min-h-screen bg-[#F3F6FB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-6 space-y-4">
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900">
              {isQuota
                ? "云端数据库今日免费配额已达上限"
                : isPerm
                  ? "当前操作权限校验未通过"
                  : "系统数据同步遇到异常"}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isQuota
                ? "免费配额将在太平洋时间午夜重置，如需继续使用请升级对应云数据库配额计划。"
                : isPerm
                  ? "请确认已使用已验证邮箱的 Google 账号登录，且正在访问属于您工作区的数据。"
                  : this.state.errorMessage}
            </p>
            {this.state.operationInfo?.path && (
              <div className="text-[11px] font-mono text-slate-500 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                操作：{this.state.operationInfo.operationType} · 路径：
                {this.state.operationInfo.path}
              </div>
            )}
          </div>
          <button
            onClick={() => window.location.reload()}
            className="w-full py-2.5 rounded-xl bg-[#2E6CF6] hover:bg-blue-700 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" /> 重新加载应用
          </button>
        </div>
      </div>
    );
  }
}
