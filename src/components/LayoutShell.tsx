import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Filter,
  GitBranch,
  LayoutDashboard,
  Layers,
  Link2,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useHRStore } from "../context/HRStoreContext";
import { ROLE_META } from "../data/seedData";
import { PageKey, RoleId } from "../types/hr";

interface NavGroup {
  id: string;
  label: string;
  icon: React.ReactNode;
  page?: PageKey;
  planned?: boolean;
  plannedLabel?: string;
  children?: Array<{ page: PageKey; label: string }>;
  dividerBefore?: boolean;
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: "grp-dashboard",
    label: "工作台",
    icon: <LayoutDashboard className="w-[18px] h-[18px]" />,
    page: "dashboard",
  },
  {
    id: "grp-org",
    label: "组织与人事",
    icon: <Users className="w-[18px] h-[18px]" />,
    children: [
      { page: "org_tree", label: "组织架构" },
      { page: "org_positions", label: "岗位与职级" },
      { page: "org_employees", label: "员工档案" },
    ],
  },
  {
    id: "grp-planning",
    label: "人力资源规划",
    icon: <Layers className="w-[18px] h-[18px]" />,
    page: "planning",
    planned: true,
  },
  {
    id: "grp-recruit",
    label: "招聘管理",
    icon: <Briefcase className="w-[18px] h-[18px]" />,
    children: [
      { page: "rec_workbench", label: "招聘工作台" },
      { page: "rec_requisitions", label: "招聘需求" },
      { page: "rec_jobs", label: "岗位与 JD" },
      { page: "rec_talent", label: "人才库" },
      { page: "rec_screening", label: "AI 简历筛选" },
      { page: "rec_pipeline", label: "招聘流程" },
      { page: "rec_interviews", label: "面试管理" },
      { page: "rec_offers", label: "Offer 管理" },
    ],
  },
  {
    id: "grp-training",
    label: "培训管理",
    icon: <TrendingUp className="w-[18px] h-[18px]" />,
    page: "training",
    planned: true,
  },
  {
    id: "grp-performance",
    label: "绩效管理",
    icon: <ClipboardCheck className="w-[18px] h-[18px]" />,
    page: "performance",
    planned: true,
  },
  {
    id: "grp-compensation",
    label: "薪酬管理",
    icon: <Wallet className="w-[18px] h-[18px]" />,
    page: "compensation",
    planned: true,
  },
  {
    id: "grp-er",
    label: "员工关系",
    icon: <UserCheck className="w-[18px] h-[18px]" />,
    page: "employee_relations",
    planned: true,
  },
  {
    id: "grp-workflow",
    label: "审批与流程",
    icon: <ShieldCheck className="w-[18px] h-[18px]" />,
    page: "workflow",
    dividerBefore: true,
  },
  {
    id: "grp-analytics",
    label: "数据报表",
    icon: <BarChart3 className="w-[18px] h-[18px]" />,
    page: "analytics",
  },
  {
    id: "grp-integration",
    label: "系统集成",
    icon: <Link2 className="w-[18px] h-[18px]" />,
    page: "integration",
  },
  {
    id: "grp-settings",
    label: "系统设置",
    icon: <Settings className="w-[18px] h-[18px]" />,
    page: "settings",
  },
  {
    id: "grp-knowledge-base",
    label: "企业知识库",
    icon: <BookOpen className="w-[18px] h-[18px]" />,
    page: "knowledge_base",
    planned: true,
    plannedLabel: "待开发中",
    dividerBefore: true,
  },
];

