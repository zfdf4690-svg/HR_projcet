import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Info,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { useHRStore } from "../context/HRStoreContext";
import { INITIAL_DEPARTMENTS, INITIAL_ENTERPRISE } from "../data/seedData";
import { authFetch } from "../lib/authFetch";
import { Department, EnterpriseContextField, EnterpriseProfile } from "../types/hr";

const DEFAULT_CHANNELS = [
  "BOSS直聘",
  "猎聘",
  "智联招聘",
  "前程无忧",
  "小红书招聘",
  "抖音招聘",
  "内部推荐",
  "行业社群",
  "官网投递",
  "飞书导入",
  "微信/其他",
];

const INDUSTRY_OPTIONS = [
  "企业级 SaaS 与 AI 协同软件",
  "人工智能 / 大模型",
  "互联网 / 电商零售",
  "智能制造 / 工业硬件",
  "金融科技 / 专业服务",
  "生物医药 / 医疗健康",
  "教育培训 / 文娱传媒",
  "其他行业",
];

const SCALE_OPTIONS = [
  "50人以下",
  "50–100人",
  "100–500 人",
  "500–1000人",
  "1000人以上",
];

const NATURE_OPTIONS = [
  "民营企业",
  "国有企业 / 央企",
  "外资 / 合资企业",
  "上市公司",
  "创业公司",
  "事业单位 / 社会组织",
];

const STAGE_OPTIONS = ["初创期", "成长期", "成熟期", "已上市"];

const PROVINCE_CITIES: Record<string, string[]> = {
  北京市: ["北京市"],
  上海市: ["上海市"],
  浙江省: ["杭州市", "宁波市", "温州市", "嘉兴市", "绍兴市"],
  江苏省: ["南京市", "苏州市", "无锡市", "常州市", "南通市"],
  广东省: ["深圳市", "广州市", "珠海市", "佛山市", "东莞市"],
  四川省: ["成都市", "绵阳市"],
  湖北省: ["武汉市", "宜昌市"],
  陕西省: ["西安市"],
  福建省: ["厦门市", "福州市", "泉州市"],
  山东省: ["青岛市", "济南市", "烟台市"],
  湖南省: ["长沙市"],
  重庆市: ["重庆市"],
  天津市: ["天津市"],
  安徽省: ["合肥市"],
  河南省: ["郑州市"],
  海外及远程: ["远程办公", "海外分部"],
};

const WHY_INFO_ITEMS = [
  {
    icon: Building2,
    title: "建立企业画像",
    desc: "帮助 HR 系统更好地了解你的企业",
  },
  {
    icon: Cpu,
    title: "让 AI 理解业务",
    desc: "为 AI 招聘等功能提供企业背景参考",
  },
  {
    icon: TrendingUp,
    title: "提升招聘与人力分析准确度",
    desc: "提供更精准的数据支持",
  },
];

