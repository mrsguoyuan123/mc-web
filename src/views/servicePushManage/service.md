> 页面路径：`src/views/servicePushManage/index.vue`
> 技术栈：Vue3 + Element Plus，PC 客服工作台；配套咨询 api（consult 共 11 个接口，雪花 ID 全部按字符串传递）
> 业务原型截图：
> 
> 
> 1. 顶部统计卡片：全部留言 / 待医生回复 / 医生已回复 / 已解决 / 已关闭
> 2. 左侧栏：患者列表 + 搜索（姓名 / 编号），选中患者后右侧联动
> 3. 右侧 tab：【发起留言】、【留言记录】
> 4. 留言记录列表：卡片展示主题、患者姓名、患者id、性别/年龄，患者病情，绑定n位医生，医生回复情况；列表项点击进入详情页
> 5. 详情页：返回留言记录、查看完整用户资料、再次留言、关闭留言；展示留言原文、客服补充说明、期望回复时间、附件、推送医生列表（头像 + 姓名 + 职称 + 优先级 + 已查看 / 已回复状态）
> 6. 医生小程序预览弹窗：模拟医生端回复弹窗，预置快捷建议按钮、输入回复内容、上传附件、提交回复

## 接口清单（固定使用该模块导出方法）

统计：`getConsultationStats`
列表分页：`getConsultationPage`
单患者咨询列表：`getConsultationsByPatientId`
咨询详情：`getConsultationById`
发起留言：`createConsultation`
再次留言（父咨询）：`createConsultationFollowUpById`
关闭咨询：`closeConsultationById`
标记已解决：`resolveConsultationById`
保存内部备注：`updateConsultationInternalNoteById`
标记回复已读：`markConsultationReplyReadById`
转发医生回复给患者：`forwardConsultationReplyToUserById`

### 枚举映射

status：

- `WAIT_DOCTOR_VIEW`：待医生查看
- `WAIT_DOCTOR_REPLY`：待医生回复
- `DOCTOR_REPLIED`：医生已回复
- `CS_PROCESSING`：客服处理中
- `RESOLVED`：已解决
- `CLOSED`：已关闭

urgency：

- `NORMAL`：普通
- `ATTENTION`：关注
- `URGENT`：紧急

priority：

- `HIGH`：高优先级
- `MEDIUM`：中优先级
- `NORMAL`：普通优先级

## 页面交互规则

1. **顶部统计行**：4 个统计卡片，读取 `getConsultationStats`；选中患者时自动携带 `patientId` 筛选统计，未选中统计全部。
2. **左侧患者选择面板**
   - 搜索框：按患者姓名 / 编号筛选患者列表
   - 点击患者卡片：记录 `selectedPatientId`，刷新右侧统计、留言列表
   - 患者卡片展示：姓名、编号、性别年龄、病情描述、绑定医生数量，医生回复情况（已读未读）
3. **右侧区域**
   - Tab 切换：`发起留言` / `留言记录`
   - 【发起留言】表单：patientId（取自左侧选中患者）、主题、留言正文、患者背景、客服内部备注、紧急度、期望回复时间、推送医生多选、附件上传；提交调用 `createConsultation`，成功刷新统计 + 留言列表
   - 【留言记录】列表：分页加载 `getConsultationPage`；选中患者自动带上 `patientId`；列表卡片渲染主题、患者信息、紧急标签、状态标签、发送时间；存在 `unreadReplies` 时展示【有新回复】红点标记；点击卡片进入详情。
4. **咨询详情视图**
   - 面包屑：返回留言记录
   - 操作按钮：查看完整用户资料、再次留言（调用 `createConsultationFollowUpById`，传入当前 id 作为 parentId）、关闭留言（`closeConsultationById`）
   - 内容区：留言内容、关联用户情况、客服补充说明、期望回复时间、附件列表（可预览）
   - 推送医生区域：卡片列表，展示医生头像、姓名、职称、优先级标签、状态（未查看 / 已查看 / 已回复）
   - 支持保存内部备注 `updateConsultationInternalNoteById`
5. **医生小程序预览弹窗**
   - 按钮：医生小程序端预览，弹窗模拟医生回复页面
   - 弹窗内容：留言标题、患者信息、紧急 + 状态标签、发送时间、用户基础信息、留言原文、客服补充说明
   - 快捷建议标签按钮、回复输入框、附件上传入口、提交回复按钮，点击回复可提交回复
6. **通用约束**
   - 所有雪花 ID（patientId、consultationId、doctorId、replyId）全部按字符串传递，禁止转为数字
   - 分页默认 page=1，pageSize=20
   - 加载状态、空状态、接口异常提示
   - 样式对齐截图：卡片圆角、标签颜色、布局间距、红蓝警示标签


弹窗触发：详情页点击【查看完整用户资料】打开弹窗，标题：用户完整资料 · {patientName}
弹窗说明文字：客服留言关联用户的基础健康信息，敏感字段仅用于本次专业咨询。

弹窗布局：
1. 基础信息区域（两列网格）
   - 姓名 / 性别 / 年龄
   - 联系电话（脱敏展示，如 138****5678）
   - 用户编号
   - 疾病
   - 手术情况（无数据显示 “—”）
   - 当前症状摘要
   - 健康管理摘要
2. 健康管理医生区域：卡片列表，每个卡片展示医生姓名 + 职称·科室（例：陈医生｜住院医师·妇科）
3. 底部右下角：【关闭】按钮，关闭弹窗

数据来源：getConsultationById 返回的 patient 患者对象、绑定医生列表
样式对齐截图：白色卡片背景、灰色辅助标签文字、排版间距、圆角；无数据占位 “—”
约束：敏感手机号脱敏，不输出完整号码；弹窗为 el-dialog，仅展示，无编辑。
合并进原有 servicePushManage/index.vue，复用已有 patient 数据，不要额外新增患者接口。
## 输出要求

输出完整 `src/views/servicePushManage/index.vue` 单文件 SFC，Vue3 + `<script setup>` + Element Plus，包含全部模板、脚本、scoped 样式；内部 import 该咨询 api 文件；区分统计、患者选择、tab、发起留言表单、留言列表、详情视图、预览弹窗；状态标签、紧急标签、优先级标签封装统一渲染；处理附件预览、分页刷新、选中联动。