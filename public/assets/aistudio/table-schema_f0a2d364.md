# 招聘系统表结构规格（完整定义，不依赖任何外部模板）

本文件是**唯一的结构真相来源**。所有表、字段、字段选项、关联关系、看板组件都在这里完整定义，按本文件从零建库即可得到一套完整可用的招聘数据底座。

不依赖任何飞书模板库、不需要访问任何外部 Base token。

---

## 一、四张表的建表顺序

顺序不能颠倒，因为 link 关联字段依赖被关联表已存在：

```text
1. 岗位管理     ← 主表，先建
2. 候选人管理   ← 建完后加 link 关联到岗位管理
3. 面试题库     ← 建完后加 link 关联到岗位管理
4. 面试安排     ← 建完后加 link 关联到候选人管理和面试题库
```

新建 Base 时会自动生成一张名为「数据表」的空表，四张表建完后删掉它。

---

## 二、岗位管理表

### 建表命令（首批字段）

```bash
lark-cli base +table-create --base-token <NB> --name "岗位管理" --fields '[
  {"name":"岗位名称","type":"text"},
  {"name":"所属部门","type":"select","multiple":true,"options":[{"name":"待配置","hue":"Gray"}]},
  {"name":"工作城市","type":"text"},
  {"name":"用工类型","type":"select","options":[{"name":"全职"},{"name":"兼职"},{"name":"实习"},{"name":"外包"}]},
  {"name":"招聘人数","type":"number"},
  {"name":"汇报对象","type":"text"},
  {"name":"岗位职责","type":"text"},
  {"name":"任职要求","type":"text"},
  {"name":"加分项","type":"text"},
  {"name":"隐性规则","type":"text"},
  {"name":"招聘状态","type":"select","options":[{"name":"待发布","hue":"Gray"},{"name":"招聘中","hue":"Green"},{"name":"暂停招聘","hue":"Orange"},{"name":"已完成","hue":"Blue"}]}
]' --as user
```

> 「所属部门」为多选字段（`multiple: true`），初始仅一个占位选项；建岗时由 recruit-jd 按「行业 → 企业背景 → 部门清单确认」流程动态添加选项（select 写入不存在的选项会报 800030005 not_found，必须先加选项再写记录）。「工作城市」为 text 自由文本，建岗时问答确认（城市+区域）。已取消「品牌线」「职级」两个字段。

### 补充字段（建表后逐个加）

```bash
lark-cli base +field-create --base-token <NB> --table-id <岗位表ID> --json '{"field_name":"创建时间","type":"created_at"}' --as user
lark-cli base +field-create --base-token <NB> --table-id <岗位表ID> --json '{"field_name":"更新时间","type":"updated_at"}' --as user
lark-cli base +field-create --base-token <NB> --table-id <岗位表ID> --json '{"field_name":"创建人","type":"created_by"}' --as user
lark-cli base +field-create --base-token <NB> --table-id <岗位表ID> --json '{"field_name":"招聘需求文档","type":"attachment"}' --as user
```

「候选人」字段不用手动建，建候选人表的 link 字段时会自动生成反向字段。

### 字段清单

| 字段名 | 类型 | 说明 |
| --- | --- | --- |
| 岗位名称 | text | 必填 |
| 所属部门 | select(多选) | **选项由建岗沟通生成**，行业→企业背景→部门清单确认后动态添加 |
| 工作城市 | text | **问答确认填写**（城市+区域），不预设列表 |
| 用工类型 | select | 全职/兼职/实习/外包 |
| 招聘人数 | number | 正整数 |
| 汇报对象 | text | 上级岗位名 |
| 岗位职责 | text | 多行，\n换行 |
| 任职要求 | text | 多行 |
| 加分项 | text | 多行 |
| 隐性规则 | text | **JD确认时的筛选配置 JSON：评分权重 + Must一票否决项 + 薪资/经验细节**；由 recruit-jd 落库时写入，recruit-screen 读它做 Must 校验与权重评分，recruit-interview 读它出题 |
| 招聘需求文档 | attachment | **jd.md 招聘需求文档附件**（显性 JD + 隐性规则 + 沟通记录），recruit-jd 落库岗位后上传，HR 在表中可直接打开 |
| 招聘状态 | select | 待发布/招聘中/暂停招聘/已完成 |
| 创建时间 | created_at | 系统自动 |
| 更新时间 | updated_at | 系统自动 |
| 创建人 | created_by | 系统自动 |
| 候选人 | link | 反向自动生成 |

