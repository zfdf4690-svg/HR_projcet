import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  ClipboardList,
  FileSignature,
  RefreshCw,
  ShieldAlert,
  UserMinus,
  Users,
} from "lucide-react";

import {
  createEmployeeContract,
  createEmploymentEvent,
  fetchEmployeeRelationsOverview,
} from "../api";
import { useHRStore } from "../context/HRStoreContext";
import { resolveErrorMessage } from "../hooks/useWorkspaceData";
import type { EmployeeRelationsResponse } from "../types/api";
import {
  EmployeeContractDialog,
  type ContractFormValues,
} from "./relations/EmployeeContractDialog";
import {
  EmployeeEventDialog,
  type EventFormValues,
} from "./relations/EmployeeEventDialog";

const CARD = "bg-white rounded-xl border border-slate-200/80 p-5";

const EVENT_COLOR: Record<string, string> = {
  入职: "bg-slate-400",
  转正: "bg-emerald-500",
  调岗: "bg-blue-500",
  晋升: "bg-indigo-500",
  离职: "bg-rose-500",
  待离职: "bg-amber-500",
};

function contractBadge(days: number | null) {
  if (days === null) {
    return { text: "无到期日", className: "text-slate-400" };
  }
  if (days < 0) {
    return { text: `已过期 ${Math.abs(days)} 天`, className: "text-rose-600" };
  }
  if (days <= 30) {
    return { text: `${days} 天后到期`, className: "text-rose-600" };
  }
  if (days <= 90) {
    return { text: `${days} 天后到期`, className: "text-amber-600" };
  }
  return { text: `${days} 天后到期`, className: "text-slate-500" };
}

