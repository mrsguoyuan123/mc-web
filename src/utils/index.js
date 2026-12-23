// 全站公共工具与枚举（由 userManagement / roleManagement / doctorManage 三个模块 utils 合并）
// 展示约定：
//   1. 字段不存在（undefined，接口未返回该字段）才显示红色「暂无」
//   2. 字段存在但值为 null / 空串，属于后端明确给空，显示普通「-」，不再标红提示
//   3. 0 为有效值，不判空、不判缺失；全部数据以后端返回为准，前端不臆造

import { BASE_URL } from '../api/frontApikit.js'

/* -------------------------------------------------------------------------- */
/*  通用基础工具                                                                */
/* -------------------------------------------------------------------------- */

// 字段缺失兜底文案：暂无（红色由模板/样式控制）
export const MISSING_TEXT = '暂无'

// 通用空值判断：null / undefined / 空串视为空；0 为有效值，不判空
// 用于脚本守卫、过滤、禁用态等逻辑判断，不区分“字段缺失”还是“明确给空”
export const isMissing = (value) => value === undefined || value === null || value === ''

// 字段是否缺失：仅当字段不存在（undefined）时为 true；null / 空串属于后端明确给空，不算缺失
export const isFieldMissing = (value) => value === undefined

// 值是否为空（字段存在但没值）：null / 空串；undefined 不算空，属于字段缺失
export const isEmptyValue = (value) => value === null || value === ''

// 空值（null / 空串 / undefined）统一展示为「-」，0 等有效值原样展示
export const displayText = (value) =>
  value === undefined || value === null || value === '' ? '-' : String(value)

// 字段展示兜底：字段不存在返回「-」（红色），null / 空串返回「-」，其余原值转字符串
export const fieldText = (value) => {
  if (isFieldMissing(value)) return MISSING_TEXT
  if (isEmptyValue(value)) return '-'
  return String(value)
}

export function getServiceAssignmentPolicy(auth) {
  const user = auth?.user || auth || {}
  const roleCode = String(user.roleCode || auth?.role || '')
  const baseRole = String(user.baseRole || user.role || '')
  const roleList = Array.isArray(user.roles) ? user.roles : []
  const roleCodes = [roleCode, baseRole, ...roleList.flatMap((role) => [role?.code, role?.baseRole])]
    .filter(Boolean)
    .map((value) => String(value).toUpperCase())
  const isCs = roleCodes.some((value) => value === 'CS' || value === 'PC_CUSTOMER_SERVICE')
  const isStation = roleCodes.some((value) =>
    ['CAREGIVER', 'STATION', 'PC_STATION', 'PC_STATION_MANAGER'].includes(value)
  )
  const selfId = user.userId ?? user.id ?? auth?.userId ?? ''
  const selfName = user.name || user.username || '当前账号'
  const selfStaff = selfId === '' ? null : { id: String(selfId), name: selfName }

  const isSelfLocked = (type) =>
    (type === 'CS' && isCs) || (type === 'CAREGIVER' && isStation)

  return {
    isCs,
    isStation,
    selfId: selfId === '' ? '' : String(selfId),
    selfStaff,
    isSelfLocked,
    canAssign: (type) =>
      isSelfLocked(type) || Boolean(auth?.can?.('patient:assign')),
    forcedStaffId: (type) => (isSelfLocked(type) && selfStaff ? selfStaff.id : '')
  }
}

export function normalizeServiceStaffOptions(response) {
  const source = Array.isArray(response)
    ? response
    : response?.list || response?.records || response?.rows || response?.data?.list || []
  if (!Array.isArray(source)) return []
  const result = []
  source.forEach((item) => {
    if (item === undefined || item === null) return
    if (typeof item !== 'object') return
    const id = item.id ?? item.staffId ?? item.userId ?? item.value
    if (id === undefined || id === null || id === '') return
    const name = item.name || item.staffName || item.username || item.label || `人员 ${id}`
    const value = { ...item, id: String(id), name: String(name) }
    if (!result.some((entry) => entry.id === value.id)) result.push(value)
  })
  return result
}