---

## 三、候选人管理表

### 建表命令（首批字段）

```bash
lark-cli base +table-create --base-token <NB> --name "候选人管理" --fields '[
  {"name":"候选人姓名","type":"text"},
  {"name":"联系电话","type":"text"},
  {"name":"邮箱","type":"text"},
  {"name":"来源渠道","type":"select","options":[{"name":"Boss直聘","hue":"Blue"},{"name":"智联招聘","hue":"Wathet"},{"name":"前程无忧","hue":"Turquoise"},{"name":"猎聘","hue":"Purple"},{"name":"小红书招聘","hue":"Red"},{"name":"抖音招聘","hue":"Carmine"},{"name":"行业社群","hue":"Orange"},{"name":"员工内推","hue":"Green"},{"name":"内部推荐","hue":"Lime"},{"name":"邮箱投递","hue":"Yellow"},{"name":"微信","hue":"Gray"}]},
  {"name":"作品集链接","type":"text"},
  {"name":"历史业绩数据","type":"text"},
  {"name":"综合得分","type":"number"},
  {"name":"匹配等级","type":"select","options":[{"name":"高匹配度","hue":"Green"},{"name":"中高匹配度","hue":"Blue"},{"name":"中匹配度","hue":"Orange"},{"name":"低匹配度","hue":"Red"}]},
  {"name":"匹配点分析","type":"text"},
  {"name":"风险点提示","type":"text"},
  {"name":"面试建议","type":"text"},
  {"name":"流程状态","type":"select","options":[{"name":"待初筛","hue":"Gray"},{"name":"初筛通过","hue":"Wathet"},{"name":"待初面","hue":"Blue"},{"name":"初面通过","hue":"Turquoise"},{"name":"待复面","hue":"Lime"},{"name":"复面通过","hue":"Green"},{"name":"待发Offer","hue":"Yellow"},{"name":"已发Offer","hue":"Orange"},{"name":"已入职","hue":"Carmine"},{"name":"已淘汰","hue":"Red"},{"name":"一票否决","hue":"Purple"}]},
  {"name":"期望薪资","type":"number"}
]' --as user
```

### 五个评分字段（rating样式，逐个加）

```bash
for F in 技能匹配 经验匹配 学历匹配 作品战绩匹配 行业匹配; do
lark-cli base +field-create --base-token <NB> --table-id <候选人表ID> --json "{\"field_name\":\"$F\",\"type\":\"number\",\"style\":{\"type\":\"rating\",\"icon\":\"star\",\"min\":1,\"max\":5}}" --as user
done
```

注意「作品战绩匹配」这个名字不能改，四个业务 Skill 都按这个名字写入。它承载的是"作品集质量或数据战绩/业绩成果与岗位的匹配度"，权重按岗位「隐性规则」动态调整（无隐性规则时用默认权重）。

### 其余字段

```bash
lark-cli base +field-create --base-token <NB> --table-id <候选人表ID> --json '{"field_name":"简历附件","type":"attachment"}' --as user
lark-cli base +field-create --base-token <NB> --table-id <候选人表ID> --json '{"field_name":"负责HR","type":"user"}' --as user
lark-cli base +field-create --base-token <NB> --table-id <候选人表ID> --json '{"field_name":"创建时间","type":"created_at"}' --as user
lark-cli base +field-create --base-token <NB> --table-id <候选人表ID> --json '{"field_name":"更新时间","type":"updated_at"}' --as user
```

### 关键：应聘岗位 link 字段（多岗位隔离的技术基础）

```bash
lark-cli base +field-create --base-token <NB> --table-id <候选人表ID> --json '{"field_name":"应聘岗位","type":"link","link_table":"<岗位表ID>","bidirectional":true}' --as user
```

