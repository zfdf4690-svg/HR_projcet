import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";

import {
  approveCompensationChange,
  createCompensationChange,
  createSalaryBand,
  fetchCompensationOverview,
} from "../api";
import { useHRStore } from "../context/HRStoreContext";
import { resolveErrorMessage } from "../hooks/useWorkspaceData";
import type { CompensationOverviewResponse } from "../types/api";
import {
  CompensationBandDialog,
  type BandFormValues,
} from "./compensation/CompensationBandDialog";
import {
  CompensationChangeDialog,
  type ChangeFormValues,
} from "./compensation/CompensationChangeDialog";

const CARD = "bg-white rounded-xl border border-slate-200/80 p-5";

const STATUS_LABEL: Record<string, string> = {
  pending: "待审批",
  approved: "已通过",
};

function formatMoney(value: number | null): string {
  if (value === null || value === undefined) {
    return "无权限";
  }
  return `¥ ${value.toLocaleString("zh-CN")}`;
}

function formatRange(min: number, max: number): string {
  return `¥ ${min.toLocaleString("zh-CN")} - ${max.toLocaleString("zh-CN")}`;
}

export function CompensationView() {
  const { departments, employees, canViewSalary, showToast } = useHRStore();
  const [overview, setOverview] = useState<CompensationOverviewResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bandOpen, setBandOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchCompensationOverview();
      setOverview(data);
    } catch (err) {
      setError(resolveErrorMessage(err, "加载薪酬数据失败"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const departmentNames = useMemo(() => {
    const map: Record<string, string> = {};
    departments.forEach((dept) => {
      map[dept.id] = dept.name;
    });
    return map;
  }, [departments]);

  const pendingChanges =
    overview?.changes.filter((item) => item.status === "pending") ?? [];
  const salaryHidden = overview !== null && !canViewSalary;

  const handleApprove = async (changeId: string, employeeName: string) => {
    setSubmitting(true);
    try {
      await approveCompensationChange(changeId);
      showToast(`${employeeName} 的调薪已通过，员工月薪已更新`);
      await load();
    } catch (err) {
      showToast(resolveErrorMessage(err, "审批调薪失败"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateBand = async (values: BandFormValues) => {
    const min = Number(values.minAmount);
    const max = Number(values.maxAmount);
    if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0) {
      showToast("请填写有效的薪酬区间金额", "error");
      return;
    }
    if (max < min) {
      showToast("薪酬区间上限不能小于下限", "error");
      return;
    }
    setSubmitting(true);
    try {
      await createSalaryBand({
        departmentId: values.departmentId || null,
        jobType: values.jobType.trim() || null,
        currency: "CNY",
        minAmount: min,
        maxAmount: max,
        effectiveFrom: values.effectiveFrom || null,
        effectiveTo: null,
      });
      showToast("薪酬带宽已新增");
      setBandOpen(false);
      await load();
    } catch (err) {
      showToast(resolveErrorMessage(err, "新增薪酬带宽失败"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateChange = async (values: ChangeFormValues) => {
    if (!values.employeeId) {
      showToast("请选择调薪员工", "error");
      return;
    }
    const amount = Number(values.proposedAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("请填写调整后月薪", "error");
      return;
    }
    setSubmitting(true);
    try {
      await createCompensationChange({
        employeeId: values.employeeId,
        proposedAmount: amount,
        reason: values.reason.trim(),
        effectiveAt: values.effectiveAt || null,
      });
      showToast("调薪申请已提交，待审批");
      setChangeOpen(false);
      await load();
    } catch (err) {
      showToast(resolveErrorMessage(err, "提交调薪申请失败"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">薪酬管理</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            宽带薪酬、员工薪资档案与调薪审批，审批通过后自动生成新薪酬版本
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[0, 1, 2].map((key) => (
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
          <h1 className="text-lg font-semibold text-slate-900">薪酬管理</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            宽带薪酬、员工薪资档案与调薪审批
          </p>
        </div>
        <div className={`${CARD} text-center space-y-3 py-10`}>
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="text-sm font-medium text-slate-900">
            {noPermission ? "当前角色无权查看薪酬数据" : "薪酬数据加载失败"}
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">薪酬管理</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            宽带薪酬、员工薪资档案与调薪审批，审批通过后自动生成新薪酬版本并回写员工月薪
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void load()}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> 刷新
          </button>
          {overview?.canApprove && (
            <>
              <button
                onClick={() => setBandOpen(true)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> 新增带宽
              </button>
              <button
                onClick={() => setChangeOpen(true)}
                className="h-9 px-3.5 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5"
              >
                <TrendingUp className="w-3.5 h-3.5" /> 发起调薪
              </button>
            </>
          )}
        </div>
      </div>

      <div
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
        data-ai-section-type="card-stat"
      >
        <div className={CARD}>
          <div className="text-xs text-slate-500">薪酬带宽</div>
          <div className="text-xl font-semibold text-slate-900 mt-1 font-mono-num">
            {overview?.bands.length ?? 0}
            <span className="text-xs font-normal text-slate-400 ml-1">条</span>
          </div>
        </div>
        <div className={CARD}>
          <div className="text-xs text-slate-500">在册薪酬记录</div>
          <div className="text-xl font-semibold text-slate-900 mt-1 font-mono-num">
            {overview?.employees.length ?? 0}
            <span className="text-xs font-normal text-slate-400 ml-1">人</span>
          </div>
        </div>
        <div className={CARD}>
          <div className="text-xs text-slate-500">待审批调薪</div>
          <div className="text-xl font-semibold text-amber-600 mt-1 font-mono-num">
            {pendingChanges.length}
            <span className="text-xs font-normal text-slate-400 ml-1">条</span>
          </div>
        </div>
      </div>

      <div className={CARD}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold text-slate-900">薪酬带宽</h2>
          <span className="text-xs text-slate-400">按生效日期倒序</span>
        </div>
        {overview && overview.bands.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 pr-4 font-medium">适用范围</th>
                  <th className="py-3 pr-4 font-medium">岗位类型</th>
                  <th className="py-3 pr-4 font-medium">薪酬区间</th>
                  <th className="py-3 pr-4 font-medium">生效日期</th>
                  <th className="py-3 pr-4 font-medium">失效日期</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {overview.bands.map((band) => (
                  <tr key={band.id}>
                    <td className="py-3 pr-4 text-slate-800">
                      {band.departmentId
                        ? departmentNames[band.departmentId] ?? "未知部门"
                        : "全公司"}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {band.jobType || "全部岗位"}
                    </td>
                    <td className="py-3 pr-4 font-mono-num text-slate-900">
                      {formatRange(band.minAmount, band.maxAmount)}
                    </td>
                    <td className="py-3 pr-4 font-mono-num text-xs text-slate-600">
                      {band.effectiveFrom ?? "—"}
                    </td>
                    <td className="py-3 pr-4 font-mono-num text-xs text-slate-600">
                      {band.effectiveTo ?? "长期有效"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-slate-400">
            暂无薪酬带宽，新增后员工薪酬可对照区间校验
          </div>
        )}
      </div>

      <div className={CARD}>
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold text-slate-900">
            员工薪酬档案
          </h2>
          <span className="text-xs text-slate-400">
            {salaryHidden ? "当前角色无薪资查看权限" : "展示当前生效月薪"}
          </span>
        </div>
        {overview && overview.employees.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 pr-4 font-medium">员工</th>
                  <th className="py-3 pr-4 font-medium">部门</th>
                  <th className="py-3 pr-4 font-medium">月薪</th>
                  <th className="py-3 pr-4 font-medium">生效日期</th>
                  <th className="py-3 pr-4 font-medium">状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {overview.employees.map((item) => (
                  <tr key={item.employeeId}>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {item.employeeName}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {item.departmentName || "—"}
                    </td>
                    <td className="py-3 pr-4 font-mono-num text-slate-900">
                      {formatMoney(item.salaryAmount)}
                    </td>
                    <td className="py-3 pr-4 font-mono-num text-xs text-slate-600">
                      {item.validFrom}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="text-xs font-medium text-emerald-600">
                        生效中
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-slate-400">
            暂无员工薪酬记录，员工入职后自动生成
          </div>
        )}
      </div>

      <div className={CARD} data-ai-section-type="card-list">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold text-slate-900">调薪申请</h2>
          <span className="text-xs text-slate-400">
            共 {overview?.changes.length ?? 0} 条
          </span>
        </div>
        {overview && overview.changes.length > 0 ? (
          <div className="space-y-3">
            {overview.changes.map((item) => (
              <div
                key={item.id}
                className="border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {item.employeeName}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        item.status === "pending"
                          ? "text-amber-600"
                          : "text-emerald-600"
                      }`}
                    >
                      {STATUS_LABEL[item.status] ?? item.status}
                    </span>
                    {item.effectiveAt && (
                      <span className="text-xs text-slate-400 font-mono-num">
                        生效 {item.effectiveAt}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 font-mono-num">
                    {formatMoney(item.previousAmount)} →{" "}
                    <span className="text-slate-900 font-semibold">
                      {formatMoney(item.proposedAmount)}
                    </span>
                  </div>
                  {item.reason && (
                    <div className="text-xs text-slate-500 truncate">
                      调整原因：{item.reason}
                    </div>
                  )}
                </div>
                {item.status === "pending" && overview.canApprove ? (
                  <button
                    onClick={() =>
                      void handleApprove(item.id, item.employeeName)
                    }
                    disabled={submitting}
                    className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5 shrink-0"
                  >
                    {submitting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    审批通过
                  </button>
                ) : (
                  <span className="text-xs text-slate-400 shrink-0">
                    {item.status === "pending"
                      ? "待 HR 负责人审批"
                      : "已归档"}
                  </span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-slate-400">
            暂无调薪申请，可在右上角发起
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Banknote className="w-3.5 h-3.5 text-slate-400" />
        薪资数据按角色脱敏，无薪资权限时显示「无权限」；所有查看与变更均写入审计日志
      </div>

      <CompensationBandDialog
        open={bandOpen}
        submitting={submitting}
        departments={departments}
        onClose={() => setBandOpen(false)}
        onSubmit={(values) => void handleCreateBand(values)}
      />
      <CompensationChangeDialog
        open={changeOpen}
        submitting={submitting}
        employees={employees}
        onClose={() => setChangeOpen(false)}
        onSubmit={(values) => void handleCreateChange(values)}
      />
    </div>
  );
}
