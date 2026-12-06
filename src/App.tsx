import React from "react";
import { Cloud } from "lucide-react";
import { AIScreeningWorkspace } from "./components/AIScreeningWorkspace";
import { DashboardView } from "./components/DashboardView";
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

function HRPlatformRouter() {
  const {
    cloudLoading,
    isInitialized,
    activePage,
    canAccessPage,
  } = useHRStore();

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
    return <InitializationWizard />;
  }

  const renderPage = () => {
    if (!canAccessPage(activePage)) {
      return (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2 mt-6">
          <h2 className="text-base font-semibold text-slate-900">当前角色无权访问该页面</h2>
          <p className="text-xs text-slate-500">请从左侧可见导航菜单进入授权功能。</p>
        </div>
      );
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
      case "rec_interviews":
      case "rec_offers":
        return <RecruitmentCoreView mode={activePage} />;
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
      case "planning":
      case "training":
      case "performance":
      case "compensation":
      case "employee_relations":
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