`bidirectional` 必须为 true，返回结果里应有 `bidirectional_link_field_id`，说明岗位表的「候选人」反向字段已自动生成。

**这个字段是整套系统里最重要的一个。**没有它，多岗位数据无法隔离，Dashboard 的各岗位进度对比也画不出来。

### 字段清单

| 字段名 | 类型 | 说明 |
| --- | --- | --- |
| 候选人姓名 | text | 必填 |
| 联系电话 | text | 简历没有就留空 |
| 邮箱 | text | 简历没有就留空 |
| 应聘岗位 | link | **多岗位隔离关键字段，双向关联岗位表** |
| 来源渠道 | select | 11个选项 |
| 简历附件 | attachment | 原始简历文件 |
| 作品集链接 | text | 小红书/抖音/Behance/网盘 |
| 历史业绩数据 | text | GMV/场观/ROI/月销/爆文数 |
| 综合得分 | number | 0-100 |
| 匹配等级 | select | 高/中高/中/低匹配度 |
| 技能匹配 | number(rating) | 1-5星 |
| 经验匹配 | number(rating) | 1-5星 |
| 学历匹配 | number(rating) | 1-5星 |
| 作品战绩匹配 | number(rating) | 1-5星，权重按岗位隐性规则调整 |
| 行业匹配 | number(rating) | 1-5星 |
| 匹配点分析 | text | 多行 |
| 风险点提示 | text | 多行 |
| 面试建议 | text | 多行 |
| 流程状态 | select | 10个状态 |
| 期望薪资 | number | 元/月 |
| 负责HR | user | 跟进人 |
| 创建时间 | created_at | 系统自动 |
| 更新时间 | updated_at | 系统自动 |
| 面试记录 | link | 反向自动生成 |

### 流程状态机

```text
待初筛 → 初筛通过 → 待初面 → 初面通过 → 待复面 → 复面通过 → 待发Offer → 已发Offer → 已入职
任何阶段 → 已淘汰
简历阶段命中 Must 项 → 一票否决（终态，不进入面试；HR 复核后可改回 待初筛）
```

---

## 四、面试题库表

### 建表命令

```bash
lark-cli base +table-create --base-token <NB> --name "面试题库" --fields '[
  {"name":"题目内容","type":"text"},
  {"name":"题目类型","type":"select","options":[{"name":"能力验证题","hue":"Blue"},{"name":"经历深挖题","hue":"Orange"},{"name":"通用能力题","hue":"Green"}]},
  {"name":"考察点","type":"text"},
  {"name":"适用轮次","type":"select","options":[{"name":"初面"},{"name":"复面"},{"name":"终面"},{"name":"通用"}]},
  {"name":"使用次数","type":"number"},
  {"name":"使用反馈","type":"text"},
  {"name":"已入库","type":"checkbox"}
]' --as user
```

### 补充字段

```bash
lark-cli base +field-create --base-token <NB> --table-id <题库表ID> --json '{"field_name":"题目评分","type":"number","style":{"type":"rating","icon":"star","min":1,"max":5}}' --as user
lark-cli base +field-create --base-token <NB> --table-id <题库表ID> --json '{"field_name":"适用岗位","type":"link","link_table":"<岗位表ID>","bidirectional":false}' --as user
lark-cli base +field-create --base-token <NB> --table-id <题库表ID> --json '{"field_name":"创建人","type":"created_by"}' --as user
lark-cli base +field-create --base-token <NB> --table-id <题库表ID> --json '{"field_name":"创建时间","type":"created_at"}' --as user
lark-cli base +field-create --base-token <NB> --table-id <题库表ID> --json '{"field_name":"更新时间","type":"updated_at"}' --as user
```

适用岗位用单向关联（`bidirectional: false`），避免在岗位表堆太多反向字段。

### 字段清单

