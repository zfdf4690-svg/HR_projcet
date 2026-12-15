// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@lark-apaas/client-toolkit/logger", () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock("../../context/HRStoreContext", () => ({
  useHRStore: () => ({ showToast: vi.fn() }),
}));

vi.mock("../../hooks/useEntitlements", () => ({
  useEntitlements: vi.fn(),
}));

vi.mock("../../api", () => ({
  confirmFeishuSync: vi.fn(),
  connectFeishuOrg: vi.fn(),
  downloadFeishuConfirmationSnapshot: vi.fn(),
  fetchDepartments: vi.fn(),
  fetchEmployees: vi.fn(),
  fetchFeishuScopes: vi.fn(),
  fetchFeishuSyncStatus: vi.fn(),
  fetchLatestFeishuConfirmation: vi.fn(),
  rejectFeishuSync: vi.fn(),
  runFeishuFullSync: vi.fn(),
}));

import {
  connectFeishuOrg,
  fetchDepartments,
  fetchEmployees,
  fetchFeishuScopes,
  fetchFeishuSyncStatus,
  fetchLatestFeishuConfirmation,
  runFeishuFullSync,
} from "../../api";
import { useEntitlements } from "../../hooks/useEntitlements";
import { FeishuOrgConnectStep } from "./FeishuOrgConnectStep";

const mockedScopes = vi.mocked(fetchFeishuScopes);
const mockedStatus = vi.mocked(fetchFeishuSyncStatus);
const mockedLatest = vi.mocked(fetchLatestFeishuConfirmation);
const mockedDepartments = vi.mocked(fetchDepartments);
const mockedEmployees = vi.mocked(fetchEmployees);
const mockedFullSync = vi.mocked(runFeishuFullSync);
const mockedConnect = vi.mocked(connectFeishuOrg);
const mockedEntitlements = vi.mocked(useEntitlements);

const scopeItems = [
  { scope: "contact:department.base:readonly", label: "获取部门基础信息", description: "读取部门名称与层级", requiresAdminApproval: false },
  { scope: "contact:department.organize:readonly", label: "获取部门组织架构", description: "读取部门父子关系", requiresAdminApproval: true },
  { scope: "contact:user.base:readonly", label: "获取用户基本信息", description: "读取姓名与头像", requiresAdminApproval: false },
  { scope: "contact:user.employee:readonly", label: "获取用户任职信息", description: "读取在职状态", requiresAdminApproval: true },
  { scope: "contact:user.department:readonly", label: "获取用户部门信息", description: "读取成员所属部门", requiresAdminApproval: false },
];

const disconnectedStatus = {
  status: "disconnected" as const,
  larkAppId: null,
  tenantName: null,
  rootDepartmentId: null,
  lastTokenCheckAt: null,
  lastFullSyncAt: null,
  lastDeltaSyncAt: null,
  lastBatchNo: null,
  initialSyncCompleted: false,
  lastError: null,
  pendingConfirmationId: null,
  requiredScopes: [],
};

function grantRoles(roles: string[]): void {
  mockedEntitlements.mockReturnValue({
    entitlements: { roles } as never,
    loading: false,
    error: null,
  });
}

describe("FeishuOrgConnectStep", () => {
  beforeEach(() => {
    mockedScopes.mockResolvedValue({ items: scopeItems });
    mockedStatus.mockResolvedValue(disconnectedStatus);
    mockedLatest.mockResolvedValue(null);
    mockedConnect.mockResolvedValue({
      ok: true,
      status: "connected",
      tokenExpiresInSeconds: 7200,
      checkedAt: "2026-12-08T10:00:00.000Z",
      message: "已连接飞书组织架构",
      missingScopes: [],
    });
    mockedDepartments.mockResolvedValue([]);
    mockedEmployees.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 100,
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("未连接时展示连接按钮、5 项只读权限与管理员审批提示", async () => {
    grantRoles(["sys_admin"]);
    render(<FeishuOrgConnectStep embedded />);

    await waitFor(() => {
      expect(screen.getByText("获取部门基础信息")).toBeTruthy();
    });
    expect(screen.getByText("获取部门组织架构")).toBeTruthy();
    expect(screen.getByText("获取用户基本信息")).toBeTruthy();
    expect(screen.getByText("获取用户任职信息")).toBeTruthy();
    expect(screen.getByText("获取用户部门信息")).toBeTruthy();
    expect(
      screen.getByText("需管理员审批并配置通讯录权限范围。")
    ).toBeTruthy();
    expect(screen.getAllByText("连接飞书组织架构").length).toBeGreaterThan(0);
  });

  it("非 sys_admin 不展示连接与同步操作", async () => {
    grantRoles(["hrbp"]);
    render(<FeishuOrgConnectStep embedded />);

    await waitFor(() => {
      expect(screen.getByText("获取部门基础信息")).toBeTruthy();
    });
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("全量同步返回 confirmation_required 时展示三段差异与确认动作", async () => {
    grantRoles(["sys_admin"]);
    mockedFullSync.mockResolvedValue({
      batchNo: "FS-BATCH-2",
      mode: "full",
      result: "confirmation_required",
      counts: { added: 0, updated: 0, deactivated: 0, failed: 0, total: 0 },
      requiresConfirmation: true,
      confirmationId: "confirm-1",
      diff: {
        localOnly: [
          { id: "dept-1", code: "D001", name: "演示研发部", path: "/D001" },
        ],
        feishuOnly: [
          { externalId: "od_rd", name: "研发中心", parentExternalId: "0" },
        ],
        changed: [
          {
            id: "dept-2",
            code: "D002",
            name: "市场部",
            changes: { name: { before: "市场部", after: "市场中心" } },
          },
        ],
      },
      message: "检测到组织架构差异，请先确认差异清单",
    });
    render(<FeishuOrgConnectStep embedded />);

    await waitFor(() => {
      expect(screen.getAllByText("连接飞书组织架构").length).toBeGreaterThan(0);
    });
    const button = screen
      .getAllByRole("button")
      .find((item) => item.textContent?.includes("连接飞书组织架构"));
    expect(button).toBeTruthy();
    button?.click();

    await waitFor(() => {
      expect(screen.getByText("演示研发部")).toBeTruthy();
    });
    expect(screen.getByText("研发中心")).toBeTruthy();
    expect(screen.getByText(/市场中心/u)).toBeTruthy();
    expect(screen.getByText("确认替换")).toBeTruthy();
    expect(screen.getByText("暂不")).toBeTruthy();
  });
});
