// 全站公共工具与枚举（由 userManagement / roleManagement / doctorManage 三个模块 utils 合并）
// 展示约定：
//   1. 字段不存在（undefined，接口未返回该字段）才显示红色「接口未提供」
//   2. 字段存在但值为 null / 空串，后端明确为空，展示普通「-」，不标红
//   3. 0 是有效值，不判空、不判缺失；全部以接口返回为准，前端不补默认值

import { BASE_URL } from '../api/frontApikit.js'

/* -------------------------------------------------------------------------- */
/*  通用基础工具                                                              */
/* -------------------------------------------------------------------------- */

// 字段缺失兜底文案：接口未提供（红色由模板/样式控制）
export const MISSING_TEXT = '接口未提供'

// 通用空值判断：null / undefined / 空串视为空；0 为有效值，不判空
// 用于脚本内部守卫、过滤、禁用逻辑，不区分“字段不存在”和“值为空”
export const isMissing = (value) => value === undefined || value === null || value === ''

// 字段是否缺失：仅 undefined 代表接口没有返回该字段
export const isFieldMissing = (value) => value === undefined

// 值为空（字段存在，但内容是空）：null / 空串
export const isEmptyValue = (value) => value === null || value === ''

// 简易展示：undefined / null / '' → '-'，其余转字符串
export const displayText = (value) =>
  value === undefined || value === null || value === '' ? '-' : String(value)

// 字段展示兜底：遵守上面约定
export const fieldText = (value) => {
  if (isFieldMissing(value)) return MISSING_TEXT
  if (isEmptyValue(value)) return '暂无'
  return String(value)
}

// 样式辅助：仅字段不存在时 missing 标记，用于标红
export const missingClass = (value) => ({ missing: isFieldMissing(value) })

// 带格式化的字段展示
export const formatFieldText = (value, formatter) => {
  if (isFieldMissing(value)) return MISSING_TEXT
  if (isEmptyValue(value)) return '-'
  return formatter(value)
}

// 时间格式化：YYYY-MM-DD HH:mm；withSeconds=true 保留秒
export function formatTime(value, withSeconds = false) {
  if (!value) return '-'
  return String(value).replace('T', ' ').slice(0, withSeconds ? 19 : 16)
}

// 仅日期：YYYY-MM-DD
export function formatDate(value) {
  return value ? String(value).slice(0, 10) : '-'
}

// 图表近 N 天过滤，支持 7 / 30
export function filterRecentChartRecords(
  list = [],
  days = 7,
  dateKeys = ['day', 'recordDate', 'date', 'createTime', 'updateTime', 'timeText', 'label']
) {
  if (!Array.isArray(list)) return []
  const limit = days === 30 ? 30 : 7
  const end = new Date()
  end.setHours(23, 59, 59, 999)
  const start = new Date(end)
  start.setDate(start.getDate() - limit)
  start.setHours(0, 0, 0, 0)

  const parseTime = (v) => {
    if (isMissing(v)) return 0
    if (typeof v === 'number') return v
    let s = String(v).trim().replace(' ', 'T')
    if (/^\d{2}-\d{2}$/.test(s)) {
      s = `${end.getFullYear()}-${s}T00:00:00`
    }
    return new Date(s).getTime()
  }

  return list.filter((item) => {
    const raw = dateKeys.map((k) => item?.[k]).find((v) => !isMissing(v))
    const t = parseTime(raw)
    return t >= start.getTime() && t <= end.getTime()
  })
}