| 字段名 | 类型 | 说明 |
| --- | --- | --- |
| 题目内容 | text | 题目原文 |
| 题目类型 | select | 能力验证题/经历深挖题/通用能力题 |
| 考察点 | text | 这题考什么 |
| 适用岗位 | link | 单向关联岗位表，通用题可不填 |
| 适用轮次 | select | 初面/复面/终面/通用 |
| 使用次数 | number | 每次复用加1 |
| 题目评分 | number(rating) | 1-5星 |
| 使用反馈 | text | 用完的评价 |
| 已入库 | checkbox | 是否纳入标准题库 |
| 创建人/创建时间/更新时间 | 系统自动 | 不要手动写 |

---

## 五、面试安排表

### 建表命令

```bash
lark-cli base +table-create --base-token <NB> --name "面试安排" --fields '[
  {"name":"面试轮次","type":"select","options":[{"name":"初面","hue":"Blue"},{"name":"实操评测","hue":"Red"},{"name":"复面","hue":"Orange"},{"name":"终面","hue":"Purple"},{"name":"HR面","hue":"Green"}]},
  {"name":"面试形式","type":"select","options":[{"name":"现场面试","hue":"Blue"},{"name":"视频面试","hue":"Wathet"},{"name":"电话面试","hue":"Gray"},{"name":"现场试播","hue":"Red"},{"name":"试稿作品实操","hue":"Purple"},{"name":"试写方案题","hue":"Orange"},{"name":"方案实操","hue":"Lime"}]},
  {"name":"面试地点/会议链接","type":"text"},
  {"name":"面试评价","type":"text"},
  {"name":"面试结果","type":"select","options":[{"name":"通过","hue":"Green"},{"name":"不通过","hue":"Red"},{"name":"待定","hue":"Orange"},{"name":"待评价","hue":"Gray"}]},
  {"name":"录用建议","type":"text"},
  {"name":"已通知候选人","type":"checkbox"}
]' --as user
```

### 补充字段

```bash
lark-cli base +field-create --base-token <NB> --table-id <面试表ID> --json '{"field_name":"面试时间","type":"datetime"}' --as user
lark-cli base +field-create --base-token <NB> --table-id <面试表ID> --json '{"field_name":"面试官","type":"user","multiple":true}' --as user
lark-cli base +field-create --base-token <NB> --table-id <面试表ID> --json '{"field_name":"面试评分","type":"number","style":{"type":"rating","icon":"star","min":1,"max":5}}' --as user
lark-cli base +field-create --base-token <NB> --table-id <面试表ID> --json '{"field_name":"候选人","type":"link","link_table":"<候选人表ID>","bidirectional":true}' --as user
lark-cli base +field-create --base-token <NB> --table-id <面试表ID> --json '{"field_name":"面试题目","type":"link","link_table":"<题库表ID>","bidirectional":false}' --as user
lark-cli base +field-create --base-token <NB> --table-id <面试表ID> --json '{"field_name":"面试编号","type":"auto_number","style":{"rules":[{"type":"text","text":"INT-"},{"type":"incremental_number","length":4}]}}' --as user
lark-cli base +field-create --base-token <NB> --table-id <面试表ID> --json '{"field_name":"创建时间","type":"created_at"}' --as user
lark-cli base +field-create --base-token <NB> --table-id <面试表ID> --json '{"field_name":"更新时间","type":"updated_at"}' --as user
```

### 字段清单

| 字段名 | 类型 | 说明 |
| --- | --- | --- |
| 面试编号 | auto_number | INT-0001格式，系统自动 |
| 候选人 | link | 双向关联候选人表 |
| 面试轮次 | select | 初面/实操评测/复面/终面/HR面 |
| 面试形式 | select | 6种，含行业实操环节 |
| 面试时间 | datetime | 精确到分钟 |
| 面试官 | user(multiple) | 支持多人 |
| 面试地点/会议链接 | text | 地址、会议链接、实操要求 |
| 面试题目 | link | 单向关联题库 |
| 面试评价 | text | 含实操表现 |
| 面试评分 | number(rating) | 1-5星 |
| 面试结果 | select | 通过/不通过/待定/待评价 |
| 录用建议 | text | 录用意见和薪资建议 |
| 已通知候选人 | checkbox | 是否已发通知 |
| 创建时间/更新时间 | 系统自动 | 不要手动写 |