// 字段展示样式：仅字段不存在时标红（暂无），null / 空串 / 有效值均不标红
// 供模板 :class="{ missing: ... }" 使用
export const missingClass = (value) => ({ missing: isFieldMissing(value) })

// 带格式化的字段展示：字段不存在 → 暂无；null / 空串 → 「-」；有效值经 formatter 转换
export const formatFieldText = (value, formatter) => {
  if (isFieldMissing(value)) return MISSING_TEXT
  if (isEmptyValue(value)) return '-'
  return formatter(value)
}

// 时间格式 YYYY-MM-DD HH:mm（withSeconds 时保留秒）；缺失返回「-」
export function formatTime(value, withSeconds = false) {
  if (!value) return '-'
  return String(value).replace('T', ' ').slice(0, withSeconds ? 19 : 16)
}

// 日期格式 YYYY-MM-DD
export function formatDate(value) {
  return value ? String(value).slice(0, 10) : '-'
}

// Filter chart records by a recent time window. Supports 7 and 30 days; defaults to 7.
export function filterRecentChartData(
  list = [],
  days = 7,
  dateKeys = ['day', 'recordDate', 'date', 'createTime', 'updateTime', 'timeText', 'label']
) {
  if (!Array.isArray(list)) return []

  const limit = Number(days) === 30 ? 30 : 7
  const end = new Date()
  end.setHours(23, 59, 59, 999)
  const start = new Date(end)
  start.setDate(start.getDate() - (limit - 1))
  start.setHours(0, 0, 0, 0)

  const parseChartTime = (value) => {
    if (value === undefined || value === null || value === '') return 0
    if (typeof value === 'number') return value

    let text = String(value).trim().replace(' ', 'T')
    if (/^\d{2}-\d{2}$/.test(text)) {
      text = `${end.getFullYear()}-${text}T00:00:00`
    }

    const time = new Date(text).getTime()
    return Number.isFinite(time) ? time : 0
  }

  return list.filter((item) => {
    const rawDate = dateKeys
      .map((key) => item?.[key])
      .find((value) => value !== undefined && value !== null && value !== '')
    const time = parseChartTime(rawDate)
    return time >= start.getTime() && time <= end.getTime()
  })
}

// JSON 字符串解析：失败回退 fallback，不抛错
export function safeParseJson(value, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value === 'object') return value
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

// 兼容分页对象 / 直接数组两种返回形态
export function toPage(res) {
  if (!res) return { list: [], total: 0, page: 1, pageSize: 20 }
  const list = Array.isArray(res) ? res : res.list || []
  return {
    list,
    total: Number(res.total) || 0,
    page: Number(res.page) || 1,
    pageSize: Number(res.pageSize) || 20
  }
}

