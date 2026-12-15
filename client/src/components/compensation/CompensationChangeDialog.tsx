import React, { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";

const INPUT =
  "w-full h-9 px-3 rounded-lg border border-slate-200 text-xs outline-none focus:border-blue-500";
const LABEL = "text-xs text-slate-500 mb-1.5 block";

export interface ChangeFormValues {
  employeeId: string;
  proposedAmount: string;
  reason: string;
  effectiveAt: string;
}

const EMPTY_FORM: ChangeFormValues = {
  employeeId: "",
  proposedAmount: "",
  reason: "",
  effectiveAt: "",
};

interface EmployeeOption {
  id: string;
  name: string;
  departmentName: string;
  monthlySalary: number | null;
}

interface Props {
  open: boolean;
  submitting: boolean;
  employees: EmployeeOption[];
  onClose: () => void;
  onSubmit: (values: ChangeFormValues) => void;
}

function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "无权限";
  }
  return `¥ ${value.toLocaleString("zh-CN")}`;
}

export function CompensationChangeDialog({
  open,
  submitting,
  employees,
  onClose,
  onSubmit,
}: Props) {
  const [form, setForm] = useState<ChangeFormValues>(EMPTY_FORM);

  useEffect(() => {
    if (open) {
      setForm(EMPTY_FORM);
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const selected = employees.find((emp) => emp.id === form.employeeId);

  return (
    <div
      className="fixed inset-0 bg-slate-900/35 z-50 flex items-center justify-center p-4"
      onClick={() => !submitting && onClose()}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(form);
        }}
        className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">发起调薪</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              提交后进入待审批，通过后自动生成新薪酬版本
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div>
          <label className={LABEL}>调薪员工</label>
          <select
            value={form.employeeId}
            onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
            className={INPUT}
          >
            <option value="">请选择员工</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} · {emp.departmentName}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL}>当前月薪</label>
            <div
              className={`${INPUT} flex items-center text-slate-500 font-mono-num`}
            >
              {formatMoney(selected?.monthlySalary)}
            </div>
          </div>
          <div>
            <label className={LABEL}>调整后月薪</label>
            <input
              type="number"
              min={0}
              value={form.proposedAmount}
              onChange={(e) =>
                setForm({ ...form, proposedAmount: e.target.value })
              }
              placeholder="20000"
              className={INPUT}
            />
          </div>
        </div>
        <div>
          <label className={LABEL}>生效日期</label>
          <input
            type="date"
            value={form.effectiveAt}
            onChange={(e) => setForm({ ...form, effectiveAt: e.target.value })}
            className={INPUT}
          />
        </div>
        <div>
          <label className={LABEL}>调整原因</label>
          <textarea
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            rows={3}
            placeholder="如：年度调薪 / 晋升调薪"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none focus:border-blue-500 resize-none"
          />
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-9 px-4 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium disabled:opacity-60 flex items-center gap-1.5"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            提交申请
          </button>
        </div>
      </form>
    </div>
  );
}