### 实操环节与岗位类型对应（byted 6 类）

| 岗位类型 | 面试轮次 | 面试形式 |
| --- | --- | --- |
| 技术研发 / AI算法 / 产品运营 | 实操评测 | 方案实操（现场拆解一个真实业务场景/数据） |
| 设计 / 创意 | 实操评测 | 试稿作品实操 |
| 内容 / 文案 | 实操评测 | 试写方案题 |
| 销售 / BD | 实操评测 | 现场面试（模拟客户异议对话） |
| 行政 / 职能 | 实操评测 | 现场面试（情景实操） |
| 主播 / 助播（电商特例） | 实操评测 | 现场试播 |

---

## 六、数据看板

### 建看板

```bash
lark-cli base +dashboard-create --base-token <NB> --name "招聘数据看板" --as user
```

返回的 `dashboard_id` 后面建组件要用。

### 看板 filter 格式（重要，和 record-list 完全不同）

**看板组件的 filter 用 `conjunction` + 对象数组，不是 `logic` + 二维数组。**这两套格式很容易混：

| 用途 | 格式 |
| --- | --- |
| 看板组件 `--data-config` 里的 filter | `{"conjunction":"and","conditions":[{"field_name":"X","operator":"is","value":["Y"]}]}` |
| 查记录 `--filter-json` | `{"logic":"and","conditions":[["X","intersects",["Y"]]]}` |

看板 filter 的算子按字段类型区分：

| 字段类型 | 可用算子 |
| --- | --- |
| text | is, isNot, contains, doesNotContain, isEmpty, isNotEmpty |
| number | is, isNot, isGreater, isGreaterEqual, isLess, isLessEqual, isEmpty, isNotEmpty |
| select 单选 | is, isNot, isEmpty, isNotEmpty |
| select 多选 | is, isNot, contains, doesNotContain, isEmpty, isNotEmpty |
| datetime | is, isGreater, isGreaterEqual, isLess, isLessEqual, isEmpty, isNotEmpty |
| user | is, isNot, isEmpty, isNotEmpty |

**单选 select 只能用 `is` 且一次一个值**，要匹配多个状态必须用 `conjunction: "or"` 拼多个条件。没有 `isAnyOf` 这个算子。

### 12个组件（必须串行创建，不能并发）

每条命令跑完再跑下一条。`data_config` 里的 `table_name` 用表名，不用 table_id。

