export const COMMUNICATION_TYPE_OPTIONS = [
  { value: 'HEALTH_FOLLOW_UP', label: '日常健康回访' },
  { value: 'SYMPTOM_FOLLOW_UP', label: '症状随访' },
  { value: 'MEDICATION_REMINDER', label: '用药提醒' },
  { value: 'POSTOPERATIVE_FOLLOW_UP', label: '术后恢复跟进' },
  { value: 'ESCORT_CONFIRMATION', label: '陪诊服务确认' },
  { value: 'COMPLAINT_OR_ABNORMAL_FEEDBACK', label: '投诉或异常反馈' }
]

export const CALL_RESULT_OPTIONS = [
  { value: 'SUCCESS', label: '沟通成功' },
  { value: 'NO_ANSWER', label: '未接听' },
  { value: 'REJECTED', label: '拒接' },
  { value: 'WRONG_NUMBER', label: '号码异常' },
  { value: 'INTERRUPTED', label: '通话中断' },
  { value: 'LINE_ERROR', label: '线路异常' },
  { value: 'OTHER', label: '其他' }
]

export const MEDICATION_OPTIONS = [
  { value: 'ON_TIME', label: '按时服药' },
  { value: 'MISSED', label: '漏服' },
  { value: 'NOT_TAKEN', label: '未服药' },
  { value: 'ADVERSE_REACTION', label: '存在不良反应' },
  { value: 'NOT_APPLICABLE', label: '不适用' }
]

export const RECOVERY_OPTIONS = [
  { value: 'SIGNIFICANTLY_IMPROVED', label: '明显改善' },
  { value: 'IMPROVED', label: '有所改善' },
  { value: 'UNCHANGED', label: '无变化' },
  { value: 'WORSE', label: '变差' },
  { value: 'NOT_APPLICABLE', label: '不适用' }
]

export const SYMPTOM_OPTIONS = [
  { value: 'DIZZINESS', label: '头晕' },
  { value: 'FATIGUE', label: '乏力' },
  { value: 'PAIN', label: '疼痛' },
  { value: 'SWELLING', label: '肿胀' },
  { value: 'POOR_SLEEP', label: '睡眠不佳' },
  { value: 'LOSS_OF_APPETITE', label: '食欲下降' },
  { value: 'OTHER', label: '其他' }
]

export const RISK_OPTIONS = [
  { value: 'NORMAL', label: '正常' },
  { value: 'ATTENTION', label: '关注' },
  { value: 'IMPORTANT', label: '重要' },
  { value: 'URGENT', label: '紧急' }
]

export const FOLLOW_UP_ACTION_OPTIONS = [
  { value: 'OBSERVE', label: '继续观察' },
  { value: 'CALL_BACK', label: '客服再次回访' },
  { value: 'NOTIFY_DOCTOR', label: '通知主治医生' },
  { value: 'CREATE_RECHECK_TASK', label: '创建复诊任务' },
  { value: 'CREATE_ESCORT_TASK', label: '创建陪诊任务' },
  { value: 'ESCALATE_URGENT_TICKET', label: '升级为紧急工单' }
]

export const SATISFACTION_OPTIONS = [
  { value: 'NOT_RATED', label: '未评价', rating: 0 },
  { value: 'VERY_DISSATISFIED', label: '非常不满意', rating: 2 },
  { value: 'DISSATISFIED', label: '不满意', rating: 4 },
  { value: 'NEUTRAL', label: '一般', rating: 6 },
  { value: 'SATISFIED', label: '满意', rating: 8 },
  { value: 'VERY_SATISFIED', label: '非常满意', rating: 10 }
]

export const RESOLUTION_OPTIONS = [
  { value: 'RESOLVED', label: '已解决' },
  { value: 'PARTIAL', label: '部分解决' },
  { value: 'UNRESOLVED', label: '未解决' }
]

export const EVALUATION_OPTIONS = [
  { value: 'SATISFIED', label: '满意' },
  { value: 'NEUTRAL', label: '一般' },
  { value: 'DISSATISFIED', label: '不满意' }
]

export const ABNORMAL_EVENT_OPTIONS = [
  { value: 'NONE', label: '暂无异常' },
  { value: 'NEED_ATTENTION', label: '需要关注异常' }
]

export const STAFF_ROLE_MAP = {
  CS: 'CS',
  DOCTOR: 'DOCTOR',
  CAREGIVER: 'CAREGIVER',
  pc_customer_service: 'CS',
  pc_doctor: 'DOCTOR',
  mobile_doctor: 'DOCTOR',
  pc_caregiver: 'CAREGIVER'
}

export function createDefaultWorkflow() {
  return {
    communication: {
      channel: 'LOCAL', // 通话方式：本机电话，对应之前页面的 LOCAL
      callStatus: '',
      
      durationSec: 0,
      communicationType: '',
      note: ''
    },
    information: {
      aiSummary: '',
      medicationStatus: '',
      recoveryStatus: '',
      symptoms: [],
      nutrition: '',
      rehabilitation: '',
       hasAbnormalEvent: false, // 保留也可以，后端如果还在用布尔就注释掉本行
      abnormalEvent: 'NONE',
      nextFollowUpAt: '',
      csRemark: ''
    },
    serviceFeedback: {
      riskLevel: 'NORMAL',
      doctorNeeded: false,
      recheckNeeded: false,
      escortNeeded: false,
      stationHelpNeeded: false,
      followUpAction: '',
      assignee: { role: '', id: '' },
      dueAt: '',
      internalNote: ''
    },
    satisfaction: {
      overall: 'NOT_RATED',
      rating: 0,
      resolution: '',
      needsFollowUp: '',
      responseSpeed: '',
      explanationClarity: '',
      comment: ''
    }
  }
}