export function EmployeeRelationsView() {
  const { departments, employees, positions, showToast } = useHRStore();
  const [overview, setOverview] = useState<EmployeeRelationsResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [contractFilter, setContractFilter] = useState<"expiring" | "all">(
    "expiring"
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchEmployeeRelationsOverview();
      setOverview(data);
    } catch (err) {
      setError(resolveErrorMessage(err, "加载员工关系数据失败"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateContract = async (values: ContractFormValues) => {
    if (!values.employeeId) {
      showToast("请选择签约员工", "error");
      return;
    }
    if (!values.startDate) {
      showToast("请填写合同开始日期", "error");
      return;
    }
    setSubmitting(true);
    try {
      await createEmployeeContract(values.employeeId, {
        contractType: values.contractType,
        startDate: values.startDate,
        endDate: values.endDate || null,
        fileUrl: values.fileUrl.trim() || null,
      });
      showToast("合同已新增，到期提醒同步更新");
      setContractOpen(false);
      await load();
    } catch (err) {
      showToast(resolveErrorMessage(err, "新增合同失败"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateEvent = async (values: EventFormValues) => {
    if (!values.employeeId) {
      showToast("请选择员工", "error");
      return;
    }
    if (!values.effectiveAt) {
      showToast("请填写生效日期", "error");
      return;
    }
    setSubmitting(true);
    try {
      await createEmploymentEvent(values.employeeId, {
        eventType: values.eventType,
        effectiveAt: values.effectiveAt,
        departmentId: values.departmentId || null,
        positionId: values.positionId || null,
        rank: values.rank.trim(),
        note: values.note.trim(),
      });
      showToast(`${values.eventType} 办理完成，员工主档已同步`);
      setEventOpen(false);
      await load();
    } catch (err) {
      showToast(resolveErrorMessage(err, "办理异动失败"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">员工关系</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            合同到期提醒、任职事件与转正 / 调岗 / 离职办理
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className={`${CARD} h-24 animate-pulse`} />
          ))}
        </div>
        <div className={`${CARD} h-64 animate-pulse`} />
      </div>
    );
  }

  if (error) {
    const noPermission = error.includes("无权") || error.includes("角色");
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">员工关系</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            合同到期提醒、任职事件与转正 / 调岗 / 离职办理
          </p>
        </div>
        <div className={`${CARD} text-center space-y-3 py-10`}>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="text-sm font-medium text-slate-900">
            {noPermission ? "当前角色无权查看员工关系数据" : "员工关系数据加载失败"}
          </div>
          <p className="text-xs text-slate-500">{error}</p>
          {!noPermission && (
            <button
              onClick={() => void load()}
              className="h-9 px-4 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium"
            >
              重新加载
            </button>
          )}
        </div>
      </div>
    );
  }

  const contracts = overview?.contracts ?? [];
  const visibleContracts =
    contractFilter === "expiring"
      ? contracts.filter((item) => (item.daysToExpire ?? 9999) <= 90)
      : contracts;
  const stats = overview?.stats;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">员工关系</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            合同到期提醒、任职事件时间线与转正 / 调岗 / 晋升 / 离职办理
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void load()}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> 刷新
          </button>
          {overview?.canManage && (
            <>
              <button
                onClick={() => setContractOpen(true)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
              >
                <FileSignature className="w-3.5 h-3.5" /> 新增合同
              </button>
              <button
                onClick={() => setEventOpen(true)}
                className="h-9 px-3.5 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5"
              >
                <ClipboardList className="w-3.5 h-3.5" /> 办理异动
              </button>
            </>
          )}
        </div>
      </div>

      <div
        className="grid grid-cols-1 md:grid-cols-4 gap-4"
        data-ai-section-type="card-stat"
      >
        <div className={CARD}>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Users className="w-3.5 h-3.5" /> 在册员工
          </div>
          <div className="text-xl font-semibold text-slate-900 mt-1 font-mono-num">
            {stats?.totalEmployees ?? 0}
          </div>
        </div>
        <div className={CARD}>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <UserMinus className="w-3.5 h-3.5" /> 试用期
          </div>
          <div className="text-xl font-semibold text-amber-600 mt-1 font-mono-num">
            {stats?.probation ?? 0}
          </div>
        </div>
        <div className={CARD}>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <UserMinus className="w-3.5 h-3.5" /> 待离职
          </div>
          <div className="text-xl font-semibold text-rose-600 mt-1 font-mono-num">
            {stats?.leaving ?? 0}
          </div>
        </div>
        <div className={CARD}>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <CalendarClock className="w-3.5 h-3.5" /> 90 天内合同到期
          </div>
          <div className="text-xl font-semibold text-rose-600 mt-1 font-mono-num">
            {stats?.expiring90Days ?? 0}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={`xl:col-span-7 ${CARD}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-slate-900">合同到期提醒</h2>
            <div className="flex items-center gap-1 p-1 bg-slate-50 rounded-lg text-xs">
              <button
                onClick={() => setContractFilter("expiring")}
                className={`px-3 py-1.5 rounded-md font-medium ${
                  contractFilter === "expiring"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                90 天内
              </button>
              <button
                onClick={() => setContractFilter("all")}
                className={`px-3 py-1.5 rounded-md font-medium ${
                  contractFilter === "all"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                全部合同
              </button>
            </div>
          </div>
          {visibleContracts.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 pr-4 font-medium">员工</th>
                    <th className="py-3 pr-4 font-medium">合同类型</th>
                    <th className="py-3 pr-4 font-medium">起止日期</th>
                    <th className="py-3 pr-4 font-medium">到期状态</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {visibleContracts.map((item) => {
                    const badge = contractBadge(item.daysToExpire);
                    return (
                      <tr key={item.id}>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">
                            {item.employeeName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {item.departmentName || "—"}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {item.contractType}
                        </td>
                        <td className="py-3 pr-4 font-mono-num text-xs text-slate-600">
                          {item.startDate} ~ {item.endDate ?? "长期"}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`text-xs font-medium ${badge.className}`}
                          >
                            {badge.text}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-400">
              {contractFilter === "expiring"
                ? "90 天内没有合同到期，可在「全部合同」查看历史合同"
                : "暂无合同记录，点击右上角新增合同"}
            </div>
          )}
        </div>

        <div className={`xl:col-span-5 ${CARD}`}>
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              任职事件时间线
            </h2>
            <span className="text-xs text-slate-400">
              最近 {(overview?.events ?? []).length} 条
            </span>
          </div>
          {(overview?.events ?? []).length > 0 ? (
            <div className="max-h-[420px] overflow-y-auto pr-1">
              {(overview?.events ?? []).map((event) => (
                <div key={event.id} className="flex gap-3 pb-4 last:pb-0">
                  <div className="flex flex-col items-center pt-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        EVENT_COLOR[event.eventType] ?? "bg-slate-400"
                      }`}
                    />
                    <span className="w-px flex-1 bg-slate-100 mt-1" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-slate-900">
                        {event.employeeName}
                      </span>
                      <span className="text-xs font-medium text-slate-600">
                        {event.eventType}
                      </span>
                      <span className="text-xs text-slate-400 font-mono-num">
                        {event.effectiveAt}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {event.eventDepartmentName || event.employeeDepartmentName}
                      {event.positionTitle ? ` · ${event.positionTitle}` : ""}
                      {event.rank ? ` · ${event.rank}` : ""}
                    </div>
                    {event.note && (
                      <div className="text-xs text-slate-500 mt-0.5">
                        {event.note}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-400">
              暂无任职事件，办理转正或调岗后自动记录
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-500">
        <FileSignature className="w-3.5 h-3.5 text-slate-400" />
        合同与异动记录只追加不覆盖，所有变更写入审计日志
      </div>

      <EmployeeContractDialog
        open={contractOpen}
        submitting={submitting}
        employees={employees}
        onClose={() => setContractOpen(false)}
        onSubmit={(values) => void handleCreateContract(values)}
      />
      <EmployeeEventDialog
        open={eventOpen}
        submitting={submitting}
        employees={employees}
        departments={departments}
        positions={positions}
        onClose={() => setEventOpen(false)}
        onSubmit={(values) => void handleCreateEvent(values)}
      />
    </div>
  );
}