```bash
# 1 标题
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "看板标题" --type text --data-config '{"text":"招聘数据总览"}' --as user

# 2 候选人总数
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "候选人总数" --type statistics --data-config '{"table_name":"候选人管理","count_all":true}' --as user

# 3 面试中人数（多状态用 or 多条件，单选select不支持多值）
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "面试中人数" --type statistics --data-config '{"table_name":"候选人管理","count_all":true,"filter":{"conjunction":"or","conditions":[{"field_name":"流程状态","operator":"is","value":["待初面"]},{"field_name":"流程状态","operator":"is","value":["初面通过"]},{"field_name":"流程状态","operator":"is","value":["待复面"]},{"field_name":"流程状态","operator":"is","value":["复面通过"]}]}}' --as user

# 4 已入职人数
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "已入职人数" --type statistics --data-config '{"table_name":"候选人管理","count_all":true,"filter":{"conjunction":"and","conditions":[{"field_name":"流程状态","operator":"is","value":["已入职"]}]}}' --as user

# 5 在招岗位数
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "在招岗位数" --type statistics --data-config '{"table_name":"岗位管理","count_all":true,"filter":{"conjunction":"and","conditions":[{"field_name":"招聘状态","operator":"is","value":["招聘中"]}]}}' --as user

# 6 招聘漏斗
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "招聘漏斗" --type funnel --data-config '{"table_name":"候选人管理","count_all":true,"group_by":[{"field_name":"流程状态","mode":"integrated"}]}' --as user

# 7 渠道来源分布
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "渠道来源分布" --type pie --data-config '{"table_name":"候选人管理","count_all":true,"group_by":[{"field_name":"来源渠道","mode":"integrated"}]}' --as user

# 8 匹配等级分布
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "匹配等级分布" --type pie --data-config '{"table_name":"候选人管理","count_all":true,"group_by":[{"field_name":"匹配等级","mode":"integrated"}]}' --as user

# 9 各部门招聘人数
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "各部门招聘人数" --type column --data-config '{"table_name":"岗位管理","series":[{"field_name":"招聘人数","rollup":"SUM"}],"group_by":[{"field_name":"所属部门","mode":"integrated"}]}' --as user

# 10 候选人五维匹配雷达图
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "候选人五维匹配雷达图" --type radar --data-config '{"table_name":"候选人管理","series":[{"field_name":"技能匹配","rollup":"AVERAGE"},{"field_name":"经验匹配","rollup":"AVERAGE"},{"field_name":"学历匹配","rollup":"AVERAGE"},{"field_name":"作品战绩匹配","rollup":"AVERAGE"},{"field_name":"行业匹配","rollup":"AVERAGE"}],"group_by":[{"field_name":"候选人姓名","mode":"integrated"}]}' --as user

# 11 各岗位招聘进度对比
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "各岗位招聘进度对比" --type column --data-config '{"table_name":"候选人管理","count_all":true,"group_by":[{"field_name":"应聘岗位","mode":"integrated"}]}' --as user

# 12 各岗位流程分布
lark-cli base +dashboard-block-create --base-token <NB> --dashboard-id <DASH> --name "各岗位流程分布" --type bar --data-config '{"table_name":"候选人管理","count_all":true,"group_by":[{"field_name":"应聘岗位","mode":"integrated"},{"field_name":"流程状态","mode":"integrated"}]}' --as user
```

### 布局整理

12个组件建完后，让服务端自动排版：

```bash
lark-cli base +dashboard-arrange --base-token <NB> --dashboard-id <DASH> --as user
```

### 组件清单

| 组件名 | 类型 | 数据来源 |
| --- | --- | --- |
| 看板标题 | text | 静态文本 |
| 候选人总数 | statistics | 候选人表计数 |
| 面试中人数 | statistics | 候选人表按流程状态筛选 |
| 已入职人数 | statistics | 候选人表按流程状态筛选 |
| 在招岗位数 | statistics | 岗位表按招聘状态筛选 |
| 招聘漏斗 | funnel | 候选人表按流程状态分组 |
| 渠道来源分布 | pie | 候选人表按来源渠道分组 |
| 匹配等级分布 | pie | 候选人表按匹配等级分组 |
| 各部门招聘人数 | column | 岗位表按部门分组求和 |
| 候选人五维匹配雷达图 | radar | 候选人表五个评分维度均值 |
| 各岗位招聘进度对比 | column | 候选人表按应聘岗位分组计数 |
| 各岗位流程分布 | bar | 候选人表按岗位和状态双维度分组 |

---

## 七、建库后的完整性自检

四张表和看板都建完后，逐项核对：

```bash
# 1. 应有4张业务表（数据表已删）
lark-cli base +table-list --base-token <NB> --as user

# 2. 岗位表应有16个字段（含「隐性规则」「招聘需求文档」与自动生成的候选人反向字段；已取消品牌线、职级）
lark-cli base +field-list --base-token <NB> --table-id <岗位表ID> --as user

# 3. 候选人表应有24个字段
lark-cli base +field-list --base-token <NB> --table-id <候选人表ID> --as user

# 4. 题库表应有12个字段
lark-cli base +field-list --base-token <NB> --table-id <题库表ID> --as user

# 5. 面试安排表应有15个字段
lark-cli base +field-list --base-token <NB> --table-id <面试表ID> --as user

# 6. 看板应有12个组件
lark-cli base +dashboard-block-list --base-token <NB> --dashboard-id <DASH> --as user
```

### 必须重点确认的五项