export const PAGE_LABELS: Record<PageKey, { title: string; breadcrumb: string }> = {
  dashboard: { title: "HR 工作台", breadcrumb: "工作台 / 企业概览" },
  org_tree: { title: "组织架构", breadcrumb: "组织与人事 / 组织架构" },
  org_positions: { title: "岗位与职级", breadcrumb: "组织与人事 / 岗位与职级" },
  org_employees: { title: "员工档案", breadcrumb: "组织与人事 / 员工档案" },
  planning: { title: "人力资源规划", breadcrumb: "人力资源规划" },
  rec_workbench: { title: "招聘工作台", breadcrumb: "招聘管理 / 招聘工作台" },
  rec_requisitions: { title: "招聘需求", breadcrumb: "招聘管理 / 招聘需求" },
  rec_jobs: { title: "岗位与 JD", breadcrumb: "招聘管理 / 岗位与 JD（含 AI 生成）" },
  rec_talent: { title: "人才库", breadcrumb: "招聘管理 / 人才库（含 AI 解析）" },
  rec_screening: { title: "AI 简历筛选工作区", breadcrumb: "招聘管理 / AI 简历筛选" },
  rec_pipeline: { title: "招聘流程看板", breadcrumb: "招聘管理 / 招聘流程" },
  rec_interviews: { title: "面试管理", breadcrumb: "招聘管理 / 面试管理" },
  rec_offers: { title: "Offer 管理", breadcrumb: "招聘管理 / Offer 管理" },
  training: { title: "培训管理", breadcrumb: "培训管理" },
  performance: { title: "绩效管理", breadcrumb: "绩效管理" },
  compensation: { title: "薪酬管理", breadcrumb: "薪酬管理" },
  employee_relations: { title: "员工关系", breadcrumb: "员工关系" },
  workflow: { title: "审批与流程", breadcrumb: "审批与流程" },
  analytics: { title: "数据报表", breadcrumb: "数据报表 / 招聘与人员分析" },
  integration: { title: "系统集成", breadcrumb: "系统集成 / 飞书与模型服务" },
  settings: { title: "系统设置", breadcrumb: "系统设置" },
  knowledge_base: { title: "企业知识库", breadcrumb: "企业知识库 / 制度文档管理（待开发中）" },
};

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const {
    activePage,
    setActivePage,
    currentRole,
    setCurrentRole,
    canAccessPage,
    aiChatOpen,
    setAiChatOpen,
    employees,
    jobs,
    candidates,
    applications,
    approvals,
    setSelectedApplicationId,
    setSelectedEmployeeId,
    setSelectedJobId,
    toastMessage,
  } = useHRStore();

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    "grp-org": true,
    "grp-recruit": true,
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const roleMeta = ROLE_META[currentRole];

  // Global Cmd/Ctrl + K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
        setRoleMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const notifications = useMemo(() => {
    const items: Array<{ id: string; title: string; detail: string; onClick: () => void }> = [];
    const mustPending = applications.filter((a) => a.stage === "待复核");
    mustPending.forEach((a) => {
      const cand = candidates.find((c) => c.id === a.candidateId);
      items.push({
        id: `n-review-${a.id}`,
        title: `AI 建议人工复核 · ${cand?.name || "候选人"}`,
        detail: `岗位：${a.jobTitle}`,
        onClick: () => {
          setSelectedApplicationId(a.id);
          setActivePage("rec_screening");
          setNotifOpen(false);
        },
      });
    });
    const draftJDs = jobs.filter((j) => j.aiContentStatus === "AI 草稿");
    draftJDs.forEach((j) => {
      items.push({
        id: `n-jd-${j.id}`,
        title: `AI JD 草稿待确认 · ${j.title}`,
        detail: `${j.departmentName} · ${j.jdVersion}`,
        onClick: () => {
          setSelectedJobId(j.id);
          setActivePage("rec_jobs");
          setNotifOpen(false);
        },
      });
    });
    const pendingApprovals = approvals.filter((a) => a.status === "待审批");
    pendingApprovals.forEach((ap) => {
      items.push({
        id: `n-apr-${ap.id}`,
        title: ap.title,
        detail: `发起人：${ap.applicant}`,
        onClick: () => {
          setActivePage("workflow");
          setNotifOpen(false);
        },
      });
    });
    return items;
  }, [applications, approvals, candidates, jobs, setActivePage, setSelectedApplicationId, setSelectedJobId]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchedPages = Object.entries(PAGE_LABELS)
      .filter(([key, info]) => canAccessPage(key as PageKey) && (!q || info.title.toLowerCase().includes(q) || info.breadcrumb.toLowerCase().includes(q)))
      .slice(0, 6);

    const matchedJobs = jobs
      .filter((j) => canAccessPage("rec_jobs") && (!q || j.title.toLowerCase().includes(q) || j.departmentName.toLowerCase().includes(q)))
      .slice(0, 4);

    const matchedEmployees = employees
      .filter((e) => canAccessPage("org_employees") && (!q || e.name.toLowerCase().includes(q) || e.positionTitle.toLowerCase().includes(q)))
      .slice(0, 4);

    return { matchedPages, matchedJobs, matchedEmployees };
  }, [searchQuery, jobs, employees, canAccessPage]);

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="min-h-screen flex bg-[#F3F6FB] text-slate-900">
      {/* Left Dark Slate Sidebar */}
      <aside className="w-[236px] shrink-0 bg-[#1D2536] text-slate-300 flex flex-col border-r border-slate-800/60 select-none">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/8">
          <div className="w-8 h-8 rounded-lg bg-[#2E6CF6] flex items-center justify-center text-white shadow-sm shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold tracking-tight text-white whitespace-nowrap truncate">
              HR Management
            </div>
            <div className="text-[11px] text-slate-400 whitespace-nowrap truncate">
              企业人力资源管理平台
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto sidebar-scrollbar px-3 py-4 space-y-1">
          {NAV_GROUPS.map((group) => {
            if (group.children) {
              const visibleChildren = group.children.filter((c) => canAccessPage(c.page));
              if (visibleChildren.length === 0) return null;
              const isOpen = !!expandedGroups[group.id];
              const hasActiveChild = visibleChildren.some((c) => c.page === activePage);
              return (
                <div key={group.id} className="pt-0.5">
                  <button
                    onClick={() => toggleGroup(group.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors ${
                      hasActiveChild
                        ? "text-white bg-white/8"
                        : "text-slate-300 hover:text-white hover:bg-white/6"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                      <span className={hasActiveChild ? "text-blue-400" : "text-slate-400"}>
                        {group.icon}
                      </span>
                      {group.label}
                    </span>
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="mt-1 ml-4 pl-3 border-l border-white/10 space-y-0.5">
                      {visibleChildren.map((child) => {
                        const active = activePage === child.page;
                        return (
                          <button
                            key={child.page}
                            onClick={() => setActivePage(child.page)}
                            className={`w-full text-left px-3 py-2 rounded-lg text-[13px] transition-colors whitespace-nowrap truncate ${
                              active
                                ? "bg-[#2E6CF6] text-white font-medium shadow-sm"
                                : "text-slate-400 hover:text-slate-100 hover:bg-white/6"
                            }`}
                          >
                            {child.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            if (!group.page || !canAccessPage(group.page)) {
              if (!group.planned || currentRole !== "hr_admin") return null;
            }
            const targetPage = group.page!;
            const isActive = activePage === targetPage;
            return (
              <React.Fragment key={group.id}>
                {group.dividerBefore && <div className="my-2.5 border-t border-white/10" />}
                <button
                  onClick={() => setActivePage(targetPage)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors ${
                    isActive
                      ? "bg-[#2E6CF6] text-white shadow-sm"
                      : group.planned
                        ? "text-slate-400/80 hover:text-slate-200 hover:bg-white/5"
                        : "text-slate-300 hover:text-white hover:bg-white/6"
                  }`}
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <span className={isActive ? "text-white" : "text-slate-400"}>
                      {group.icon}
                    </span>
                    {group.label}
                  </span>
                  {group.planned && (
                    <span className="text-[11px] text-slate-500 whitespace-nowrap">
                      {group.plannedLabel || "规划中"}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="px-4 py-3 border-t border-white/8 text-[11px] text-slate-400 flex items-center justify-between">
          <span className="truncate">星云智联 · 第一期</span>
          <span className="text-slate-500 tabular-nums">286人</span>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Global Header Bar */}
        <header className="h-16 bg-white/95 backdrop-blur border-b border-slate-200/80 px-6 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <button
              onClick={() => setSearchOpen(true)}
              className="w-full max-w-[400px] h-10 px-3.5 rounded-full bg-slate-100/90 hover:bg-slate-200/70 border border-slate-200/70 flex items-center justify-between text-[13px] text-slate-500 transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate">搜索员工、岗位、功能…</span>
              </span>
              <span className="text-[11px] text-slate-400 font-mono-num shrink-0 ml-2">⌘K</span>
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setRoleMenuOpen(false);
                }}
                aria-label="待办与通知"
                className="relative w-10 h-10 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-600 transition-colors"
              >
                <Bell className="w-[18px] h-[18px]" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {notifications.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-slate-200 shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">站内消息与待处理</span>
                    <span className="text-xs text-slate-500 tabular-nums">{notifications.length} 条</span>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">暂无待处理提醒</div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={n.onClick}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors"
                        >
                          <div className="text-[13px] font-medium text-slate-800 truncate">{n.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">{n.detail}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Single AI Entry Star Icon (per V1.0 §3.1) */}
            <button
              onClick={() => setAiChatOpen(!aiChatOpen)}
              title="打开全局 AI 对话窗口"
              className={`h-10 px-3 rounded-xl flex items-center gap-1.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                aiChatOpen
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-indigo-50/90 text-indigo-600 hover:bg-indigo-100"
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>AI 对话</span>
            </button>

            {/* User & Role Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setRoleMenuOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 pr-2.5 py-1.5 rounded-xl hover:bg-slate-100 transition-colors"
              >
                {!avatarFailed ? (
                  <img
                    src="/src/assets/images/avatar_hr_admin_1796472324749.jpg"
                    alt={roleMeta.userName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-8 h-8 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-blue-600 text-white text-xs font-semibold flex items-center justify-center">
                    {roleMeta.userName.slice(0, 1)}
                  </div>
                )}
                <div className="text-left leading-tight">
                  <div className="text-[13px] font-semibold text-slate-800 whitespace-nowrap">
                    {roleMeta.userName}
                  </div>
                  <div className="text-[11px] text-slate-500 whitespace-nowrap">{roleMeta.label}</div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {roleMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl border border-slate-200 shadow-lg z-50 p-2">
                  <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400">
                    切换体验角色视图（验证三层权限）
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {(Object.keys(ROLE_META) as RoleId[]).map((rKey) => {
                      const rm = ROLE_META[rKey];
                      const active = rKey === currentRole;
                      return (
                        <button
                          key={rKey}
                          onClick={() => {
                            setCurrentRole(rKey);
                            setRoleMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg transition-colors flex items-start justify-between gap-2 ${
                            active ? "bg-blue-50 text-blue-700" : "hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <div>
                            <div className="text-[13px] font-medium">
                              {rm.userName} · {rm.label}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                              {rm.description}
                            </div>
                          </div>
                          {active && <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Scrollable Workspace */}
        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {/* Global Search Modal (⌘K) */}
      {searchOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] z-50 flex items-start justify-center pt-20 px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="输入页面功能、在招岗位或员工姓名…"
                className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-3 space-y-4">
              <div>
                <div className="px-2 text-[11px] font-medium text-slate-400 mb-1.5">快捷页面导航</div>
                <div className="space-y-0.5">
                  {searchResults.matchedPages.map(([key, info]) => (
                    <button
                      key={key}
                      onClick={() => {
                        setActivePage(key as PageKey);
                        setSearchOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between text-sm"
                    >
                      <span className="font-medium text-slate-800">{info.title}</span>
                      <span className="text-xs text-slate-400">{info.breadcrumb}</span>
                    </button>
                  ))}
                </div>
              </div>

              {searchResults.matchedJobs.length > 0 && (
                <div>
                  <div className="px-2 text-[11px] font-medium text-slate-400 mb-1.5">在招岗位</div>
                  <div className="space-y-0.5">
                    {searchResults.matchedJobs.map((j) => (
                      <button
                        key={j.id}
                        onClick={() => {
                          setSelectedJobId(j.id);
                          setActivePage("rec_jobs");
                          setSearchOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between text-sm"
                      >
                        <span className="font-medium text-slate-800">{j.title}</span>
                        <span className="text-xs text-slate-500">
                          {j.departmentName} · {j.status}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.matchedEmployees.length > 0 && (
                <div>
                  <div className="px-2 text-[11px] font-medium text-slate-400 mb-1.5">在职员工</div>
                  <div className="space-y-0.5">
                    {searchResults.matchedEmployees.map((emp) => (
                      <button
                        key={emp.id}
                        onClick={() => {
                          setSelectedEmployeeId(emp.id);
                          setActivePage("org_employees");
                          setSearchOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 flex items-center justify-between text-sm"
                      >
                        <span className="font-medium text-slate-800">{emp.name}</span>
                        <span className="text-xs text-slate-500">
                          {emp.departmentName} · {emp.positionTitle}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50">
          <div
            className={`px-4 py-2.5 rounded-xl shadow-lg border text-[13px] font-medium flex items-center gap-2 ${
              toastMessage.type === "error"
                ? "bg-rose-600 text-white border-rose-700"
                : toastMessage.type === "info"
                  ? "bg-slate-800 text-white border-slate-700"
                  : "bg-emerald-600 text-white border-emerald-700"
            }`}
          >
            <span>{toastMessage.text}</span>
          </div>
        </div>
      )}
    </div>
  );
}
