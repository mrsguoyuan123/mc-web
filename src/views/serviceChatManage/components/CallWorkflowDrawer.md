# Codex 指令
## 路径
src/views/serviceChatManage/components/CallWorkflowDrawer.vue

## 需求
生成完整单文件 Vue3 + Element Plus 组件，电话回访工作流抽屉，四步分步表单：沟通 → 信息记录 → 服务反馈 → 满意度。
约束：
1. 存放位置：src/views/serviceChatManage/components/CallWorkflowDrawer.vue
2. 不接入 @ 别名，工具枚举从 `@/utils/index.js` 导入；
3. 接口：
   - 保存提交：POST /api/v1/cs/patients/{patientId}/calls
   - 保存草稿：PUT /api/v1/cs/patients/{patientId}/calls/draft
4. 业务前提：现阶段不实际拨打电话，不展示录音转写自动 AI 摘要区域，aiSummary 改为人工填写；
5. 数据结构严格沿用约定 workflow 结构：
```ts
{
  callId?: string
  virtualNumber?: string
  pushToGroup: boolean
  workflow: {
    communication: {
      channel: string
      callStatus: string
      durationSec: number
      communicationType: string
      note: string
    }
    information: {
      aiSummary: string
      medicationStatus: string
      recoveryStatus: string
      symptoms: string[]
      nutrition: string
      rehabilitation: string
      hasAbnormalEvent: boolean
      nextFollowUpAt: string
      csRemark: string
    }
    serviceFeedback: {
      riskLevel: string
      doctorNeeded: boolean
      recheckNeeded: boolean
      escortNeeded: boolean
      stationHelpNeeded: boolean
      followUpAction: string
      assignee: { role: string; id: number | string }
      dueAt: string
      interventionReason: string
    }
    satisfaction: {
      overall: string
      rating: number
      resolution: string
      needsFollowUp: boolean
      responseSpeed: string
      explanationClarity: string
      comment: string
    }
  }
}