// 文件地址：相对路径依次尝试 VITE_FILE_BASE_URL / VITE_API_BASE_URL 拼接；完整 http(s) 地址原样返回
export function resolveFileUrl(path) {
  if (isMissing(path)) return ''
  if (/^https?:\/\//i.test(path)) return path
  const fileBase = import.meta.env?.VITE_FILE_BASE_URL || ''
  const apiBase =
    import.meta.env?.VITE_API_BASE_URL || import.meta.env?.VITE_BASE_URL || BASE_URL || ''
  const base = fileBase || apiBase
  const clean = path.startsWith('/') ? path : `/${path}`
  return base ? `${base}${clean}` : clean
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

// 兼容字符串或 { url/photoUrl/fileUrl/... } 形式的单张照片
export function normalizePhotoUrl(photo) {
  if (isMissing(photo)) return ''
  if (typeof photo === 'number') return resolveFileUrl(String(photo))
  if (typeof photo === 'string') {
    const parsed = safeParseJson(photo, null)
    if (parsed && typeof parsed === 'object') return normalizePhotoUrl(parsed)
    return resolveFileUrl(photo.trim())
  }
  if (typeof photo !== 'object') return ''

  const raw = PHOTO_URL_KEYS.map((key) => photo[key]).find((value) => !isMissing(value))
  return raw ? normalizePhotoUrl(raw) : ''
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

  const directUrl = normalizePhotoUrl(value)
  if (directUrl && !seen.has(directUrl)) {
    seen.add(directUrl)
    result.push(directUrl)
  }

  PHOTO_LIST_KEYS.forEach((key) => collectPhotoUrls(value[key], result, seen))
  if (value.photoCheck) collectPhotoUrls(value.photoCheck, result, seen)
  if (Array.isArray(value.checkins)) {
    value.checkins.forEach((checkin) => collectPhotoUrls(checkin, result, seen))
  }
}

// 统一拍平 photos / photoUrlList / photoCheck / checkins 下的照片，去重并转成可访问 URL
export function normalizePhotoList(value) {
  if (isMissing(value)) return []
  const result = []
  collectPhotoUrls(value, result, new Set())
  return result
}

/* -------------------------------------------------------------------------- */
/*  健康状态（用户管理 / 医生管理共用）                                          */
/* -------------------------------------------------------------------------- */

export const HEALTH_STATUS_OPTIONS = ['NORMAL', 'ATTENTION', 'ABNORMAL']

// el-select 选项：value 为后端英文码值，label 为中文文案
export const HEALTH_STATUS_SELECT_OPTIONS = [
  { value: 'NORMAL', label: '良好' },
  { value: 'ATTENTION', label: '关注' },
  { value: 'ABNORMAL', label: '警告' }
]

// 旧中文值/英文码值统一归一化为后端英文码值，未知值原样返回
export function normalizeHealthStatus(status) {
  if (isMissing(status)) return status
  const normalized = String(status).trim().toUpperCase()
  if (status === '良好' || normalized === 'GOOD' || normalized === 'NORMAL') return 'NORMAL'
  if (status === '关注' || normalized === 'ATTENTION') return 'ATTENTION'
  if (
    status === '警告' ||
    status === '异常' ||
    normalized === 'ABNORMAL' ||
    normalized === 'WARNING'
  ) {
    return 'ABNORMAL'
  }
  return status
}

export const HEALTH_STATUS_TAG_TYPE = {
  GOOD: 'success',
  NORMAL: 'success',
  ATTENTION: 'warning',
  ABNORMAL: 'danger',
  WARNING: 'danger',
  // 兼容旧中文值
  良好: 'success',
  关注: 'warning',
  警告: 'danger'
}

export const HEALTH_STATUS_TEXT = {
  GOOD: '良好',
  NORMAL: '良好',
  ATTENTION: '关注',
  ABNORMAL: '警告',
  WARNING: '警告',
  // 兼容旧中文值
  良好: '良好',
  关注: '关注',
  警告: '警告',
  异常: '警告'
}

// el-tag 类型（英文码值版）
export const HEALTH_STATUS_TAG = {
  GOOD: 'success',
  NORMAL: 'success',
  ATTENTION: 'warning',
  ABNORMAL: 'danger'
}

// 健康状态 → 中文文案；未知码值原样展示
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
export function formatSecToMinSec(sec) {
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
/*  用户管理域枚举与工具                                                        */
/* -------------------------------------------------------------------------- */

// 风险等级（risk-alerts 接口枚举 LOW/MEDIUM/HIGH）
export const RISK_LEVEL_TEXT = {
  HIGH: '高风险',
  MEDIUM: '中风险',
  LOW: '低风险'
}

// 会话消息发送人角色（Message.senderType 枚举）
export const SENDER_TYPE_TEXT = {
  PATIENT: '用户',
  CS: '客服',
  CAREGIVER: '驻点',
  DOCTOR: '医生',
  AI: '智能客服',
  SYSTEM: '系统'
}

export const MESSAGE_TYPE_TEXT = {
  TEXT: '文本',
  IMAGE: '图片',
  HEALTH_CARD: '健康卡片',
  CALL_RECORD: '通话记录'
}

// 服务关系变更类型（PatientServiceRelationLog.relationType）
export const RELATION_TYPE_TEXT = {
  CS: '客服',
  CAREGIVER: '陪诊师',
  DOCTOR: '医生'
}

// 从健康看板 latest 记录里取某类型最新一条
export function latestRecord(records, type) {
  const list = Array.isArray(records) ? records : []
  return list.find((item) => item && item.type === type) || null
}

export function recordMetrics(record) {
  return safeParseJson(record && record.metricsJson, {}) || {}
}

/* -------------------------------------------------------------------------- */
/*  角色管理域枚举                                                              */
/* -------------------------------------------------------------------------- */

// 适用端（SysRole.terminal：PC / MOBILE / ALL）
export const TERMINAL_TEXT = {
  PC: '电脑端',
  MOBILE: '手机端',
  ALL: '全部'
}

// 数据范围（SysRole.dataScope）
export const DATA_SCOPE_TEXT = {
  ALL: '全部数据',
  HOSPITAL: '本院数据',
  DEPARTMENT: '本科室',
  STATION: '驻点数据',
  SELF: '本人/指定客户',
  CUSTOM: '自定义范围'
}

/* -------------------------------------------------------------------------- */
/*  医生管理域枚举与工具                                                        */
/* -------------------------------------------------------------------------- */

// 职称（title 为中文直传枚举；层级：主任医师 > 副主任医师 > 主治医师 > 住院医师）
export const TITLE_OPTIONS = ['主任医师', '副主任医师', '主治医师', '住院医师']

// 职称标签配色
export const TITLE_TAG_STYLE = {
  主任医师: { color: '#2563eb', background: 'rgba(232,241,255,0.6)' },
  副主任医师: { color: '#0891b2', background: 'rgba(207,250,254,0.6)' },
  主治医师: { color: '#16a34a', background: 'rgba(220,252,231,0.6)' },
  住院医师: { color: '#d97706', background: 'rgba(254,243,199,0.6)' }
}

// 职称简称（设计稿标签/下拉展示用；提交仍以 swagger 中文枚举全称直传）
export const TITLE_SHORT = {
  主任医师: '主诊',
  副主任医师: '副主诊',
  主治医师: '主治',
  住院医师: '住院'
}

// 职称 → 简称；未知值原样返回，不臆造
export function shortTitle(title) {
  if (isMissing(title)) return MISSING_TEXT
  return TITLE_SHORT[title] || String(title)
}

// 医疗团队标签配色（按设计稿）：主治为浅灰底，其余职称（主诊/住院等）为深色底白字
export function teamChipTheme(title) {
  return title === '主治医师' ? 'light' : 'dark'
}

// 执业状态（doctorStatus）
export const DOCTOR_STATUS_TEXT = {
  ACTIVE: '在岗',
  SUSPENDED: '停用',
  RESIGNED: '离职',
  CANCELLED: '注销'
}

// 状态筛选下拉（数组形态，便于 el-option 遍历）
export const DOCTOR_STATUS_OPTIONS = Object.entries(DOCTOR_STATUS_TEXT).map(([value, label]) => ({
  value,
  label
}))

// 状态标签 el-tag 类型
export const DOCTOR_STATUS_TAG = {
  ACTIVE: { type: 'success' },
  SUSPENDED: { type: 'warning' },
  RESIGNED: { type: 'info' },
  CANCELLED: { type: 'danger' }
}

// D2 医生层级由临床职称派生，后端 DoctorView 不提供 level 字段
export const DOCTOR_LEVEL_MAP = {
  主任医师: '主诊',
  副主任医师: '主诊',
  主治医师: '主治',
  住院医师: '住院'
}

export const DOCTOR_LEVEL_OPTIONS = ['主诊', '主治', '住院']

export function levelOf(doctor) {
  const title = typeof doctor === 'string' ? doctor : doctor?.title
  return DOCTOR_LEVEL_MAP[title] || MISSING_TEXT
}

export function doctorStatusOf(status) {
  return {
    text: DOCTOR_STATUS_TEXT[status] || MISSING_TEXT,
    type: DOCTOR_STATUS_TAG[status]?.type || 'info'
  }
}

export function buildDoctorStats(doctors = [], total) {
  const list = Array.isArray(doctors) ? doctors : []
  return {
    total: total ?? list.length,
    main: list.filter((doctor) => levelOf(doctor) === '主诊').length,
    attending: list.filter((doctor) => levelOf(doctor) === '主治').length,
    resident: list.filter((doctor) => levelOf(doctor) === '住院').length,
    stopped: list.filter((doctor) => doctor?.doctorStatus !== 'ACTIVE').length
  }
}

// 普通整数 ID 按接口文档以 number 提交；超出安全整数的雪花 ID 保留字符串，避免精度丢失
export function toIdValue(value) {
  if (isMissing(value)) return undefined
  const numeric = Number(value)
  return Number.isSafeInteger(numeric) ? numeric : String(value)
}

export function splitExpertise(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean)
  return String(value || '')
    .split(/[、,，\s]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

// 性别（swagger 未约束枚举，沿用全站「男/女」中文直传约定）
export const GENDER_OPTIONS = ['男', '女']

// 变更历史类型（DoctorChangeLog.changeType）
export const CHANGE_TYPE_TEXT = {
  TITLE: '职称调整',
  TEAM: '团队调整',
  STATUS: '状态变更',
  INFO: '信息变更'
}

// 变更内容：拼接 beforeJson/afterJson 的前后值，解析失败时回退原文
export function formatChangeContent(beforeJson, afterJson) {
  const before = safeParseJson(beforeJson)
  const after = safeParseJson(afterJson)
  if (!before && !after) {
    return [beforeJson, afterJson].filter((item) => !isMissing(item)).join(' → ') || '-'
  }
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})])
  const lines = []
  keys.forEach((key) => {
    const from = before?.[key]
    const to = after?.[key]
    lines.push(`${key}：${isMissing(from) ? '空' : from} → ${isMissing(to) ? '空' : to}`)
  })
  return lines.length ? lines.join('；') : '-'
}