// JSON 安全解析，失败返回 fallback
export function safeParseJson(value, fallback = null) {
  if (isMissing(value)) return fallback
  if (typeof value === 'object') return value
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

// 分页结果统一包装，兼容原始数组或者分页对象
export function toPage(res) {
  if (!res) return { list: [], total: 0, page: 1, pageSize: 10 }
  const list = Array.isArray(res) ? res : res.list || []
  return {
    list,
    total: Number(res.total ?? list.length) || 0,
    page: Number(res.page) || 1,
    pageSize: Number(res.pageSize) || 10
  }
}

// 文件地址拼接
export function resolveFileUrl(path) {
  if (isMissing(path)) return ''
  if (/^https?:\/\//i.test(path)) return path
  const base = import.meta.env.VITE_FILE_BASE_URL || BASE_URL
  const clean = path.startsWith('/') ? path : `/${path}`
  return `${base}${clean}`
}

const PHOTO_URL_KEYS = [
  'url',
  'path',
  'fileUrl',
  'photoUrl',
  'imageUrl',
  'mediaUrl',
  'attachmentUrl',
  'previewUrl'
]
const PHOTO_LIST_KEYS = ['photos', 'photoUrlList', 'originalPhotos']

export function normalizePhotoUrl(photo) {
  if (isMissing(photo)) return ''
  if (typeof photo === 'number') return resolveFileUrl(String(photo))
  if (typeof photo === 'string') {
    const parsed = safeParseJson(photo, null)
    if (parsed && typeof parsed === 'object') return normalizePhotoUrl(parsed)
    return resolveFileUrl(photo.trim())
  }
  if (typeof photo !== 'object') return ''
  const raw = PHOTO_URL_KEYS.map((k) => photo[k]).find((v) => !isMissing(v))
  return raw ? resolveFileUrl(raw) : ''
}

function collectPhotoUrls(value, result, seen) {
  if (isMissing(value)) return
  if (typeof value === 'string') {
    const parsed = safeParseJson(value, null)
    if (parsed && typeof parsed === 'object') {
      collectPhotoUrls(parsed, result, seen)
      return
    }
    const url = normalizePhotoUrl(value)
    if (url && !seen.has(url)) {
      seen.add(url)
      result.push(url)
    }
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectPhotoUrls(item, result, seen))
    return
  }
  if (typeof value !== 'object') return

  const direct = normalizePhotoUrl(value)
  if (direct && !seen.has(direct)) {
    seen.add(direct)
    result.push(direct)
  }
  PHOTO_LIST_KEYS.forEach((k) => collectPhotoUrls(value[k], result, seen))
  if (value.photoCheck) collectPhotoUrls(value.photoCheck, result, seen)
  if (Array.isArray(value.checkins)) {
    value.checkins.forEach((c) => collectPhotoUrls(c, result, seen))
  }
}

export function normalizePhotoList(value) {
  if (isMissing(value)) return []
  const out = []
  const seen = new Set()
  collectPhotoUrls(value, out, seen)
  return out
}

/* -------------------------------------------------------------------------- */
/*  健康状态（用户管理 / 医生共用）                                           */
/* -------------------------------------------------------------------------- */

export const HEALTH_STATUS_OPTIONS = ['GOOD', 'ATTENTION', 'ABNORMAL']

export const HEALTH_STATUS_SELECT = [
  { value: 'GOOD', label: '良好' },
  { value: 'ATTENTION', label: '关注' },
  { value: 'ABNORMAL', label: '异常' }
]

export function normalizeHealthStatus(status) {
  if (isMissing(status)) return status
  const s = String(status).trim().toUpperCase()
  if (status === '良好' || s === 'GOOD' || s === 'NORMAL') return 'GOOD'
  if (status === '关注' || s === 'ATTENTION') return 'ATTENTION'
  if (status === '异常' || s === 'ABNORMAL' || s === 'WARNING') return 'ABNORMAL'
  return status
}

export const HEALTH_STATUS_TAG_TYPE = {
  GOOD: 'success',
  ATTENTION: 'warning',
  ABNORMAL: 'danger',
  NORMAL: 'success',
  WARNING: 'danger',
  良好: 'success',
  关注: 'warning',
  异常: 'danger'
}

export const HEALTH_STATUS_TEXT = {
  GOOD: '良好',
  NORMAL: '良好',
  ATTENTION: '关注',
  ABNORMAL: '异常',
  WARNING: '异常',
  良好: '良好',
  关注: '关注',
  异常: '异常'
}

export function healthStatusText(status) {
  if (isMissing(status)) return MISSING_TEXT
  const normalized = normalizeHealthStatus(status)
  return HEALTH_STATUS_TEXT[normalized] || '未知'
}

/* -------------------------------------------------------------------------- */
/*  陪诊、上门服务（visit / caregiver task）枚举与工具                          */
/* 对齐表格：taskCompleted / serviceAreaName / recoveryDescription / checkins  */
/* -------------------------------------------------------------------------- */

export const TASK_COMPLETED_TEXT = {
  COMPLETED: '服务完成'
}
export const TASK_COMPLETED_TAG_TYPE = {
  COMPLETED: 'success'
}

export const CHECKIN_TYPE_TEXT = {
  ARRIVE: '到达',
  LEAVE: '离开'
}

/**
 * 时长格式化：输入总分钟数
 * @param {number} minutes
 * @returns {string}
 */
export function formatDuration(minutes) {
  if (isMissing(minutes)) return '-'
  const num = Number(minutes)
  if (!Number.isFinite(num) || num <= 0) return '-'
  const h = Math.floor(num / 60)
  const m = num % 60
  if (h > 0) return `${h}小时${m}分钟`
  return `${m}分钟`
}
export function formatSecToMinSec(sec)  {
  if (!sec && sec !== 0) return ''
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}分${s}秒`
}

/**
 * 计算服务时长（分钟）
 * 开始：优先第一条打卡 capturedAt；回退 createTime
 * 结束：checkoutAt
 * @param {any} item
 * @returns {number|null}
 */
export function calcServiceDurationMin(item) {
  const checkins = checkinsOf(item)
  const firstCheckin = checkins[0]
  const startRaw = firstCheckin?.capturedAt ?? item?.createTime
  const endRaw = item?.checkoutAt
  if (isMissing(startRaw) || isMissing(endRaw)) return null

  const start = new Date(startRaw)
  const end = new Date(endRaw)
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return null
  const diffMin = Math.round((end.getTime() - start.getTime()) / 60000)
  return diffMin > 0 ? diffMin : null
}

export function checkinsOf(item) {
  return Array.isArray(item?.checkins) ? item.checkins : []
}

export function visitPhotos(item) {
  return normalizePhotoList(item)
}

export function visitCaregiverValue(item) {
  return item?.caregiverName
}

export function visitAreaValue(item) {
  return item?.serviceAreaName
}

export function visitTimeValue(item) {
  const checkins = checkinsOf(item)
  const firstCheckin = checkins[0]
  return firstCheckin?.capturedAt ?? item?.createTime
}

export function visitContentValue(item) {
  return isMissing(item?.recoveryDescription) ? item?.content : item.recoveryDescription
}

export function hasLeftTrace(item) {
  return !!item?.leftTrace
}

export function visitStatusType(status) {
  return TASK_COMPLETED_TAG_TYPE[status] ?? 'info'
}

export function enumText(map, val) {
  if (isFieldMissing(val)) return MISSING_TEXT
  return map[val] ?? String(val)
}

/* -------------------------------------------------------------------------- */
/*  用户管理域枚举与工具                                                       */
/* -------------------------------------------------------------------------- */

export const RISK_LEVEL_TEXT = {
  HIGH: '高风险',
  MEDIUM: '中风险',
  LOW: '低风险'
}

export const SENDER_ROLE_TEXT = {
  PATIENT: '用户',
  CS: '客服',
  CAREGIVER: '驻点',
  DOCTOR: '医生',
  AI: '智能助手',
  SYSTEM: '系统'
}

export const MESSAGE_TYPE_TEXT = {
  TEXT: '文本',
  IMAGE: '图片',
  HEALTH_CARD: '健康卡片',
  CALL_RECORD: '通话记录'
}

export const SERVICE_RELATION_TEXT = {
  CS: '客服',
  CAREGIVER: '陪诊师',
  DOCTOR: '医生'
}

export function latestRecordByType(records, type) {
  const list = Array.isArray(records) ? records : []
  return list.find((r) => r && r.type === type) || null
}

export function parseRecordMetrics(record) {
  return safeParseJson(record?.metricsJson, {})
}

/* -------------------------------------------------------------------------- */
/*  角色管理域枚举                                                            */
/* -------------------------------------------------------------------------- */

export const TERMINAL_TEXT = {
  PC: '电脑端',
  MOBILE: '手机端',
  ALL: '全部'
}

export const DATA_SCOPE_TEXT = {
  ALL: '全部数据',
  HOSPITAL: '本院',
  DEPARTMENT: '本科室',
  STATION: '驻点',
  SELF: '本人',
  CUSTOM: '自定义'
}

/* -------------------------------------------------------------------------- */
/*  医生管理域枚举与工具                                                       */
/* -------------------------------------------------------------------------- */

export const TITLE_OPTIONS = [
  '主任医师',
  '副主任医师',
  '主治医师',
  '住院医师'
]

export const TITLE_SHORT = {
  '主任医师': '主诊',
  '副主任医师': '副主诊',
  '主治医师': '主治',
  '住院医师': '住院'
}

export function shortTitle(title) {
  if (isMissing(title)) return MISSING_TEXT
  return TITLE_SHORT[title] || String(title)
}

export function chipThemeByTitle(title) {
  return title === '主治医师' ? 'light' : 'dark'
}

export const DOCTOR_STATUS_TEXT = {
  ACTIVE: '在岗',
  SUSPENDED: '停用',
  RESIGNED: '已离职',
  CANCELLED: '注销'
}

export const DOCTOR_STATUS_TAG = {
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  RESIGNED: 'info',
  CANCELLED: 'danger'
}

export const DOCTOR_LEVEL_MAP = {
  '主任医师': '主诊',
  '副主任医师': '主诊',
  '主治医师': '主治',
  '住院医师': '住院'
}

export function doctorLevel(doc) {
  const title = typeof doc === 'string' ? doc : doc?.title
  return DOCTOR_LEVEL_MAP[title] || MISSING_TEXT
}

export function doctorStatusInfo(status) {
  return {
    text: DOCTOR_STATUS_TEXT[status] || MISSING_TEXT,
    type: DOCTOR_STATUS_TAG[status] || 'info'
  }
}

export function doctorStats(list, total) {
  const arr = Array.isArray(list) ? list : []
  return {
    total: total ?? arr.length,
    main: arr.filter((d) => doctorLevel(d) === '主诊').length,
    attending: arr.filter((d) => doctorLevel(d) === '主治').length,
    resident: arr.filter((d) => doctorLevel(d) === '住院').length,
    stopped: arr.filter((d) => d?.status !== 'ACTIVE').length
  }
}

export function safeIdValue(v) {
  if (isMissing(v)) return undefined
  const n = Number(v)
  return Number.isSafeInteger(n) ? n : String(v)
}

export function splitExpertise(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean)
  return String(v || '')
    .split(/[、,，\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)
}

export const GENDER_OPTIONS = ['男', '女']

export const CHANGE_LOG_TYPE_TEXT = {
  TITLE: '职称变更',
  TEAM: '团队变更',
  STATUS: '状态变更',
  INFO: '资料变更'
}

export function formatChangeLogContent({ changeType, before, after, reason, doctorName }) {
  const pick = (obj) => {
    if (isMissing(obj)) return ''
    if (typeof obj !== 'object') return String(obj)
    if ('doctorStatus' in obj) return DOCTOR_STATUS_TEXT[obj.doctorStatus] ?? String(obj.doctorStatus)
    if ('title' in obj) return obj.title
    return Object.values(obj)
      .map((v) => (isMissing(v) ? '' : String(v)))
      .join('、')
  }
  const map = {
    TITLE: { subject: '职称' },
    TEAM: { subject: '团队' },
    STATUS: { subject: '状态' },
    INFO: { subject: '资料' }
  }
  const subject = map[changeType]?.subject || '信息'
  const from = pick(before) || '空'
  const to = pick(after) || '空'
  let text = `${doctorName || ''} ${subject}由「${from}」变更为「${to}」`.trim()
  if (!isMissing(reason)) text += `，原因：${reason}`
  return text
}

export function buildSceneMeta(templates, fallback = {}) {
  const list = Array.isArray(templates) ? templates : templates?.list || []
  const meta = { ...fallback }
  list.forEach((item) => {
    if (item && item.scene && item.sceneName) meta[item.scene] = item.sceneName
  })
  return meta
}
