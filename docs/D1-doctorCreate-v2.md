# D1 v2 · 医生角色添加（驻点协助注册）

> 通用约定：Vue3 `<script setup>` + Element Plus，不用 TypeScript；雪花 ID 一律字符串；缺失值显示红色「接口未提供」（`MISSING_TEXT`，`#f56c6c`）；`isMissing` 只认 `null/undefined/''`（0、false 不算）；工具从 `@/utils/index.js` 导入。

## 1. 文件

| 文件 | 职责 |
| --- | --- |
| `src/views/doctorAdd/doctorCreate.vue` | 页面主文件，**只改这一个文件，不要新建组件** |
| `src/api/modules/doctor.js` | 已存在且已合并，不要重写 |
| `src/api/modules/caregiver.js` | 已存在且已合并，不要重写 |
| `src/api/modules/patient.js` | 已存在且已合并，不要重写 |

接口从 `../../api/index.js` 导入。

## 2. 接口（全部已核对 swagger，函数名真实存在）

| 用途 | 函数 | 路径 | 参数 |
| --- | --- | --- | --- |
| 提交新增 | `createDoctors(data)` | `POST /doctors` | body = `DoctorRequest` |
| 最近录入 | `getDoctors(params)` | `GET /doctors` | `keyword`、`hospitalId`、`departmentId`、`title`、`doctorStatus`、`page`、`pageSize` |
| 上级医生下拉 | `getDoctorsOptions(params)` | `GET /doctors/options` | `hospitalId`、`departmentId`、`keyword` → `DoctorView[]` |
| 医院下拉 | `getCaregiverConversationsHospitals()` | `GET /caregiver/conversations/hospitals` | 无 → `{id,name}[]` |
| 科室下拉 | `getCaregiverConversationsDepartments(params)` | `GET /caregiver/conversations/departments` | `hospitalId` → `{id,name,hospitalId}[]` |
| 区域（院区）下拉 | `getPatientsAreaOptions(params)` | `GET /patients/area-options` | `hospitalId`（可选）→ `PatientAreaOption[]` |

## 3. 表单字段与提交体（与 `DoctorRequest` 一一对应）

`DoctorRequest` 的 required 只有五个：`name`、`title`、`phone`、`hospitalId`、`departmentId`。

| 界面字段 | 提交字段 | 类型 | 数据源 | 必填 |
| --- | --- | --- | --- | --- |
| 医生姓名 | `name` | string | 手输，placeholder `例如：周医生` | 是，2–20 字，去首尾空格 |
| 职称 | `title` | string | 前端静态 `DOCTOR_TITLE_OPTIONS` | 是 |
| 专科 | `specialty` | string | 手输或 select，是**专业方向文本**，不是科室 | 否 |
| 手机号 | `phone` | string | 手输 | 是，`/^1[3-9]\d{9}$/` |
| 医院 | `hospitalId` | int64 | `getCaregiverConversationsHospitals()` | 是 |
| 区域 | `areaId` | int64 | `getPatientsAreaOptions({ hospitalId })` | 是 |
| 科室 | `departmentId` | int64 | `getCaregiverConversationsDepartments({ hospitalId })` | 是 |
| 上级医生 | `managerId` | int64 | `getDoctorsOptions({ hospitalId, departmentId })` | 否，默认「暂不指定」 |

提交体只要这 8 个字段，值空的不传（不要传 `null`）。

**不要传 `registerChannel`、`stationId`**：`DoctorRequest` 里没有这两个字段，后端不认。谁传谁把请求体写脏。

## 4. 联动顺序（旧版写反了，按这个来）

```
医院 → 区域(areaId) → 科室(departmentId) → 上级医生
```

- 选医院后：重新拉 `getPatientsAreaOptions({ hospitalId })` 和 `getCaregiverConversationsDepartments({ hospitalId })`，并清空已选的区域、科室、上级医生
- 医院为空时，区域、科室、上级医生三个下拉 `disabled`
- 区域**不反向过滤医院**：`/caregiver/conversations/hospitals` 的参数是空的，没有 `areaId` 可用。选区域只清空科室和上级医生
- `PatientAreaOption` 的 `status` 为 0 表示停用，停用的院区不放进下拉
- 「专科」是文本，不参与任何联动

