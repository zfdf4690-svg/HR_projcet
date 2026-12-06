import React, { useMemo, useState } from "react";
import {
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  FolderTree,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { useHRStore } from "../context/HRStoreContext";
import { Department, Employee, PositionRank } from "../types/hr";
import { maskEmail, maskPhone, maskSalary } from "../utils/masking";

export function OrgAndPeopleView({ mode }: { mode: "org_tree" | "org_positions" | "org_employees" }) {
  const {
    departments,
    positions,
    employees,
    addDepartment,
    updateDepartmentStatus,
    selectedEmployeeId,
    setSelectedEmployeeId,
    canViewContact,
    canViewSalary,
    revealSensitiveWithAudit,
  } = useHRStore();

  const [selectedDeptId, setSelectedDeptId] = useState<string>("dept-rd");
  const [deptTab, setDeptTab] = useState<"info" | "positions" | "people" | "logs">("info");
  const [newDeptOpen, setNewDeptOpen] = useState(false);
  const [newDeptForm, setNewDeptForm] = useState({
    name: "",
    code: "",
    parentId: "dept-root",
    leaderName: "",
    headcount: 10,
    description: "",
  });

  // Position detail
  const [activePosition, setActivePosition] = useState<PositionRank | null>(null);

  // Employee directory state
  const [empDeptFilter, setEmpDeptFilter] = useState<string>("all");
  const [empSearch, setEmpSearch] = useState("");
  const [drawerEmp, setDrawerEmp] = useState<Employee | null>(() => {
    return employees.find((e) => e.id === selectedEmployeeId) || null;
  });
  const [empTab, setEmpTab] = useState<
    "basic" | "job" | "history" | "edu" | "files" | "audit"
  >("basic");
  const [revealedMap, setRevealedMap] = useState<Record<string, boolean>>({});

  const selectedDept: Department | undefined =
    departments.find((d) => d.id === selectedDeptId) || departments[0];

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      const matchDept =
        empDeptFilter === "all" ||
        e.departmentId === empDeptFilter ||
        (empDeptFilter === "dept-rd" && e.departmentId === "dept-ai");
      const matchQuery =
        !q ||
        e.name.toLowerCase().includes(q) ||
        e.empNo.toLowerCase().includes(q) ||
        e.positionTitle.toLowerCase().includes(q);
      return matchDept && matchQuery;
    });
  }, [employees, empDeptFilter, empSearch]);

  const handleToggleReveal = (emp: Employee, field: "contact" | "salary") => {
    const key = `${emp.id}-${field}`;
    if (revealedMap[key]) {
      setRevealedMap((prev) => ({ ...prev, [key]: false }));
      return;
    }
    const label = field === "salary" ? "员工月薪" : "员工联系方式";
    if (revealSensitiveWithAudit(`${emp.name}（${emp.empNo}）`, label)) {
      setRevealedMap((prev) => ({ ...prev, [key]: true }));
    }
  };

  const handleCreateDept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptForm.name.trim() || !newDeptForm.code.trim()) return;
    addDepartment({
      code: newDeptForm.code.trim(),
      name: newDeptForm.name.trim(),
      parentId: newDeptForm.parentId,
      leaderName: newDeptForm.leaderName.trim() || "待指定",
      headcount: Number(newDeptForm.headcount) || 0,
      status: "启用",
      effectiveDate: new Date().toISOString().slice(0, 10),
      description: newDeptForm.description.trim() || "新建业务部门",
    });
    setNewDeptOpen(false);
    setNewDeptForm({
      name: "",
      code: "",
      parentId: "dept-root",
      leaderName: "",
      headcount: 10,
      description: "",
    });
  };

  if (mode === "org_tree") {
    const deptPositions = positions.filter((p) => p.departmentId === selectedDept?.id);
    const deptPeople = employees.filter((e) => e.departmentId === selectedDept?.id);

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">组织架构</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              组织树与部门详情维护 · 支持变更留痕与飞书部门主责同步
            </p>
          </div>
          <button
            onClick={() => setNewDeptOpen(true)}
            className="px-4 py-2 rounded-lg bg-[#2E6CF6] hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            新增部门
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Tree */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200/80 p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-500 px-2 pb-1 flex items-center gap-1.5">
              <FolderTree className="w-3.5 h-3.5" />
              组织树结构
            </div>
            <div className="space-y-1">
              {departments.map((d) => {
                const indent = d.parentId === null ? 0 : d.parentId === "dept-root" ? 1 : 2;
                const active = d.id === selectedDept?.id;
                return (
                  <button
                    key={d.id}
                    onClick={() => setSelectedDeptId(d.id)}
                    style={{ paddingLeft: `${12 + indent * 16}px` }}
                    className={`w-full pr-3 py-2.5 rounded-lg text-left flex items-center justify-between text-xs transition-colors ${
                      active
                        ? "bg-blue-50 text-blue-700 font-semibold"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="truncate flex items-center gap-1.5">
                      <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{d.name}</span>
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-400 shrink-0 ml-2">
                      {d.headcount}人
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Dept Detail */}
          {selectedDept && (
            <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200/80 p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-semibold text-slate-900">{selectedDept.name}</h2>
                    <span
                      className={`text-xs font-medium ${
                        selectedDept.status === "启用" ? "text-emerald-600" : "text-slate-400"
                      }`}
                    >
                      · {selectedDept.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    编码 {selectedDept.code} · 负责人 {selectedDept.leaderName} · 生效日期{" "}
                    <span className="font-mono-num">{selectedDept.effectiveDate}</span>
                  </div>
                </div>
                {selectedDept.parentId !== null && (
                  <button
                    onClick={() =>
                      updateDepartmentStatus(
                        selectedDept.id,
                        selectedDept.status === "启用" ? "停用" : "启用"
                      )
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    {selectedDept.status === "启用" ? "停用部门" : "重新启用"}
                  </button>
                )}
              </div>

              {/* Tabs */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                {(
                  [
                    ["info", "基本信息"],
                    ["positions", `岗位 (${deptPositions.length})`],
                    ["people", `人员 (${deptPeople.length})`],
                    ["logs", "变更记录"],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setDeptTab(k)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      deptTab === k
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {deptTab === "info" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="p-3.5 rounded-lg bg-slate-50/80 border border-slate-100">
                    <div className="text-xs text-slate-400">部门负责人</div>
                    <div className="font-medium text-slate-800 mt-1">{selectedDept.leaderName}</div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50/80 border border-slate-100">
                    <div className="text-xs text-slate-400">当前在职人数</div>
                    <div className="font-medium text-slate-800 mt-1 tabular-nums">
                      {selectedDept.headcount} 人
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50/80 border border-slate-100 sm:col-span-2">
                    <div className="text-xs text-slate-400">部门职责说明</div>
                    <div className="text-slate-700 mt-1 leading-relaxed">{selectedDept.description}</div>
                  </div>
                </div>
              )}

              {deptTab === "positions" && (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {deptPositions.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">该部门暂未配置独立岗位</div>
                  ) : (
                    deptPositions.map((p) => (
                      <div key={p.id} className="px-4 py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-medium text-slate-800">{p.title}</div>
                          <div className="text-slate-500 mt-0.5">
                            {p.code} · {p.jobType} · 职级 {p.rankRange}
                          </div>
                        </div>
                        <span className="font-mono-num text-slate-600">
                          在岗 {p.currentCount} / 编制 {p.standardHeadcount}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {deptTab === "people" && (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {deptPeople.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">该部门当前无直属样本档案</div>
                  ) : (
                    deptPeople.map((emp) => (
                      <div key={emp.id} className="px-4 py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-medium text-slate-800">
                            {emp.name} <span className="text-slate-400 font-mono-num">({emp.empNo})</span>
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {emp.positionTitle} · {emp.rank} · 汇报给 {emp.managerName}
                          </div>
                        </div>
                        <span className="text-slate-500">{emp.status}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {deptTab === "logs" && (
                <div className="space-y-2.5 text-xs">
                  {selectedDept.changeLogs.map((log, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0"
                    >
                      <span className="text-slate-700">
                        <strong className="font-medium text-slate-900">{log.operator}</strong> · {log.action}
                      </span>
                      <span className="font-mono-num text-slate-400">{log.date}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* New Department Modal */}
        {newDeptOpen && (
          <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
            <form
              onSubmit={handleCreateDept}
              className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">新增部门</h3>
                <button type="button" onClick={() => setNewDeptOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">部门名称 *</span>
                  <input
                    required
                    value={newDeptForm.name}
                    onChange={(e) => setNewDeptForm({ ...newDeptForm, name: e.target.value })}
                    placeholder="例如：数据智能部"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">部门编码 *</span>
                    <input
                      required
                      value={newDeptForm.code}
                      onChange={(e) => setNewDeptForm({ ...newDeptForm, code: e.target.value })}
                      placeholder="ORG-600"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-700">负责人</span>
                    <input
                      value={newDeptForm.leaderName}
                      onChange={(e) => setNewDeptForm({ ...newDeptForm, leaderName: e.target.value })}
                      placeholder="姓名"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">上级部门</span>
                  <select
                    value={newDeptForm.parentId}
                    onChange={(e) => setNewDeptForm({ ...newDeptForm, parentId: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">职责描述</span>
                  <textarea
                    rows={2}
                    value={newDeptForm.description}
                    onChange={(e) => setNewDeptForm({ ...newDeptForm, description: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-200 text-sm"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewDeptOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#2E6CF6] text-white text-xs font-medium"
                >
                  保存部门
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (mode === "org_positions") {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">岗位与职级</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            岗位与职级在 HR 系统独立维护（不随飞书部门名称直接覆盖），关联 B 层岗位类型模板
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                <th className="py-3 px-4">岗位名称</th>
                <th className="py-3 px-4">岗位编码</th>
                <th className="py-3 px-4">所属部门</th>
                <th className="py-3 px-4">AI 岗位分类</th>
                <th className="py-3 px-4">职级范围</th>
                <th className="py-3 px-4 text-right">在岗 / 编制</th>
                <th className="py-3 px-4">状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {positions.map((pos) => (
                <tr
                  key={pos.id}
                  onClick={() => setActivePosition(pos)}
                  className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4 font-medium text-slate-900">{pos.title}</td>
                  <td className="py-3 px-4 font-mono-num text-xs text-slate-500">{pos.code}</td>
                  <td className="py-3 px-4 text-slate-600">{pos.departmentName}</td>
                  <td className="py-3 px-4 text-slate-700">{pos.jobType}</td>
                  <td className="py-3 px-4 font-mono-num text-slate-700">{pos.rankRange}</td>
                  <td className="py-3 px-4 text-right font-mono-num text-slate-800">
                    {pos.currentCount} / {pos.standardHeadcount}
                  </td>
                  <td className="py-3 px-4 text-emerald-600 font-medium text-xs">{pos.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {activePosition && (
          <div className="fixed inset-0 bg-slate-900/35 z-50 flex justify-end" onClick={() => setActivePosition(null)}>
            <div
              className="w-full max-w-md bg-white h-full border-l border-slate-200 p-6 space-y-5 overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{activePosition.title}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {activePosition.code} · {activePosition.departmentName}
                  </div>
                </div>
                <button onClick={() => setActivePosition(null)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">AI 模板归类</span>
                  <span className="font-medium text-slate-900">{activePosition.jobType}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">职级带宽</span>
                  <span className="font-mono-num font-medium text-slate-900">{activePosition.rankRange}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500">编制现状</span>
                  <span className="font-mono-num font-medium text-slate-900">
                    在岗 {activePosition.currentCount} 人 / 核定 {activePosition.standardHeadcount} 人
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Employee Directory
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">员工档案</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            敏感字段默认脱敏展示，查看明文需具备对应角色权限并全程写入审计日志
          </p>
        </div>
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={empSearch}
            onChange={(e) => setEmpSearch(e.target.value)}
            placeholder="搜索姓名、工号、岗位…"
            className="w-full h-9 pl-8 pr-3 rounded-lg bg-white border border-slate-200 text-xs outline-none focus:border-blue-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Dept filter tree */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200/80 p-3 space-y-1">
          <button
            onClick={() => setEmpDeptFilter("all")}
            className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between ${
              empDeptFilter === "all" ? "bg-blue-50 text-blue-700 font-semibold" : "text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> 全部部门
            </span>
            <span className="font-mono-num text-[11px]">{employees.length}</span>
          </button>
          {departments
            .filter((d) => d.parentId !== null)
            .map((d) => (
              <button
                key={d.id}
                onClick={() => setEmpDeptFilter(d.id)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between ${
                  empDeptFilter === d.id
                    ? "bg-blue-50 text-blue-700 font-semibold"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span className="truncate">{d.name}</span>
                <span className="font-mono-num text-[11px] text-slate-400">{d.headcount}</span>
              </button>
            ))}
        </div>

        {/* Employee table */}
        <div className="lg:col-span-9 bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-semibold text-slate-600">
                <th className="py-3 px-4">员工 / 工号</th>
                <th className="py-3 px-4">部门 · 岗位</th>
                <th className="py-3 px-4">职级</th>
                <th className="py-3 px-4">联系方式（脱敏）</th>
                <th className="py-3 px-4">入职日期</th>
                <th className="py-3 px-4">状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {filteredEmployees.map((emp) => (
                <tr
                  key={emp.id}
                  onClick={() => {
                    setSelectedEmployeeId(emp.id);
                    setDrawerEmp(emp);
                    setEmpTab("basic");
                  }}
                  className="hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{emp.name}</div>
                    <div className="text-[11px] font-mono-num text-slate-400">{emp.empNo}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-800">{emp.positionTitle}</div>
                    <div className="text-xs text-slate-500">{emp.departmentName}</div>
                  </td>
                  <td className="py-3 px-4 font-mono-num text-slate-700">{emp.rank}</td>
                  <td className="py-3 px-4 font-mono-num text-xs text-slate-600">
                    {maskPhone(emp.phone)}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-xs text-slate-600">{emp.hireDate}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-xs font-medium ${
                        emp.status === "正式" ? "text-emerald-600" : "text-amber-600"
                      }`}
                    >
                      {emp.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Employee Detail Drawer (6 tabs per V1.0 §3.4) */}
      {drawerEmp && (
        <div
          className="fixed inset-0 bg-slate-900/35 z-50 flex justify-end"
          onClick={() => setDrawerEmp(null)}
        >
          <div
            className="w-full max-w-xl bg-white h-full border-l border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-semibold text-slate-900">{drawerEmp.name}</h2>
                  <span className="text-xs font-mono-num text-slate-500">{drawerEmp.empNo}</span>
                  <span className="text-xs font-medium text-emerald-600">· {drawerEmp.status}</span>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {drawerEmp.departmentName} · {drawerEmp.positionTitle} · {drawerEmp.rank} · 来源：{drawerEmp.source}
                </div>
              </div>
              <button onClick={() => setDrawerEmp(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 pt-3 border-b border-slate-100 flex items-center gap-4 overflow-x-auto text-xs">
              {(
                [
                  ["basic", "基本信息"],
                  ["job", "任职信息"],
                  ["history", "任职历史"],
                  ["edu", "教育工作经历"],
                  ["files", "附件"],
                  ["audit", "操作记录"],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setEmpTab(k)}
                  className={`pb-3 font-medium border-b-2 transition-colors whitespace-nowrap ${
                    empTab === k
                      ? "border-[#2E6CF6] text-[#2E6CF6]"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
              {empTab === "basic" && (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-400">手机号码 & 工作邮箱</div>
                      <div className="font-mono-num text-slate-900 mt-1">
                        {revealedMap[`${drawerEmp.id}-contact`]
                          ? `${drawerEmp.phone} · ${drawerEmp.email}`
                          : `${maskPhone(drawerEmp.phone)} · ${maskEmail(drawerEmp.email)}`}
                      </div>
                    </div>
                    <button
                      onClick={() => handleToggleReveal(drawerEmp, "contact")}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 shrink-0"
                    >
                      {revealedMap[`${drawerEmp.id}-contact`] ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> 隐藏
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" /> {canViewContact ? "查看明文" : "无权限"}
                        </>
                      )}
                    </button>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-400">核定月薪（敏感字段）</div>
                      <div className="font-mono-num text-slate-900 mt-1">
                        {revealedMap[`${drawerEmp.id}-salary`]
                          ? `¥ ${drawerEmp.monthlySalary.toLocaleString()} / 月`
                          : maskSalary(drawerEmp.monthlySalary)}
                      </div>
                    </div>
                    <button
                      onClick={() => handleToggleReveal(drawerEmp, "salary")}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 shrink-0"
                    >
                      {revealedMap[`${drawerEmp.id}-salary`] ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> 隐藏
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" /> {canViewSalary ? "查看明文" : "无薪资权限"}
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                    <div className="p-3 rounded-lg border border-slate-100">
                      <span className="text-slate-400">办公地点</span>
                      <div className="font-medium text-slate-800 mt-1">{drawerEmp.workLocation}</div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-100">
                      <span className="text-slate-400">直属主管</span>
                      <div className="font-medium text-slate-800 mt-1">{drawerEmp.managerName}</div>
                    </div>
                  </div>
                </div>
              )}

              {empTab === "job" && (
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500">当前部门</span>
                    <span className="font-medium text-slate-900">{drawerEmp.departmentName}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500">当前岗位</span>
                    <span className="font-medium text-slate-900">{drawerEmp.positionTitle}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500">职级</span>
                    <span className="font-mono-num font-medium text-slate-900">{drawerEmp.rank}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500">入职日期</span>
                    <span className="font-mono-num font-medium text-slate-900">{drawerEmp.hireDate}</span>
                  </div>
                </div>
              )}

              {empTab === "history" && (
                <div className="space-y-3">
                  {drawerEmp.employmentHistory.map((h) => (
                    <div key={h.id} className="p-3.5 rounded-lg border border-slate-200 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {h.changeType} · {h.positionTitle} ({h.rank})
                        </span>
                        <span className="font-mono-num text-slate-400">{h.effectiveDate}</span>
                      </div>
                      <div className="text-slate-600">
                        {h.departmentName} · {h.note}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {empTab === "edu" && (
                <div className="space-y-3 text-xs">
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="text-slate-400">最高学历</div>
                    <div className="font-medium text-slate-900 mt-1">{drawerEmp.education}</div>
                  </div>
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="text-slate-400">过往履历摘要</div>
                    <div className="text-slate-700 mt-1 leading-relaxed">
                      {drawerEmp.workExperienceSummary}
                    </div>
                  </div>
                </div>
              )}

              {empTab === "files" && (
                <div className="space-y-2">
                  {drawerEmp.attachments.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">暂无员工附件</div>
                  ) : (
                    drawerEmp.attachments.map((f, idx) => (
                      <div key={idx} className="p-3 rounded-lg border border-slate-200 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-medium text-slate-800">
                          <FileText className="w-4 h-4 text-blue-600" />
                          {f.name}
                        </span>
                        <span className="font-mono-num text-slate-400">
                          {f.size} · {f.uploadedAt}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {empTab === "audit" && (
                <div className="space-y-2 text-xs">
                  {drawerEmp.operationLogs.length === 0 ? (
                    <div className="py-8 text-center text-slate-400">暂无变更记录</div>
                  ) : (
                    drawerEmp.operationLogs.map((l, i) => (
                      <div key={i} className="py-2 border-b border-slate-100 flex justify-between gap-4">
                        <span className="text-slate-700">
                          <strong>{l.operator}</strong> · {l.detail}
                        </span>
                        <span className="font-mono-num text-slate-400 shrink-0">{l.time}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