export function InitializationWizard() {
  const {
    enterprise,
    departments,
    seedingCloud,
    seedWorkspaceToCloud,
    deferInitializationWizard,
    completeInitializationWizard,
    recordSkillExecution,
    toastMessage,
    showToast,
  } = useHRStore();

  const [draft, setDraft] = useState<EnterpriseProfile>(() => {
    const cloned: EnterpriseProfile = JSON.parse(JSON.stringify(enterprise));
    let inferredProvince = cloned.province || "";
    let inferredCity = cloned.city || "";
    if (!inferredProvince && cloned.location) {
      for (const [prov, cities] of Object.entries(PROVINCE_CITIES)) {
        const matchedCity = cities.find((c) =>
          cloned.location.includes(c.replace(/[市省]$/, ""))
        );
        if (matchedCity || cloned.location.includes(prov.replace(/[市省]$/, ""))) {
          inferredProvince = prov;
          inferredCity = matchedCity || cities[0] || "";
          break;
        }
      }
    }
    return {
      ...cloned,
      province: inferredProvince,
      city: inferredCity,
      recruitingChannels:
        enterprise.recruitingChannels && enterprise.recruitingChannels.length > 0
          ? enterprise.recruitingChannels
          : [...DEFAULT_CHANNELS],
    };
  });

  const [deptDraft, setDeptDraft] = useState<Department[]>(() =>
    departments.length > 0
      ? JSON.parse(JSON.stringify(departments))
      : JSON.parse(JSON.stringify(INITIAL_DEPARTMENTS))
  );

  const [rawNotes, setRawNotes] = useState(() => {
    const main = enterprise.fields.find((f) => f.key === "mainBusiness")?.value || "";
    return main;
  });

  const [customIndustryMode, setCustomIndustryMode] = useState(() =>
    Boolean(enterprise.industry && !INDUSTRY_OPTIONS.includes(enterprise.industry))
  );

  const [showProfileFields, setShowProfileFields] = useState(false);
  const [showOrgChannels, setShowOrgChannels] = useState(false);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [missingHints, setMissingHints] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [newDeptName, setNewDeptName] = useState("");
  const [newChannel, setNewChannel] = useState("");

  const activeDeptCount = deptDraft.filter((d) => d.status === "启用").length;
  const activeChannels = draft.recruitingChannels || [];

  const availableCities = useMemo(() => {
    if (!draft.province) return [];
    return PROVINCE_CITIES[draft.province] || [];
  }, [draft.province]);

  // Compute completion percentage dynamically (baseline 15% like reference mockup)
  const completionPercent = useMemo(() => {
    const checks = [
      Boolean(draft.name.trim()),
      Boolean(draft.shortName?.trim()),
      Boolean(draft.industry.trim()),
      Boolean(draft.scale.trim()),
      Boolean(draft.location.trim()),
      Boolean(draft.companyNature?.trim()),
      Boolean(rawNotes.trim()),
    ];
    const filled = checks.filter(Boolean).length;
    return Math.min(100, Math.max(15, Math.round(15 + (filled / checks.length) * 85)));
  }, [draft, rawNotes]);

  const updateField = (
    key: EnterpriseContextField["key"],
    value: string,
    source: EnterpriseContextField["source"] = "manual"
  ) => {
    setDraft((prev) => ({
      ...prev,
      fields: prev.fields.map((f) =>
        f.key === key
          ? {
              ...f,
              value,
              status: value.trim() ? "confirmed" : "missing",
              source,
            }
          : f
      ),
    }));
  };

  const handleProvinceChange = (province: string) => {
    const cities = PROVINCE_CITIES[province] || [];
    const nextCity = cities[0] || "";
    const combinedLocation = nextCity
      ? province === nextCity
        ? nextCity
        : `${province} · ${nextCity}`
      : province;
    setDraft((prev) => ({
      ...prev,
      province,
      city: nextCity,
      location: combinedLocation,
    }));
  };

  const handleCityChange = (city: string) => {
    setDraft((prev) => {
      const province = prev.province || "";
      const combinedLocation = province
        ? province === city
          ? city
          : `${province} · ${city}`
        : city;
      return {
        ...prev,
        city,
        location: combinedLocation,
      };
    });
  };

  const handleApplySampleTemplate = () => {
    setCustomIndustryMode(false);
    setDraft((prev) => ({
      ...INITIAL_ENTERPRISE,
      feishuConnected: prev.feishuConnected,
      currentVersion: "Ctx-v1.0",
      recruitingChannels: prev.recruitingChannels?.length
        ? prev.recruitingChannels
        : [...DEFAULT_CHANNELS],
      fields: INITIAL_ENTERPRISE.fields.map((f) => ({
        ...f,
        status: "confirmed",
      })),
    }));
    setRawNotes(
      "星云智联专注企业级 SaaS 与 AI 协同软件，主打星云Flow协同与AI知识库，服务 100–2000 人制造业及科技企业，注重务实自驱与结果可量化。"
    );
    showToast("已填入参考示例资料，可直接保存或按需修改", "info");
  };

  const handleAiExtract = async () => {
    if (!draft.name.trim()) {
      showToast("请先填写企业名称", "error");
      return;
    }
    const extractInput =
      rawNotes.trim() ||
      `${draft.name}，所属行业：${draft.industry}，人员规模：${draft.scale}，办公地点：${draft.location}`;

    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await authFetch("/api/ai/context-extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: draft.name,
          industry: draft.industry,
          scale: draft.scale,
          location: draft.location,
          stage: draft.stage || "成长期",
          rawNotes: extractInput,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiError(data.error || "AI 整理失败");
        recordSkillExecution({
          taskType: "企业画像采集",
          targetName: draft.name,
          model: "gemini-4-hydrogen",
          promptVersion: "ctx-extract-v1.1",
          status: "已失败",
          errorMessage: data.error,
        });
        return;
      }

      setDraft((prev) => ({
        ...prev,
        fields: prev.fields.map((f) => {
          const extracted = data[f.key];
          if (typeof extracted === "string" && extracted.trim()) {
            return { ...f, value: extracted, status: "confirmed", source: "ai_extract" };
          }
          return f;
        }),
      }));
      if (Array.isArray(data.missingHints)) {
        setMissingHints(data.missingHints);
      }
      setShowProfileFields(true);
      recordSkillExecution({
        taskType: "企业画像采集",
        targetName: draft.name,
        model: data.meta?.model || "gemini-4-hydrogen",
        promptVersion: data.meta?.promptVersion || "ctx-extract-v1.1",
        status: "已完成",
      });
      showToast("AI 已提炼业务画像，未提及信息已留白防幻觉");
    } catch {
      setAiError("网络异常，请检查服务运行状态");
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddDepartment = () => {
    const name = newDeptName.trim();
    if (!name) return;
    if (deptDraft.some((d) => d.name === name)) {
      setNewDeptName("");
      return;
    }
    const newDept: Department = {
      id: `dept-custom-${Date.now().toString(36)}`,
      code: `ORG-${String(deptDraft.length + 1).padStart(3, "0")}`,
      name,
      parentId: deptDraft[0]?.id || null,
      leaderName: "待指定",
      headcount: 10,
      status: "启用",
      effectiveDate: new Date().toISOString().slice(0, 10),
      description: "企业初始化新增部门",
      changeLogs: [
        {
          date: new Date().toISOString().slice(0, 10),
          operator: "系统初始化",
          action: "新增部门",
        },
      ],
    };
    setDeptDraft((prev) => [...prev, newDept]);
    setNewDeptName("");
  };

  const handleToggleChannel = (ch: string) => {
    setDraft((prev) => {
      const curr = prev.recruitingChannels || [];
      const next = curr.includes(ch) ? curr.filter((x) => x !== ch) : [...curr, ch];
      return { ...prev, recruitingChannels: next };
    });
  };

  const handleAddCustomChannel = () => {
    const ch = newChannel.trim();
    if (!ch) return;
    setDraft((prev) => {
      const curr = prev.recruitingChannels || [];
      if (curr.includes(ch)) return prev;
      return { ...prev, recruitingChannels: [...curr, ch] };
    });
    setNewChannel("");
  };

  const buildPreparedEnterprise = (): EnterpriseProfile => ({
    ...draft,
    stage: draft.stage.trim() || "成长期",
    fields: draft.fields.map((f) => {
      if (f.key === "mainBusiness" && !f.value.trim() && rawNotes.trim()) {
        return {
          ...f,
          value: rawNotes.trim(),
          status: "confirmed",
          source: "manual",
        };
      }
      return {
        ...f,
        status: f.value.trim() ? "confirmed" : "missing",
      };
    }),
  });

  const handleDefer = async () => {
    if (saving || seedingCloud) return;
    setSaving(true);
    try {
      await deferInitializationWizard(buildPreparedEnterprise(), deptDraft);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存进度失败", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || seedingCloud) return;
    setFormError(null);

    if (!draft.name.trim()) {
      setFormError("请填写企业名称");
      return;
    }
    if (!draft.industry.trim()) {
      setFormError("请选择或填写所属行业");
      return;
    }
    if (!draft.scale.trim()) {
      setFormError("请选择企业规模");
      return;
    }
    if (!draft.location.trim()) {
      setFormError("请选择企业所在地");
      return;
    }
    if (!rawNotes.trim() && !draft.fields.some((f) => f.value.trim())) {
      setFormError("请简要填写企业业务简介");
      return;
    }

    setSaving(true);
    try {
      await completeInitializationWizard(buildPreparedEnterprise(), deptDraft, "dashboard");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存企业信息失败", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#EDF3FC] via-[#F2F6FD] to-[#E2ECFB] flex items-center justify-center p-4 sm:p-8">
      {/* Subtle Ambient Background Arcs */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        className="pointer-events-none fixed inset-0 w-full h-full object-cover opacity-70"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="bgWaveA" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#DCE7FA" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#EEF4FD" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="bgWaveB" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D3E2FA" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#F5F8FE" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle cx="1280" cy="180" r="420" fill="url(#bgWaveB)" />
        <circle cx="140" cy="760" r="380" fill="url(#bgWaveA)" />
        <path
          d="M0 240 Q 380 80 780 260 T 1440 160 L 1440 0 L 0 0 Z"
          fill="#E5EEFC"
          fillOpacity="0.45"
        />
      </svg>

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-[980px] bg-white rounded-[24px] shadow-[0_24px_64px_-16px_rgba(30,64,175,0.12)] border border-white/90 overflow-hidden"
      >
        {/* Top Hero Header with Soft Translucent Cityscape */}
        <div className="relative px-7 sm:px-9 pt-7 pb-6 bg-gradient-to-b from-[#F8FBFF] to-white border-b border-slate-100/90 overflow-hidden">
          {/* Architectural Building Silhouette Illustration (Top-Right) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 380 150"
            className="pointer-events-none absolute right-2 bottom-0 w-[300px] sm:w-[360px] h-[130px] opacity-85 hidden sm:block"
          >
            <defs>
              <linearGradient id="bldgLight" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#C7DCFD" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#EFF5FF" stopOpacity="0.15" />
              </linearGradient>
              <linearGradient id="bldgMid" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#DCE9FE" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#F6F9FF" stopOpacity="0.1" />
              </linearGradient>
            </defs>
            <ellipse cx="170" cy="126" rx="140" ry="38" fill="#E8F0FD" fillOpacity="0.55" />
            <rect x="65" y="94" width="38" height="46" rx="2" fill="url(#bldgMid)" />
            <rect x="74" y="103" width="20" height="4" rx="1" fill="#FFFFFF" fillOpacity="0.7" />
            <rect x="115" y="56" width="54" height="84" rx="3" fill="url(#bldgLight)" />
            <rect x="125" y="68" width="34" height="6" rx="1.5" fill="#FFFFFF" fillOpacity="0.85" />
            <rect x="125" y="81" width="34" height="6" rx="1.5" fill="#FFFFFF" fillOpacity="0.85" />
            <rect x="125" y="94" width="34" height="6" rx="1.5" fill="#FFFFFF" fillOpacity="0.85" />
            <rect x="125" y="107" width="34" height="6" rx="1.5" fill="#FFFFFF" fillOpacity="0.85" />
            <polygon points="184,30 238,16 238,140 184,140" fill="url(#bldgLight)" />
            <polygon points="238,16 270,32 270,140 238,140" fill="url(#bldgMid)" />
            <rect x="195" y="42" width="32" height="7" rx="1.5" fill="#FFFFFF" fillOpacity="0.88" />
            <rect x="195" y="57" width="32" height="7" rx="1.5" fill="#FFFFFF" fillOpacity="0.88" />
            <rect x="195" y="72" width="32" height="7" rx="1.5" fill="#FFFFFF" fillOpacity="0.88" />
            <rect x="195" y="87" width="32" height="7" rx="1.5" fill="#FFFFFF" fillOpacity="0.88" />
            <rect x="282" y="64" width="46" height="76" rx="3" fill="url(#bldgMid)" />
            <rect x="292" y="76" width="26" height="5" rx="1" fill="#FFFFFF" fillOpacity="0.75" />
            <rect x="292" y="88" width="26" height="5" rx="1" fill="#FFFFFF" fillOpacity="0.75" />
          </svg>

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shadow-xs shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <span className="text-[14px] font-semibold text-slate-800 tracking-tight">
                  企业 HR 初始化向导
                </span>
              </div>

              <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight mt-3.5 text-balance">
                先认识一下你的企业
              </h1>
              <p className="text-[13.5px] text-slate-500 mt-1.5 leading-relaxed">
                完善企业信息，帮助 HR 系统理解业务背景，建立专属的人力资源管理基础。
              </p>
            </div>

            <button
              type="button"
              onClick={seedWorkspaceToCloud}
              disabled={seedingCloud || saving}
              className="px-3.5 py-2 rounded-xl border border-slate-200/90 bg-white/90 hover:bg-white hover:border-blue-300 disabled:opacity-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 shrink-0 shadow-xs transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>{seedingCloud ? "正在导入…" : "导入示例体验"}</span>
            </button>
          </div>

          {/* Step Progress Bar */}
          <div className="relative z-10 mt-6 flex items-center gap-4">
            <span className="text-[13px] font-semibold text-slate-800 whitespace-nowrap shrink-0">
              第 1 步 · 企业信息
            </span>
            <div className="flex-1 h-2 bg-slate-200/75 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
                style={{ width: `${completionPercent}%` }}
              />
            </div>
            <span className="text-[13px] font-medium text-slate-500 tabular-nums whitespace-nowrap shrink-0">
              {completionPercent}%
            </span>
          </div>
        </div>

        {/* Two-Column Main Content Body */}
        <div className="p-7 sm:p-9 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left Main Form Column */}
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#2563EB]" />
                <h2 className="text-[15px] font-bold text-slate-900">企业基础信息</h2>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setShowProfileFields((v) => !v)}
                  className="text-slate-500 hover:text-slate-800 transition-colors whitespace-nowrap"
                >
                  {showProfileFields ? "收起明细字段" : "展开明细字段"}
                </button>
                <button
                  type="button"
                  onClick={handleAiExtract}
                  disabled={aiLoading}
                  className="font-medium text-[#2563EB] hover:text-blue-700 disabled:opacity-50 flex items-center gap-1 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aiLoading ? "AI 整理中…" : "AI 整理画像"}</span>
                </button>
              </div>
            </div>

            {/* 2-Column Grid of Core Enterprise Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  企业名称 <span className="text-rose-500">*</span>
                </span>
                <input
                  value={draft.name}
                  placeholder="请输入企业工商登记名称"
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/10 outline-none transition-all"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-slate-700">企业简称</span>
                <input
                  value={draft.shortName || ""}
                  placeholder="例如：简毅科技"
                  onChange={(e) => setDraft({ ...draft, shortName: e.target.value })}
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/10 outline-none transition-all"
                />
              </label>

              <div className="space-y-1.5">
                <label className="block text-[13px] font-medium text-slate-700">
                  所属行业 <span className="text-rose-500">*</span>
                </label>
                {!customIndustryMode ? (
                  <select
                    value={
                      draft.industry && !INDUSTRY_OPTIONS.includes(draft.industry)
                        ? "__custom__"
                        : draft.industry
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "其他行业") {
                        setCustomIndustryMode(true);
                        setDraft({ ...draft, industry: "" });
                      } else {
                        setDraft({ ...draft, industry: val });
                      }
                    }}
                    className={`w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/10 outline-none transition-all ${
                      draft.industry ? "text-slate-900" : "text-slate-400"
                    }`}
                  >
                    <option value="">请选择所属行业</option>
                    {INDUSTRY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt} className="text-slate-900">
                        {opt}
                      </option>
                    ))}
                    {draft.industry && !INDUSTRY_OPTIONS.includes(draft.industry) && (
                      <option value="__custom__" className="text-slate-900">
                        {draft.industry}
                      </option>
                    )}
                  </select>
                ) : (
                  <div className="flex gap-1.5">
                    <input
                      value={draft.industry}
                      placeholder="输入所属行业"
                      onChange={(e) => setDraft({ ...draft, industry: e.target.value })}
                      className="flex-1 h-10 px-3 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setCustomIndustryMode(false)}
                      className="px-2.5 h-10 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 shrink-0"
                    >
                      列表
                    </button>
                  </div>
                )}
              </div>

              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-slate-700">
                  企业规模 <span className="text-rose-500">*</span>
                </span>
                <select
                  value={draft.scale}
                  onChange={(e) => setDraft({ ...draft, scale: e.target.value })}
                  className={`w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/10 outline-none transition-all ${
                    draft.scale ? "text-slate-900" : "text-slate-400"
                  }`}
                >
                  <option value="">请选择企业规模</option>
                  {SCALE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} className="text-slate-900">
                      {opt}
                    </option>
                  ))}
                  {draft.scale && !SCALE_OPTIONS.includes(draft.scale) && (
                    <option value={draft.scale} className="text-slate-900">
                      {draft.scale}
                    </option>
                  )}
                </select>
              </label>

              <div className="space-y-1.5">
                <span className="block text-[13px] font-medium text-slate-700">
                  企业所在地 <span className="text-rose-500">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    aria-label="省份"
                    value={draft.province || ""}
                    onChange={(e) => handleProvinceChange(e.target.value)}
                    className={`w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:border-[#2563EB] outline-none ${
                      draft.province ? "text-slate-900" : "text-slate-400"
                    }`}
                  >
                    <option value="">省份</option>
                    {Object.keys(PROVINCE_CITIES).map((prov) => (
                      <option key={prov} value={prov} className="text-slate-900">
                        {prov}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="城市"
                    value={draft.city || ""}
                    disabled={!draft.province}
                    onChange={(e) => handleCityChange(e.target.value)}
                    className={`w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:border-[#2563EB] outline-none disabled:bg-slate-50 ${
                      draft.city ? "text-slate-900" : "text-slate-400"
                    }`}
                  >
                    <option value="">城市</option>
                    {availableCities.map((c) => (
                      <option key={c} value={c} className="text-slate-900">
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-slate-700">企业官网（选填）</span>
                <input
                  value={draft.website || ""}
                  placeholder="https://"
                  onChange={(e) => setDraft({ ...draft, website: e.target.value })}
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/10 outline-none transition-all"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-slate-700">企业性质</span>
                <select
                  value={draft.companyNature || ""}
                  onChange={(e) => setDraft({ ...draft, companyNature: e.target.value })}
                  className={`w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/10 outline-none transition-all ${
                    draft.companyNature ? "text-slate-900" : "text-slate-400"
                  }`}
                >
                  <option value="">请选择企业性质</option>
                  {NATURE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} className="text-slate-900">
                      {opt}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-slate-700">发展阶段</span>
                <select
                  value={draft.stage || "成长期"}
                  onChange={(e) => setDraft({ ...draft, stage: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/10 outline-none transition-all"
                >
                  {STAGE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} className="text-slate-900">
                      {opt}
                    </option>
                  ))}
                  {draft.stage && !STAGE_OPTIONS.includes(draft.stage) && (
                    <option value={draft.stage} className="text-slate-900">
                      {draft.stage}
                    </option>
                  )}
                </select>
              </label>
            </div>

            {/* Full-Width Business Intro Textarea */}
            <div className="space-y-1.5 pt-1">
              <label className="block text-[13px] font-medium text-slate-700">
                企业业务简介 <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <textarea
                  rows={4}
                  maxLength={500}
                  value={rawNotes}
                  placeholder="请简要介绍企业主营业务、核心产品或服务、主要客户群体……"
                  onChange={(e) => setRawNotes(e.target.value)}
                  className="w-full p-3.5 pb-7 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/10 outline-none transition-all resize-none"
                />
                <span className="absolute right-3.5 bottom-2.5 text-[11px] text-slate-400 tabular-nums">
                  {rawNotes.length} / 500
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 pt-0.5">
                <Info className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                <span>这部分信息将用于构建企业画像，辅助 AI 生成招聘 JD、理解岗位要求及人才匹配。</span>
              </div>

              {aiError && (
                <div className="text-xs text-rose-600 pt-1">
                  {aiError}（不影响直接提交保存）
                </div>
              )}
              {missingHints.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200/80 text-xs text-amber-800 space-y-0.5 mt-2">
                  <div className="font-medium">可补充要点（AI 未自动编造）：</div>
                  {missingHints.map((h, i) => (
                    <div key={i}>· {h}</div>
                  ))}
                </div>
              )}
            </div>

            {/* Optional Expanded Structured Profile Fields */}
            {showProfileFields && (
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3">
                <div className="text-xs font-semibold text-slate-700">
                  结构化业务画像（可选微调，留空字段不编造）
                </div>
                <div className="space-y-2.5">
                  {draft.fields.map((f) => (
                    <label key={f.key} className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600">{f.label}</span>
                      <input
                        value={f.value}
                        placeholder={`请输入${f.label}…`}
                        onChange={(e) => updateField(f.key, e.target.value, "manual")}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:border-[#2563EB] outline-none"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Collapsible Defaults: Departments & Recruiting Channels */}
            <div className="rounded-xl border border-slate-200/90 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowOrgChannels((v) => !v)}
                className="w-full px-4 py-3 bg-slate-50/70 hover:bg-slate-50 flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div>
                  <div className="text-xs font-medium text-slate-800">
                    部门清单与常用招聘渠道（已预设默认值）
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    已启用 {activeDeptCount} 个常用部门 · {activeChannels.length} 个主流招聘渠道
                  </div>
                </div>
                <span className="text-xs text-[#2563EB] font-medium flex items-center gap-1 shrink-0 whitespace-nowrap">
                  {showOrgChannels ? "收起" : "调整"}
                  {showOrgChannels ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>

              {showOrgChannels && (
                <div className="p-4 border-t border-slate-200/80 space-y-4 bg-white">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-slate-700">所属部门</div>
                    <div className="flex flex-wrap gap-1.5">
                      {deptDraft.map((d) => {
                        const active = d.status === "启用";
                        return (
                          <div
                            key={d.id}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs ${
                              active
                                ? "border-blue-200 bg-blue-50/70 text-blue-800"
                                : "border-slate-200 bg-slate-50 text-slate-400 line-through"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setDeptDraft((prev) =>
                                  prev.map((item) =>
                                    item.id === d.id
                                      ? { ...item, status: active ? "停用" : "启用" }
                                      : item
                                  )
                                )
                              }
                            >
                              {d.name}
                            </button>
                            {d.id.startsWith("dept-custom-") && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDeptDraft((prev) => prev.filter((item) => item.id !== d.id))
                                }
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input
                        value={newDeptName}
                        onChange={(e) => setNewDeptName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddDepartment();
                          }
                        }}
                        placeholder="输入补充部门名称…"
                        className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 text-xs focus:border-[#2563EB] outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddDepartment}
                        className="px-3 h-8 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" /> 添加
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <div className="text-xs font-medium text-slate-700">常用招聘渠道</div>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(new Set([...DEFAULT_CHANNELS, ...activeChannels])).map((ch) => {
                        const checked = activeChannels.includes(ch);
                        return (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => handleToggleChannel(ch)}
                            className={`px-2.5 py-1 rounded-lg border text-xs flex items-center gap-1 transition-colors ${
                              checked
                                ? "border-blue-200 bg-blue-50/70 text-blue-800"
                                : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                            }`}
                          >
                            <span>{ch}</span>
                            {checked && <Check className="w-3 h-3 text-blue-600" />}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input
                        value={newChannel}
                        onChange={(e) => setNewChannel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomChannel();
                          }
                        }}
                        placeholder="补充其他渠道…"
                        className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 text-xs focus:border-[#2563EB] outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomChannel}
                        className="px-3 h-8 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap"
                      >
                        添加
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Info Sidebar Card */}
          <aside className="lg:col-span-4 bg-[#F4F7FC] rounded-2xl p-6 space-y-5 border border-slate-200/50">
            <h3 className="text-[15px] font-bold text-slate-900">为什么需要这些信息？</h3>

            <div className="space-y-5">
              {WHY_INFO_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-full bg-[#E5EEFE] text-[#2563EB] flex items-center justify-center shrink-0">
                      <Icon className="w-[18px] h-[18px]" />
                    </div>
                    <div className="min-w-0 pt-0.5">
                      <div className="text-[13.5px] font-semibold text-slate-900">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {item.desc}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">想快速预览填表效果？</span>
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  handleApplySampleTemplate();
                }}
                disabled={saving || seedingCloud}
                className="font-medium text-[#2563EB] hover:text-blue-700 transition-colors whitespace-nowrap"
              >
                填入参考示例
              </button>
            </div>
          </aside>
        </div>

        {/* Form Error Banner */}
        {formError && (
          <div className="mx-7 sm:mx-9 mb-4 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {formError}
          </div>
        )}

        {/* Footer Bar */}
        <div className="px-7 sm:px-9 py-4 bg-white border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
            <span>信息仅用于本企业 HR 管理，可在系统设置中随时修改。</span>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <button
              type="button"
              onClick={handleDefer}
              disabled={saving || seedingCloud}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs sm:text-sm font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              稍后完善
            </button>
            <button
              type="submit"
              disabled={saving || seedingCloud}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs sm:text-sm font-medium flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <span>{saving ? "保存中…" : "保存并继续"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </form>

      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50">
          <div
            className={`px-4 py-2.5 rounded-xl shadow-lg border text-[13px] font-medium ${
              toastMessage.type === "error"
                ? "bg-rose-600 text-white border-rose-700"
                : toastMessage.type === "info"
                  ? "bg-slate-800 text-white border-slate-700"
                  : "bg-emerald-600 text-white border-emerald-700"
            }`}
          >
            {toastMessage.text}
          </div>
        </div>
      )}
    </div>
  );
}
