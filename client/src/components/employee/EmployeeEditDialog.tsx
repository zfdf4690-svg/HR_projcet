import React, { useEffect, useRef, useState } from "react";
import { FileText, Loader2, UploadCloud, X } from "lucide-react";
import { getDataloom } from "@lark-apaas/client-toolkit/dataloom";
import { getDefaultBucketId } from "@lark-apaas/client-toolkit/tools/storage";
import { logger } from "@lark-apaas/client-toolkit/logger";

import { fetchEmployeeAccountCandidates, fetchUploadBucketId, updateEmployee } from "../../api";
import { useHRStore } from "../../context/HRStoreContext";
import { resolveErrorMessage } from "../../hooks/useWorkspaceData";
import type { Employee, EmployeeAttachment } from "../../types/hr";
import type {
  EmployeeAccountCandidate,
  UpdateEmployeeRequest,
} from "../../types/api";
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

const ACCEPT_EXTENSIONS = [".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png"];
const MAX_SIZE_MB = 20;

const FIELD_CLASS =
  "w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-900 outline-none transition-colors focus:border-[#2E6CF6] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-400";

function formatSize(size: number): string {
  if (size >= 1024 * 1024) {
    return `${(size / 1024 / 1024).toFixed(1)}MB`;
  }
  return `${Math.max(1, Math.round(size / 1024))}KB`;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const Field = ({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) => (
  <label className="block space-y-1.5">
    <span className="text-xs font-medium text-slate-600">{label}</span>
    {children}
    {hint && <span className="block text-xs text-slate-500">{hint}</span>}
  </label>
);

export interface EmployeeEditDialogProps {
  open: boolean;
  employee: Employee | null;
  employees: Employee[];
  departments: Array<{ id: string; name: string }>;
  canEditSalary: boolean;
  onClose: () => void;
}

export const EmployeeEditDialog: React.FC<EmployeeEditDialogProps> = ({
  open,
  employee,
  employees,
  departments,
  canEditSalary,
  onClose,
}) => {
  const { showToast, refreshOrg } = useHRStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [managerEmployeeId, setManagerEmployeeId] = useState("");
  const [userProfile, setUserProfile] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [education, setEducation] = useState("");
  const [workLocation, setWorkLocation] = useState("");
  const [monthlySalary, setMonthlySalary] = useState("");
  const [attachments, setAttachments] = useState<EmployeeAttachment[]>([]);
  const [accountCandidates, setAccountCandidates] = useState<
    EmployeeAccountCandidate[]
  >([]);
  const [accountError, setAccountError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !employee) {
      return;
    }
    setName(employee.name);
    setDepartmentId(employee.departmentId);
    setManagerEmployeeId(employee.managerId);
    setUserProfile(employee.userProfile);
    setPhone(employee.phone);
    setEmail(employee.email);
    setEducation(employee.education);
    setWorkLocation(employee.workLocation);
    setMonthlySalary(
      typeof employee.monthlySalary === "number"
        ? String(employee.monthlySalary)
        : ""
    );
    setAttachments(employee.attachments ?? []);
    setError("");
    setAccountError("");
  }, [open, employee]);

  useEffect(() => {
    if (!open) {
      return;
    }
    let active = true;
    void fetchEmployeeAccountCandidates()
      .then((items) => {
        if (active) {
          setAccountCandidates(items);
        }
      })
      .catch((err) => {
        if (active) {
          setAccountError(resolveErrorMessage(err, "平台账号加载失败"));
        }
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open || !employee) {
    return null;
  }

  const managerOptions = employees.filter((item) => item.id !== employee.id);
  const accountOptions = accountCandidates.filter(
    (item) => item.employeeId !== employee.id
  );

  const uploadAttachment = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (!ACCEPT_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setError("附件仅支持 PDF、Word 或图片格式");
      return;
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setError(`附件大小不能超过 ${MAX_SIZE_MB}MB`);
      return;
    }
    setError("");
    setUploading(true);
    try {
      const dataloom = await getDataloom();
      const bucketId = getDefaultBucketId() ?? (await fetchUploadBucketId());
      const { data, error: uploadError } = await dataloom.storage
        .from(bucketId)
        .uploadFile(file);
      if (uploadError || !data) {
        throw new Error(uploadError?.message || "附件上传失败");
      }
      const next: EmployeeAttachment = {
        name: file.name,
        size: formatSize(file.size),
        url: data.download_url,
        kind: "其他",
        uploadedAt: today(),
      };
      setAttachments((prev) => [...prev, next]);
      logger.info(`员工附件上传成功: ${data.download_url}`);
    } catch (err) {
      const message = resolveErrorMessage(err, "附件上传失败，请重试");
      logger.error(`员工附件上传失败: ${message}`);
      setError(message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!name.trim()) {
      setError("请输入员工姓名");
      return;
    }
    if (!departmentId) {
      setError("请选择所属部门");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const payload: UpdateEmployeeRequest = {
        name: name.trim(),
        departmentId,
        managerEmployeeId: managerEmployeeId || null,
        userProfile: userProfile || null,
        phone: phone.trim(),
        email: email.trim(),
        education: education.trim(),
        workLocation: workLocation.trim(),
        attachments,
      };
      if (canEditSalary && monthlySalary.trim()) {
        payload.monthlySalary = Number(monthlySalary);
      }
      await updateEmployee(employee.id, payload);
      showToast(`已更新「${name.trim()}」的员工信息`);
      await refreshOrg();
      onClose();
    } catch (err) {
      setError(resolveErrorMessage(err, "保存员工信息失败"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">编辑员工</h2>
            <p className="mt-1 text-xs text-slate-500">
              {employee.empNo} · 维护直属上级、平台账号与工作经历附件
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label="姓名">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <Field label="所属部门">
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className={FIELD_CLASS}
            >
              <option value="">请选择部门</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="直属上级"
            hint="仅可选已绑定平台账号的员工；写入 manager_user"
          >
            <select
              value={managerEmployeeId}
              onChange={(e) => setManagerEmployeeId(e.target.value)}
              className={FIELD_CLASS}
            >
              <option value="">未设置</option>
              {managerOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}（{item.empNo}）
                  {item.userProfile ? "" : " · 未绑定账号"}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="平台账号"
            hint={
              accountError ||
              "绑定妙搭账号（user_profile），用于角色权限与审批人识别"
            }
          >
            <select
              value={userProfile}
              onChange={(e) => setUserProfile(e.target.value)}
              className={FIELD_CLASS}
            >
              <option value="">不绑定</option>
              {userProfile &&
                !accountOptions.some((item) => item.userId === userProfile) && (
                  <option value={userProfile}>{userProfile}（当前）</option>
                )}
              {accountOptions.map((item) => (
                <option key={item.userId} value={item.userId}>
                  {item.name} · {item.userId}
                </option>
              ))}
            </select>
          </Field>
          <Field label="手机号码">
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <Field label="工作邮箱">
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <Field label="最高学历">
            <input
              value={education}
              onChange={(e) => setEducation(e.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <Field label="办公地点">
            <input
              value={workLocation}
              onChange={(e) => setWorkLocation(e.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          {canEditSalary && (
            <Field label="核定月薪（元）">
              <input
                type="number"
                min={0}
                value={monthlySalary}
                onChange={(e) => setMonthlySalary(e.target.value)}
                className={FIELD_CLASS}
              />
            </Field>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-600">工作经历附件</div>
              <div className="text-xs text-slate-500">
                候选人办理入职时，其简历会自动带入此处
              </div>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT_EXTENSIONS.join(",")}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void uploadAttachment(file);
                }
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={uploading || attachments.length >= 10}
              onClick={() => inputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 px-3 text-xs font-medium text-slate-700 transition-colors hover:border-[#2E6CF6] hover:text-[#2E6CF6] disabled:text-slate-400"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UploadCloud className="h-3.5 w-3.5" />
              )}
              上传附件
            </button>
          </div>
          {attachments.length === 0 ? (
            <div className="rounded-md border border-dashed border-slate-200 py-4 text-center text-xs text-slate-500">
              暂无附件
            </div>
          ) : (
            <div className="space-y-2">
              {attachments.map((item, index) => (
                <div
                  key={`${item.url}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 text-xs"
                >
                  <UniversalLink
                    to={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-w-0 items-center gap-2 font-medium text-slate-800 hover:text-[#2E6CF6]"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-[#2E6CF6]" />
                    <span className="truncate">{item.name}</span>
                  </UniversalLink>
                  <div className="flex shrink-0 items-center gap-3">
                    {item.kind && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                        {item.kind}
                      </span>
                    )}
                    <span className="font-mono-num text-slate-500">
                      {item.size || "—"} · {item.uploadedAt || "—"}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) =>
                          prev.filter((_, idx) => idx !== index)
                        )
                      }
                      className="text-slate-400 hover:text-red-500"
                      aria-label="移除附件"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {error && <div className="text-xs text-red-600">{error}</div>}

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-10 rounded-md border border-slate-300 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={submitting || uploading}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-[#2E6CF6] px-4 text-sm font-medium text-white transition-colors hover:bg-[#2158cc] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            保存
          </button>
        </div>
      </div>
    </div>
  );
};
