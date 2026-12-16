// 专业咨询留言模块私有工具（不进全局 utils，不跨模块 import）
import { MISSING_TEXT, isMissing, safeParseJson } from '../../utils/index.js'

export { MISSING_TEXT, isMissing, safeParseJson }

/* ----------------------------- 枚举字典 ----------------------------- */

// 咨询状态
export const CONSULT_STATUS_TEXT = {
  WAIT_DOCTOR_VIEW: '待医生查看',
  WAIT_DOCTOR_REPLY: '待医生回复',
  DOCTOR_REPLIED: '医生已回复',
  CS_PROCESSING: '客服处理中',
  RESOLVED: '已解决',
  CLOSED: '已关闭',
  NO_REPLY:'无回复'
}

export const CONSULT_STATUS_TAG = {
  WAIT_DOCTOR_VIEW: 'warning',
  WAIT_DOCTOR_REPLY: 'danger',
  DOCTOR_REPLIED: 'primary',
  CS_PROCESSING: 'warning',
  RESOLVED: 'success',
  CLOSED: 'info',
    NO_REPLY:'info'
}

// 紧急度
export const URGENCY_TEXT = {
  NORMAL: '普通',
  ATTENTION: '关注',
  URGENT: '紧急'
}

export const URGENCY_TAG = {
  NORMAL: 'info',
  ATTENTION: 'warning',
  URGENT: 'danger'
}

export const URGENCY_OPTIONS = Object.entries(URGENCY_TEXT).map(([value, label]) => ({ value, label }))

// 推送优先级
export const PRIORITY_TEXT = {
  HIGH: '高优先级',
  MEDIUM: '中优先级',
  NORMAL: '普通优先级'
}

export const PRIORITY_TAG = {
  HIGH: 'danger',
  MEDIUM: 'warning',
  NORMAL: 'info'
}

/* ----------------------------- 展示工具 ----------------------------- */

const AVATAR_PALETTE = [
  '#3b82f6',
  '#8b5cf6',
  '#0ea5e9',
  '#f59e0b',
  '#10b981',
  '#ef4444',
  '#ec4899',
  '#6366f1'
]

export function avatarColor(name) {
  const text = String(name || '?')
  const code = text.charCodeAt(0) || 0
  return AVATAR_PALETTE[code % AVATAR_PALETTE.length]
}

// 11 位手机号脱敏：138****5678
export function maskPhone(phone) {
  if (isMissing(phone)) return ''
  const text = String(phone)
  return /^1\d{10}$/.test(text) ? `${text.slice(0, 3)}****${text.slice(7)}` : text
}

export const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp']

export const getFileExt = (fileName) =>
  String(fileName || '')
    .split('.')
    .pop()
    .toLowerCase()

export const isImageFile = (fileName) => IMAGE_EXTS.includes(getFileExt(fileName))

export function formatFileSize(bytes) {
  const size = Number(bytes)
  if (!Number.isFinite(size) || size <= 0) return MISSING_TEXT
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

// attachmentJson 兼容：字符串数组 / 对象数组（fileName、fileUrl、url、name 等键）
export function parseAttachmentList(attachmentJson) {
  const parsed = safeParseJson(attachmentJson, [])
  const list = Array.isArray(parsed) ? parsed : []
  return list
    .map((item) => {
      if (typeof item === 'string') {
        const url = item
        return {
          fileName: decodeURIComponent(url.split('/').pop() || '附件').split('?')[0] || '附件',
          fileUrl: url
        }
      }
      if (item && typeof item === 'object') {
        const fileUrl = item.fileUrl || item.url || item.path || ''
        if (!fileUrl) return null
        return {
          fileName: item.fileName || item.name || decodeURIComponent(String(fileUrl).split('/').pop() || '附件').split('?')[0] || '附件',
          fileUrl: String(fileUrl),
          fileSize: item.fileSize ?? item.size
        }
      }
      return null
    })
    .filter(Boolean)
}

// 取 URL 末段作为文件名兜底
export function fileNameFromUrl(url) {
  if (isMissing(url)) return '附件'
  const tail = String(url).split('?')[0].split('/').pop()
  try {
    return decodeURIComponent(tail || '附件')
  } catch {
    return tail || '附件'
  }
}

/* --------------------------- 业务派生工具 --------------------------- */

// 患者编号：医保号 / 住院号 / P+id 兜底
export function patientNo(patient) {
  if (!patient) return ''
  return patient.insuranceId || patient.hospitalNo || (patient.id ? `P${patient.id}` : '')
}

// 性别 / 年龄摘要
export function patientMeta(patient) {
  if (!patient) return ''
  return [patient.gender, patient.age ? `${patient.age}岁` : ''].filter(Boolean).join('/')
}

// 疾病摘要
export function patientDisease(patient) {
  if (!patient) return ''
  return patient.diseaseIntro || patient.surgeryType || ''
}

// 手术情况
export function patientSurgery(patient) {
  if (!patient) return ''
  const parts = [patient.surgeryType, patient.surgeryDate].filter((value) => !isMissing(value))
  return parts.length ? parts.join(' · ') : ''
}

// 当前症状摘要：健康快照原因优先，其次注意事项
export function patientSymptom(patient) {
  
  const snapshot = patient?.healthSnapshot
  const reasons = Array.isArray(snapshot?.reasons) ? snapshot.reasons.filter(Boolean) : []
  if (reasons.length) return reasons.join('、')
  if (!isMissing(patient?.precautions)) return String(patient.precautions)
  return ''
}

// 健康管理摘要：快照状态 + PSQI 分层
export function patientHealthSummary(patient) {
  const snapshot = patient?.healthSnapshot
  if (!snapshot || typeof snapshot !== 'object') return ''
  const parts = []
  const statusText = {
    NORMAL: '数据正常',
    ATTENTION: '需要关注',
    ABNORMAL: '数据异常'
  }[snapshot.healthStatus]
  if (statusText) parts.push(statusText)
  if (!isMissing(snapshot.psqiTier)) parts.push(`睡眠 ${snapshot.psqiTier}`)
  else if (snapshot.psqiScore !== undefined && snapshot.psqiScore !== null) parts.push(`PSQI ${snapshot.psqiScore}`)
  return parts.join(' · ')
}

// 医生卡片状态：有回复 → 已回复；有查看时间 → 已查看；否则未查看
export function doctorViewStatus(viewedAt, hasReplied) {
  if (hasReplied) return { key: 'REPLIED', text: '已回复', tag: 'success' }
  if (!isMissing(viewedAt)) return { key: 'VIEWED', text: '已查看', tag: 'warning' }
  return { key: 'NONE', text: '未查看', tag: 'warning' }
}

export function displayText(value, fallback = '—') {
  return isMissing(value) ? fallback : String(value)
}