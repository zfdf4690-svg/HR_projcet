import React, { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";

const INPUT =
  "w-full h-9 px-3 rounded-lg border border-slate-200 text-xs outline-none focus:border-blue-500";
const LABEL = "text-xs text-slate-500 mb-1.5 block";

export interface BandFormValues {
  departmentId: string;
  jobType: string;
  minAmount: string;
  maxAmount: string;
  effectiveFrom: string;
}

const EMPTY_FORM: BandFormValues = {
  departmentId: "",
  jobType: "",
  minAmount: "",
  maxAmount: "",
  effectiveFrom: "",
};

interface Props {
  open: boolean;
  submitting: boolean;
  departments: Array<{ id: string; name: string }>;
  onClose: () => void;
  onSubmit: (values: BandFormValues) => void;
}

export function CompensationBandDialog({
  open,
  submitting,
  departments,
  onClose,
  onSubmit,
}: Props) {
  const [form, setForm] = useState<BandFormValues>(EMPTY_FORM);
  const noDepartment = departments.length === 0;

  useEffect(() => {
    if (open) {
      setForm(EMPTY_FORM);
    }
  }, [open]);

  if (!open) {
    return null;
  }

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
            <h3 className="text-base font-semibold text-slate-900">
              新增薪酬带宽
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              按部门与岗位类型设置月薪区间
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
          <label className={LABEL}>适用部门</label>
          <select
            value={form.departmentId}
            disabled={noDepartment}
            onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
            className={`${INPUT} disabled:opacity-60 disabled:cursor-not-allowed`}
          >
            <option value="">
              {noDepartment ? "组织架构将在连接飞书后可用" : "全公司"}
            </option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </select>
          {noDepartment && (
            <p className="text-xs text-slate-500 mt-1">
              组织架构将在连接飞书后可用，请前往初始化向导连接飞书。
            </p>
          )}
        </div>
        <div>
          <label className={LABEL}>岗位类型</label>
          <input
            value={form.jobType}
            onChange={(e) => setForm({ ...form, jobType: e.target.value })}
            placeholder="如：技术 / 产品 / 销售，留空表示全部岗位"
            className={INPUT}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={LABEL}>月薪下限</label>
            <input
              type="number"
              min={0}
              value={form.minAmount}
              onChange={(e) => setForm({ ...form, minAmount: e.target.value })}
              placeholder="15000"
              className={INPUT}
            />
          </div>
          <div>
            <label className={LABEL}>月薪上限</label>
            <input
              type="number"
              min={0}
              value={form.maxAmount}
              onChange={(e) => setForm({ ...form, maxAmount: e.target.value })}
              placeholder="25000"
              className={INPUT}
            />
          </div>
        </div>
        <div>
          <label className={LABEL}>生效日期</label>
          <input
            type="date"
            value={form.effectiveFrom}
            onChange={(e) =>
              setForm({ ...form, effectiveFrom: e.target.value })
            }
            className={INPUT}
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
            disabled={submitting || noDepartment}
            className="h-9 px-4 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium disabled:opacity-60 flex items-center gap-1.5"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            保存
          </button>
        </div>
      </form>
    </div>
  );
}