// 变更历史整句：「{医生} {主语}由「前」变更为「后」，原因：xxx」，对齐设计稿胶囊行
export function formatChangeSentence({ changeType, beforeJson, afterJson, reason, doctorName } = {}) {
  const before = safeParseJson(beforeJson)
  const after = safeParseJson(afterJson)

  // 从 before/after JSON 中取可读值；状态枚举转中文，其余取原始值
  const pickValue = (obj) => {
    if (obj === null || obj === undefined || obj === '') return ''
    if (typeof obj !== 'object') return String(obj)
    if ('doctorStatus' in obj) {
      return DOCTOR_STATUS_TEXT[obj.doctorStatus] || String(obj.doctorStatus)
    }
    if ('title' in obj) return String(obj.title)
    if ('managerId' in obj) return obj.managerName || String(obj.managerId ?? '')
    return Object.values(obj)
      .map((value) => (value && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '')))
      .join('、')
  }

  const subjectMap = { STATUS: '状态', TITLE: '职称', TEAM: '团队', INFO: '信息' }
  const subject = subjectMap[changeType] || '信息'
  const from = pickValue(before)
  const to = pickValue(after)
  let sentence = `${doctorName || ''} ${subject}由「${from || '空'}」变更为「${to || '空'}」`.trim()
  if (!isMissing(reason)) sentence += `，原因：${reason}`
  return sentence
}

// 消息场景字典：以本地兜底为底，用消息模板接口返回的 scene -> sceneName 覆盖/补齐
// 模板列表可能不含全部场景，因此保留兜底；接口中文名优先，避免硬编码与后端不一致
export function buildSceneMeta(templates, fallback = {}) {
  const list = Array.isArray(templates) ? templates : templates?.list
  const meta = { ...fallback }
  if (!Array.isArray(list)) return meta
  list.forEach((item) => {
    if (item && item.scene && item.sceneName) meta[item.scene] = item.sceneName
  })
  return meta
}
