import React from "react";
import { Cloud, ShieldAlert } from "lucide-react";
import { AIScreeningWorkspace } from "./components/AIScreeningWorkspace";
import { CompensationView } from "./components/CompensationView";
import { DashboardView } from "./components/DashboardView";
import { EmployeeRelationsView } from "./components/EmployeeRelationsView";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { GlobalAIChatFloat } from "./components/GlobalAIChatFloat";
import { InitializationWizard } from "./components/InitializationWizard";
import {
  IntegrationView,
  SystemSettingsView,
} from "./components/IntegrationAndSettingsView";
import { LayoutShell } from "./components/LayoutShell";
import { OrgAndPeopleView } from "./components/OrgAndPeopleView";
import { RecruitmentCoreView } from "./components/RecruitmentCoreView";
import {
  AnalyticsView,
  PlaceholderModuleView,
  WorkflowView,
} from "./components/WorkflowAndAnalyticsView";
import { HRStoreProvider, useHRStore } from "./context/HRStoreContext";
import { useEntitlements } from "./hooks/useEntitlements";
import type { PageKey } from "./types/hr";

const FALLBACK_PAGE_KEYS: PageKey[] = ["dashboard", "settings"];

function NoPermissionPage({ onBack }: { onBack: () => void }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3 mt-6">
      <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
        <ShieldAlert className="w-5 h-5" />
      </div>
      <h2 className="text-base font-semibold text-slate-900">无访问权限</h2>
      <p className="text-xs text-slate-500">
        当前账号没有该模块权限，请联系 HR 负责人或系统管理员
      </p>
      <button
        onClick={onBack}
        className="h-9 px-4 rounded-lg bg-[#2E6CF6] text-white text-[13px] font-medium hover:bg-blue-700 transition-colors"
      >
        返回工作台
      </button>
    </div>
  );
}

function NoRoleGate() {
  return (
    <div className="min-h-screen bg-[#F3F6FB] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-3">
        <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <h1 className="text-xl font-semibold text-slate-900">
          当前账号暂无访问权限
        </h1>
        <p className="text-sm text-slate-600">
          你的飞书账号还没有被分配本应用的角色，无法进入 HR 管理系统。
        </p>
        <p className="text-xs text-slate-500">
          请联系企业管理员在妙搭应用的角色设置中为你的账号分配角色（例如「系统管理员」或「HR
          负责人」），授权后刷新本页即可。
        </p>
      </div>
    </div>
  );
}

function HRPlatformRouter() {
  const {
    cloudLoading,
    isInitialized,
    activePage,
    setActivePage,
  } = useHRStore();
  const { entitlements, loading: entitlementsLoading } = useEntitlements();

  const pageKeys = entitlements?.pageKeys ?? [];
  const entitlementsUnavailable =
    !entitlements || entitlements.roleSource === "unavailable";
  const hasNoRole =
    !entitlementsLoading &&
    !entitlementsUnavailable &&
    (entitlements?.roles.length ?? 0) === 0;
  const canAccessActivePage = entitlementsLoading
    ? true
    : entitlementsUnavailable
      ? FALLBACK_PAGE_KEYS.includes(activePage)
      : pageKeys.includes(activePage);

  if (cloudLoading) {
    return (
      <div className="min-h-screen bg-[#F3F6FB] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-[#2E6CF6] text-white flex items-center justify-center mx-auto animate-pulse">
            <Cloud className="w-5 h-5" />
          </div>
          <div className="text-xs text-slate-500">正在加载工作区数据库…</div>
        </div>
      </div>
    );
  }

  if (!isInitialized) {
    // 无角色的账号（典型是外部飞书用户）保存初始化信息会被服务端 403 拒绝，
    // 直接给出授权提示，不让人白填一遍表单。
    if (hasNoRole) {
      return <NoRoleGate />;
    }
    return <InitializationWizard />;
  }

  const renderPage = () => {
    if (!canAccessActivePage) {
      return <NoPermissionPage onBack={() => setActivePage("dashboard")} />;
    }

    switch (activePage) {
      case "dashboard":
        return <DashboardView />;
      case "org_tree":
      case "org_positions":
      case "org_employees":
        return <OrgAndPeopleView mode={activePage} />;
      case "rec_workbench":
      case "rec_requisitions":
      case "rec_jobs":
      case "rec_talent":
      case "rec_pipeline":
      case "rec_offers":
        return <RecruitmentCoreView mode={activePage} />;
      case "rec_interviews":
        return <RecruitmentCoreView mode="rec_pipeline" />;
      case "rec_screening":
        return <AIScreeningWorkspace />;
      case "workflow":
        return <WorkflowView />;
      case "analytics":
        return <AnalyticsView />;
      case "integration":
        return <IntegrationView />;
      case "settings":
        return <SystemSettingsView />;
      case "compensation":
        return <CompensationView />;
      case "employee_relations":
        return <EmployeeRelationsView />;
      case "planning":
      case "training":
      case "performance":
      case "knowledge_base":
        return <PlaceholderModuleView page={activePage} />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <>
      <LayoutShell>{renderPage()}</LayoutShell>
      <GlobalAIChatFloat />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HRStoreProvider>
        <HRPlatformRouter />
      </HRStoreProvider>
    </ErrorBoundary>
  );
}