## 5. 底部「提交后信息」只读卡

三行固定文案，不读接口、不随表单变化：

- 医生状态 `在职`
- 注册渠道 `驻点协助`
- 管理员同步 `立即同步`

按钮：`重置`（`formRef.resetFields()` + 手动清空所有联动下拉选中项）、`确认添加医生角色`（提交中 loading 且禁用）。

## 6. 最近录入的医生表格

数据源 `getDoctors({ page: 1, pageSize: 6 })` → `PageResult<DoctorView>`。

`DoctorView` 的真实字段：`id`、`name`、`gender`、`title`、`phone`、`hospitalId`、`areaId`、`departmentId`、`specialty`、`managerName`、`teamSize`、`patientCount`、`doctorStatus`、`entrySource`、`entryTime`、`status`、`createTime`。

| 列 | 取值 | 规则 |
| --- | --- | --- |
| 序号 | — | 1 起 |
| 医生 | `name` | 缺失 → 「接口未提供」 |
| 职称·专科 | `title` / `specialty` | 上下两行，职称黑字、专科灰小字；`specialty` 缺失时该行不渲染 |
| 医院·科室 | `hospitalId` / `departmentId` | **只有 id，没有名称**，用医院下拉和科室下拉的返回值建 Map（key 一律 `String(id)`）；查不到显示 id 本身 |
| 手机号 | `phone` | 缺失 → 「接口未提供」 |
| 状态 | `doctorStatus` | **不是 `status`**；未知值灰标 + 原文 |
| 注册渠道 | — | **`DoctorView` 无此字段**，整列显示「接口未提供」，不要用 `entrySource` 冒充 |

排序：接口没有排序参数，前端拿到 list 后按 `createTime` 倒序取前 6 条。表头右上加小字「当前为全量最近录入」。

无数据（`total` 为 0 或 list 空）显示「暂无录入记录」。

## 7. 缺口（真实状态，不要再猜）

| 编号 | 结论 | 处理 |
| --- | --- | --- |
| D-G1 职称 | 后端明确「写前端」 | `DOCTOR_TITLE_OPTIONS` 放 `src/utils/index.js`，页面 import |
| D-G2 医院无区域过滤 | `/caregiver/conversations/hospitals` 参数为空 | 全量展示；不做本地过滤 |
| D-G3 区域 → 医院 | 无此方向 | 只有医院 → 区域；选区域不清空医院 |
| D-G4 注册渠道/驻点 | `DoctorRequest` 里没有 | 提交不传；表格该列显示「接口未提供」 |
| D-G5 驻点过滤 | `GET /doctors` 无 `stationId` / `registerChannel` 参数 | 传 `{ page: 1, pageSize: 6 }`，不加过滤条件 |
| D-G6 上级医生 | `getDoctorsOptions` 支持 `hospitalId`、`departmentId`、`keyword` | 按医院+科室过滤，可搜索 |
| D-G7 驻点名 | `stats` 只有三个计数 | 页面不需要显示驻点名，不请求 |
| D-G8 专科 vs 科室 | 两个不同字段：`specialty`(string) / `departmentId`(int64) | 分成两个控件，不要合并 |

## 8. 交互

- 提交成功：`ElMessage.success('医生角色添加成功')` → 清空表单并重置所有下拉 → 重新拉一次最近录入
- 提交失败：保留表单内容，`ElMessage.error(err.message)`，不自动重试
- 防重复提交：提交中按钮 `loading` + `disabled`
- 页面没有编辑、删除、详情入口，不要自行添加

## 9. 验收

1. 五个必填项（姓名/职称/手机号/医院/科室）为空时，点提交给字段级红色提示
2. 手机号非 11 位或非 1 开头时拦截
3. 未选医院时，区域、科室、上级医生三个下拉 `disabled`
4. 选医院后，区域和科室下拉有数据；改区域只清空科室和上级医生，医院不变
5. 提交体里只有 8 个字段，**没有 registerChannel / stationId**
6. 提交成功后新医生出现在表格第一行，医院和科室显示名称而不是 id
7. 表格「注册渠道」列显示「接口未提供」（这是真实缺口，不是 bug）