1. **候选人表的「应聘岗位」是 link 类型，且 `bidirectional` 为 true**。这是多岗位隔离的唯一保障。
2. **岗位表自动生成了「候选人」反向字段**。没有说明双向关联没建成功。
3. **五个评分字段的 style 是 rating**，min 1 max 5。不是 rating 的话看板雷达图画不出来。
4. **岗位表存在「隐性规则」字段**。这是 recruit-jd 落库隐性规则、recruit-screen 做 Must 一票否决与权重评分、recruit-interview 出题的依据；缺失则该能力降级为默认权重。
5. **岗位表存在「招聘需求文档」字段**。recruit-jd 落库岗位后上传 jd.md 招聘需求文档，HR 在表中可直接查看；缺失则文档只能留在本地。

任一项不满足，必须补建或修正后再写配置文件。

---

## 八、可用的颜色 hue 值

建 select 字段时能用的颜色，只有这些：

```text
Red / Orange / Yellow / Lime / Green / Turquoise / Wathet / Blue / Carmine / Purple / Gray
```

没有 DarkGreen、LightBlue 等其他值，传了会报错。不指定 hue 时系统会自动分配。

---

## 九、最小可用字段集（客户已有表格时的比对基准）

客户说"我已经有招聘表格了"时，按这个清单做差异比对。缺这些字段会导致对应能力失效。

### 岗位表必须有

| 字段 | 缺失后果 |
| --- | --- |
| 岗位名称 | 无法定位岗位 |
| 招聘状态 | 无法筛选在招岗位，简历评估找不到目标 |
| 岗位职责 | 无法作为评分基准 |
| 任职要求 | 无法作为评分基准 |
| 招聘人数 | 无法判断岗位是否招满 |
| 隐性规则 | 无法做 Must 一票否决与岗位权重评分，筛选降级为默认权重 |

### 候选人表必须有

| 字段 | 缺失后果 |
| --- | --- |
| 候选人姓名 | 无法定位候选人 |
| 应聘岗位（link） | **多岗位数据完全无法隔离，这是最关键字段** |
| 综合得分 | 无法排序和筛选优质候选人 |
| 匹配等级 | 无法快速分层 |
| 流程状态 | 无法推进流程，看板漏斗失效 |
| 五个评分维度 | 无法做五维评估和雷达图 |

### 题库表必须有

| 字段 | 缺失后果 |
| --- | --- |
| 题目内容 | 无法沉淀题库 |
| 适用岗位（link） | 无法按岗位复用题目 |
| 题目类型 | 无法分类 |

### 面试安排表必须有

| 字段 | 缺失后果 |
| --- | --- |
| 候选人（link） | 无法关联面试记录 |
| 面试轮次 | 无法区分轮次 |
| 面试结果 | 无法推进流程 |

### 硬性前提

岗位表和候选人表之间**必须有 link 关联字段**。这是多岗位数据隔离的唯一技术保障。如果客户的表只用文字列标记岗位名称，必须明确告知：这种结构在多岗位并行时无法保证数据不串，建议改成 link 关联或新建标准库。

---

## 十、常见定制需求参考

用户提出增补时可参考这些常见项。

候选人表：

| 字段 | 类型 | 用途 |
| --- | --- | --- |
| 面试官反馈 | text | 汇总多轮面试官意见 |
| 背景调查结果 | text | 背调结论 |
| 入职日期 | date | 实际入职日 |
| 试用期结束日 | date | 转正节点提醒 |
| 推荐人 | text | 内推来源 |

岗位表：

| 字段 | 类型 | 用途 |
| --- | --- | --- |
| 薪资范围 | text | 月薪区间 |
| 招聘优先级 | select | 紧急/常规/储备 |
| 需求提出人 | user | 用人部门负责人 |
| 期望到岗时间 | date | 倒推招聘节奏 |

看板：

| 组件 | 类型 | 说明 |
| --- | --- | --- |
| 周新增简历趋势 | line | 按创建时间分组 |
| 面试官工作量 | column | 面试安排表按面试官分组 |
| 岗位平均招聘周期 | statistics | 需要入职日期字段配合 |
| 高匹配候选人清单 | table | 按匹配等级筛选 |
