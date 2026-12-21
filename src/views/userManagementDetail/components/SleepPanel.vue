<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  CircleCheck,
  Clock,
  Connection,
  Delete,
  Document,
  Edit,
  Plus,
  Moon,
  Refresh,
  RefreshRight,
  Timer,
  Delete as DeleteIcon
} from '@element-plus/icons-vue'
import {
  getLatestSleepAssessmentByPatientId,
  getSleepAssessmentsByPatientId,
  getSleepDeviceByPatientId,
  saveSleepAssessmentAdviceById,
  regenerateSleepAssessmentAdviceById,
  getSleepPsqiQuestionConfigByPatientId,
  saveSleepPsqiQuestionConfigByPatientId
} from '../../../api/index.js'
import { MISSING_TEXT, displayText, formatTime, safeParseJson } from '../../../utils/index.js'

const props = defineProps({
  patientId: { type: [String, Number], default: '' }
})

const DIMENSION_OPTIONS = ['睡眠质量', '入睡时间', '睡眠时间', '睡眠效率', '睡眠障碍', '催眠药物', '日间功能']
// value 与后端题类型正则 single|multi|number 对齐（注意多选用 multi）
const QUESTION_TYPE_OPTIONS = [
  { label: '单选', value: 'single' },
  { label: '多选', value: 'multi' },
  { label: '数值输入', value: 'number' }
]

const loading = ref(false)
const adviceSaving = ref(false)
const adviceRegenerating = ref(false)
const deviceRefreshing = ref(false)
const assessments = ref([])
const selectedAssessmentId = ref('')
const device = ref({})
const questions = ref([])
const questionDialogVisible = ref(false)
const questionDialogIsCreate = ref(true)
const questionFormRef = ref()
const questionForm = reactive(createDefaultQuestionForm())
const questionRules = {
  content: [{ required: true, message: '请输入题目内容', trigger: 'blur' }],
  dimensions: [{ required: true, validator: validateQuestionDimensions, trigger: 'change' }]
}
const adviceEditing = ref(false)
const adviceDraft = ref('')
const draggingQuestionId = ref('')
const dragOverQuestionId = ref('')
// 题目配置全量保存（新增/编辑/启停/排序）进行中，期间禁用所有题目操作
const questionSaving = ref(false)

const selectedAssessment = computed(() =>
  assessments.value.find((item) => item.localId === selectedAssessmentId.value) || assessments.value[0] || null
)
const selectedDimensions = computed(() => selectedAssessment.value?.dimensions || [])

watch(selectedAssessment, (value) => {
  adviceEditing.value = false
  adviceDraft.value = value?.aiSuggestion || ''
})

watch(
  () => props.patientId,
  (value, oldValue) => {
    if (value && value !== oldValue) loadAll()
  }
)

function asId(value) {
  return value === undefined || value === null || value === '' ? '' : String(value)
}

// 新增题目的临时业务 ID：全量 PUT 后端要求每题 id 非空且可解析为 Long，又无独立新增接口。
// 生成 18 位纯数字串（13 位毫秒时间戳 + 4 位随机 + 1 位序列），全程按字符串传递、不参与数值运算，
// 数值范围远小于 Long 上限且不与 19 位雪花 ID 冲突；保存成功后由后端返回的权威 id 覆盖。
let questionIdSeq = 0
function genTempQuestionId() {
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0')
  questionIdSeq = (questionIdSeq + 1) % 10
  return `${Date.now()}${random}${questionIdSeq}`
}

function pickFirst(source, keys) {
  for (const key of keys) {
    const value = source?.[key]
    if (value !== undefined && value !== null && value !== '') return value
  }
  return ''
}

function toArray(response) {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.list)) return response.list
  if (Array.isArray(response?.records)) return response.records
  if (Array.isArray(response?.rows)) return response.rows
  if (Array.isArray(response?.data)) return response.data
  if (response?.data && typeof response.data === 'object') return toArray(response.data)
  return []
}

function createDefaultQuestionForm() {
  return { localId: '', id: '', content: '', dimensions: [''], type: 'single', active: true }
}

function validateQuestionDimensions(rule, value, callback) {
  const dimensions = normalizeDimensionList(value)
  if (!dimensions.length) {
    callback(new Error('请至少填写一个评估维度'))
    return
  }
  if (dimensions.some((dimension) => dimension.length > 64)) {
    callback(new Error('每个评估维度不能超过 64 个字符'))
    return
  }
  if (dimensions.join(',').length > 64) {
    callback(new Error('评估维度总长度不能超过 64 个字符，请精简维度内容'))
    return
  }
  callback()
}

function normalizeDimensionList(value) {
  let source = value
  if (source === undefined || source === null || source === '') return []
  if (typeof source === 'string') {
    const parsed = safeParseJson(source, null)
    if (Array.isArray(parsed)) source = parsed
    else source = source.split(/[,，、;；\r\n]+/)
  }
  if (!Array.isArray(source)) source = [source]
  const result = []
  source.forEach((entry) => {
    if (entry && typeof entry === 'object') {
      entry = entry.name ?? entry.label ?? entry.dimensionName ?? entry.value ?? ''
    }
    String(entry ?? '')
      .split(/[,，、;；\r\n]+/)
      .forEach((part) => {
        const dimension = part.trim()
        if (dimension && !result.includes(dimension)) result.push(dimension)
      })
  })
  return result
}

function questionTypeByDimensions(dimensions, originalType = '') {
  if (dimensions.length > 1) return 'multi'
  return normalizeQuestionType(originalType) === 'number' ? 'number' : 'single'
}

function scoreTierText(score) {
  if (score >= 15) return '睡眠质量很差'
  if (score >= 8) return '睡眠质量差'
  return '睡眠质量良好'
}

function dimensionResult(score, maxScore) {
  const ratio = maxScore ? score / maxScore : 0
  if (ratio >= 0.75) return '偏高'
  if (ratio >= 0.5) return '一般'
  if (ratio > 0) return '轻度'
  return '良好'
}

function normalizeDimensions(item) {
  let raw = safeParseJson(item?.dimensionsJson ?? item?.dimensions, undefined)
  if (!Array.isArray(raw) && raw && typeof raw === 'object') {
    raw = Object.entries(raw).map(([key, value]) =>
      value && typeof value === 'object' ? { label: key, ...value } : { label: key, score: value }
    )
  }
  const source = Array.isArray(raw) ? raw : []
  return DIMENSION_OPTIONS.map((label, index) => {
    const found = source.find((dimension) => {
      const name = String(dimension?.name || dimension?.label || dimension?.dimensionName || '').trim()
      return name && (name.includes(label) || label.includes(name))
    }) || source[index] || {}
    const score = Number(found.score ?? found.value ?? found.dimensionScore ?? 0) || 0
    const maxScore = Number(found.maxScore ?? found.totalScore ?? found.fullScore ?? 3) || 3
    return {
      label: found.label || found.name || found.dimensionName || label,
      score,
      maxScore,
      result: found.result || found.resultText || found.level || dimensionResult(score, maxScore)
    }
  })
}

function buildAdvice(score, tierText, dimensions) {
  const focusDimensions = dimensions
    .filter((item) => item.maxScore && item.score / item.maxScore >= 0.67)
    .map((item) => item.label)
  const focusText = focusDimensions.length ? `当前需要重点关注${focusDimensions.join('、')}。` : '当前各维度风险相对平稳。'
  return `本次 PSQI 总分为 ${score} 分，提示${tierText}。${focusText}建议保持规律作息，固定起床时间，睡前减少咖啡因、酒精、饱餐和电子屏幕刺激，可配合呼吸放松或助眠音乐；请持续记录入睡时长、夜醒、总睡眠时间和日间精神状态，若睡眠问题持续影响日常生活，请及时联系医生评估。`
}

function normalizeAssessment(item, index) {
  const dimensions = normalizeDimensions(item)
  const score = Number(item.score ?? item.totalScore ?? dimensions.reduce((sum, dimension) => sum + dimension.score, 0)) || 0
  const tierText = item.tierText || item.tierName || item.resultText || scoreTierText(score)
  const assessmentTime = item.createTime || item.assessmentTime || item.updateTime || ''
  const id = asId(item.id) || `local-assessment-${index}-${Date.now()}`
  const status = String(item.status || '').toUpperCase()
  return {
    ...item,
    id,
    localId: id,
    patientId: asId(item.patientId || props.patientId),
    score,
    totalScore: Number(item.totalScore ?? 21) || 21,
    tierText,
    dimensions,
    aiSuggestion: item.aiSuggestion || item.advice || item.suggestion || buildAdvice(score, tierText, dimensions),
    assessmentTime,
    assessmentTimeText: formatTime(assessmentTime),
    statusText: status === 'DRAFT' ? '草稿' : status === 'SUBMITTED' || status === 'COMPLETED' ? '已提交' : '已评估',
    valid: item.valid ?? 1
  }
}

function normalizeAssessments(list) {
  return list.map((item, index) => normalizeAssessment(item, index)).sort((a, b) => {
    const timeA = new Date(String(a.assessmentTime).replace(' ', 'T')).getTime() || 0
    const timeB = new Date(String(b.assessmentTime).replace(' ', 'T')).getTime() || 0
    return timeB - timeA
  })
}

function normalizePercent(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback
  const number = Number(String(value).replace('%', ''))
  return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : fallback
}

function normalizeDevice(response) {
  const list = toArray(response)
  const raw = list.find((item) => String(item.deviceType || '').toUpperCase().includes('SLEEP')) || list[0]
  if (!raw) return {}
  const status = String(raw.status || '').toUpperCase()
  const disconnected = ['DISCONNECTED', 'UNBOUND', 'OFFLINE', '0', 'INACTIVE'].includes(status)
  const connected = typeof raw.connected === 'boolean' ? raw.connected : !disconnected
  // DeviceBinding 只有 lastSyncedAt（同步时间），没有连接时间字段；
  // 连接时间保留对未来字段的兼容，后端不返回时按「接口未提供」处理，不再拿 updateTime/lastActiveAt 冒充
  const connectedKeys = ['lastConnectedAt', 'lastConnectedTime', 'lastConnectTime', 'connectedAt']
  const syncedKeys = ['lastSyncedAt', 'lastSyncTime', 'syncedAt', 'syncTime']
  const hasAnyField = (source, keys) => keys.some((key) => source?.[key] !== undefined)
  const lastConnected = pickFirst(raw, connectedKeys)
  const lastSynced = pickFirst(raw, syncedKeys)
  const id = asId(raw.id) || 'local-sleep-device'
  return {
    ...raw,
    id,
    localId: id,
    connected,
    statusText: connected ? '已连接' : '未连接',
    deviceName: raw.deviceName || raw.name || raw.model || '',
    deviceNo: pickFirst(raw, ['deviceNo', 'deviceCode', 'serialNumber', 'sn', 'mac', 'id']) || '-',
    lastConnected,
    lastSynced,
    lastConnectedMissing: !hasAnyField(raw, connectedKeys),
    lastSyncedMissing: !hasAnyField(raw, syncedKeys),
    lastConnectedText: formatTime(lastConnected),
    lastSyncedText: formatTime(lastSynced),
    syncProgress: normalizePercent(raw.syncProgress ?? raw.progress ?? raw.percent, 100)
  }
}

function normalizeQuestionType(value) {
  // 输入按大写比较以兼容历史大写/别名，输出统一为后端要求的小写 single|multi|number
  const raw = String(value || '').toUpperCase()
  if (['MULTIPLE', 'MULTI', 'CHECKBOX'].includes(raw)) return 'multi'
  if (['NUMBER', 'NUMERIC', 'INTEGER', 'DECIMAL'].includes(raw)) return 'number'
  if (['SINGLE', 'RADIO', 'FREQ', 'FREQ8', 'FREQ9', 'TIME', ''].includes(raw)) return 'single'
  return 'single'
}

function questionTypeText(type) {
  return QUESTION_TYPE_OPTIONS.find((item) => item.value === type)?.label || '单选'
}

// 选项防御式解析：兼容 ["文字"]、[{label,value/score}]、[{text/name,score/value}]、选项 JSON 字符串等形态
function normalizeQuestionOptions(item) {
  let raw = pickFirst(item, [
    'options',
    'optionsJson',
    'choices',
    'choicesJson',
    'answerOptions',
    'selectOptions',
    'items'
  ])
  if (raw === undefined || raw === null || raw === '') return []
  if (typeof raw === 'string') raw = safeParseJson(raw, raw)
  if (!Array.isArray(raw)) return []
  return raw.map((entry) => {
    if (entry === null || entry === undefined) return { label: '', score: null }
    if (['string', 'number'].includes(typeof entry)) return { label: String(entry), score: null }
    const label = pickFirst(entry, ['label', 'text', 'name', 'content', 'title', 'optionText']) || ''
    const scoreRaw = pickFirst(entry, ['score', 'value', 'points', 'grade'])
    const score = scoreRaw === '' || scoreRaw === undefined || scoreRaw === null ? null : Number(scoreRaw)
    return { label: String(label), score: Number.isFinite(score) ? score : null }
  }).filter((entry) => entry.label !== '')
}

// 选项文案：有分值显示「标签 (分值)」，无分值仅显示标签
function formatQuestionOption(option) {
  if (!option) return ''
  return option.score === null || option.score === undefined ? option.label : option.label + ' (' + option.score + '分)'
}

// 必填防御式解析：PSQI 标准题默认必填；仅当后端明确标注非必填时为 false
function normalizeQuestionRequired(item) {
  const value = pickFirst(item, ['required', 'isRequired', 'mustAnswer', 'needAnswer', 'compulsory'])
  if (value === undefined || value === null || value === '') return true
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  return !['FALSE', '0', 'NO', 'N', 'OPTIONAL'].includes(String(value).toUpperCase())
}

function inferDimensions(item, content) {
  const explicit =
    item.dimensions ??
    item.dimensionList ??
    item.dimensionNames ??
    item.evalDimensions ??
    item.dimension ??
    item.dimensionName ??
    item.evalDimension ??
    item.category ??
    item.groupName
  const dimensions = normalizeDimensionList(explicit)
  if (dimensions.length) return dimensions
  const text = `${content} ${item.questionCode || item.code || item.key || ''}`
  const inferred = DIMENSION_OPTIONS.find((dimension) => text.includes(dimension))
  return [inferred || DIMENSION_OPTIONS[0]]
}

function normalizeQuestion(item, index) {
  const content = pickFirst(item, ['content', 'title', 'questionText', 'label', 'name']) || `PSQI 题目 ${index + 1}`
  const type = normalizeQuestionType(item.type || item.questionType || item.inputType || item.answerType)
  const dimensions = inferDimensions(item, String(content))
  const id = asId(item.id ?? item.questionId ?? item.key) || `local-question-${index}-${Date.now()}`
  // 启停字段以后端 active 为准，兼容 enabled/statusEnabled/status 历史口径
  const activeSource = item.active ?? item.enabled ?? item.statusEnabled
  const status = String(item.status ?? '').toUpperCase()
  const active =
    activeSource === undefined || activeSource === null || activeSource === ''
      ? !['DISABLED', 'OFF', '0', 'FALSE'].includes(status)
      : ![0, '0', false, 'false', 'FALSE', 'OFF', 'DISABLED'].includes(activeSource)
  return {
    ...item,
    id,
    localId: id,
    content: String(content),
    dimensions,
    dimension: dimensions.join(','),
    type,
    typeText: questionTypeText(type),
    active,
    viewOptions: normalizeQuestionOptions(item),
    viewRequired: normalizeQuestionRequired(item)
  }
}

function normalizeQuestions(response) {
  const source = response?.questions || response?.data?.questions || toArray(response)
  return toArray(source).map((item, index) => normalizeQuestion(item, index))
}

// 评估结果可能是分页对象 {list}、数组、单对象或 null，统一安全展开
function unwrapAssessmentList(data) {
  if (data === null || data === undefined || data === '') return []
  const list = toArray(data)
  if (list.length) return list
  const isSubmission =
    data && typeof data === 'object' && !Array.isArray(data) &&
    ('id' in data || 'scaleCode' in data || 'score' in data || 'dimensionsJson' in data)
  return isSubmission ? [data] : []
}

// 只保留有效且已提交的评估（valid 缺省按有效处理；草稿不进最新结果）
function pickValidAssessments(list) {
  const submissions = list.filter((item) => {
    const status = String(item?.status || '').toUpperCase()
    if (status && status !== 'SUBMITTED' && status !== 'COMPLETED') return false
    return item?.valid === undefined || item?.valid === null || Number(item.valid) !== 0
  })
  return submissions.length ? submissions : list
}

async function fetchAssessments() {
  if (!props.patientId) return
  let list = []
  // 优先用分页接口（swagger 中实际存在的端点）取第一页，按时间倒序后首条即最新；
  // /assessments/latest 未在 swagger 注册，仅作为后端补齐后的兜底
  try {
    const pageData = await getSleepAssessmentsByPatientId(String(props.patientId), {
      page: 1,
      pageSize: 20
    })
    list = unwrapAssessmentList(pageData)
  } catch {
    list = []
  }
  if (!list.length) {
    try {
      const latest = await getLatestSleepAssessmentByPatientId(String(props.patientId))
      list = unwrapAssessmentList(latest)
    } catch {
      list = []
    }
  }
  const normalized = normalizeAssessments(pickValidAssessments(list))
  assessments.value = normalized
  if (normalized.length) {
    selectedAssessmentId.value = normalized[0].localId
    adviceDraft.value = normalized[0].aiSuggestion
  } else {
    selectedAssessmentId.value = ''
  }
}

async function fetchDevice() {
  if (!props.patientId) return
  const data = await getSleepDeviceByPatientId(String(props.patientId))
  device.value = normalizeDevice(data)
}

async function fetchQuestions() {
  if (!props.patientId) return
  // 睡眠评估方案配置：GET /patients/{patientId}/sleep/psqi/question-config
  const data = await getSleepPsqiQuestionConfigByPatientId(String(props.patientId))
  questions.value = normalizeQuestions(data)
}

async function loadAll() {
  loading.value = true
  assessments.value = []
  selectedAssessmentId.value = ''
  device.value = {}
  questions.value = []
  adviceDraft.value = ''

  const results = await Promise.allSettled([fetchAssessments(), fetchDevice(), fetchQuestions()])
  if (results[0].status === 'rejected') {
    ElMessage.error(results[0].reason?.message || '最新睡眠评估加载失败')
  }
  if (results[1].status === 'rejected') {
    ElMessage.error(results[1].reason?.message || '睡眠设备信息加载失败')
  }
  if (results[2].status === 'rejected') {
    ElMessage.error(results[2].reason?.message || 'PSQI 题目加载失败')
  }
  loading.value = false
}

function selectAssessment(item) {
  selectedAssessmentId.value = item.localId
}

function startAdviceEdit() {
  if (!selectedAssessment.value) return
  adviceDraft.value = selectedAssessment.value.aiSuggestion || ''
  adviceEditing.value = true
  nextTick(() => document.querySelector('.sleep-advice-editor textarea')?.focus())
}

function cancelAdviceEdit() {
  adviceEditing.value = false
  adviceDraft.value = selectedAssessment.value?.aiSuggestion || ''
}

async function saveAdvice() {
  const assessment = selectedAssessment.value
  if (!assessment) return
  const content = adviceDraft.value.trim()
  if (!content) {
    ElMessage.warning('请输入 AI 健康建议')
    return
  }
  adviceSaving.value = true
  try {
    if (!assessment.id.startsWith('local-')) {
      await saveSleepAssessmentAdviceById(String(props.patientId), String(assessment.id), content)
    }
    assessment.aiSuggestion = content
    adviceEditing.value = false
    ElMessage.success('AI 健康建议已保存')
  } catch (error) {
    ElMessage.error(error?.message || 'AI 健康建议保存失败')
  } finally {
    adviceSaving.value = false
  }
}

async function regenerateAdvice() {
  const assessment = selectedAssessment.value
  if (!assessment) return
  // 本地临时评估记录无真实 ID，无法调用重新生成接口，沿用本地生成兜底
  if (String(assessment.id).startsWith('local-')) {
    adviceDraft.value = buildAdvice(assessment.score, assessment.tierText, assessment.dimensions)
    assessment.aiSuggestion = adviceDraft.value
    adviceEditing.value = true
    ElMessage.success('已根据当前评估结果重新生成建议，请确认后保存')
    return
  }
  adviceRegenerating.value = true
  try {
    const data = await regenerateSleepAssessmentAdviceById(String(props.patientId), String(assessment.id))
    // 调试：确认接口真实返回结构后再定稿字段映射
    console.log('[SleepPanel] regenerate advice raw data =', data)
    const nextAdvice = extractAdviceText(data)
    if (!nextAdvice) {
      ElMessage.warning('接口未返回建议内容')
      return
    }
    adviceDraft.value = nextAdvice
    assessment.aiSuggestion = nextAdvice
    adviceEditing.value = true
    ElMessage.success('已根据当前评估结果重新生成建议，请确认后保存')
  } catch (error) {
    ElMessage.error(error?.message || 'AI 健康建议重新生成失败')
  } finally {
    adviceRegenerating.value = false
  }
}

// 兼容重新生成接口可能返回字符串或包含建议字段的对象
function extractAdviceText(data) {
  if (data === undefined || data === null) return ''
  if (typeof data === 'string') return data.trim()
  if (typeof data === 'object') {
    const candidate = pickFirst(data, ['aiSuggestion', 'advice', 'suggestion', 'content', 'text'])
    return candidate ? String(candidate).trim() : ''
  }
  return ''
}

async function refreshDevice() {
  deviceRefreshing.value = true
  try {
    await fetchDevice()
    ElMessage.success('睡眠设备信息已刷新')
  } catch (error) {
    ElMessage.error(error?.message || '睡眠设备刷新失败')
  } finally {
    deviceRefreshing.value = false
  }
}

function openCreateQuestion() {
  questionDialogIsCreate.value = true
  Object.assign(questionForm, createDefaultQuestionForm())
  questionDialogVisible.value = true
  nextTick(() => questionFormRef.value?.clearValidate?.())
}

function openEditQuestion(row) {
  questionDialogIsCreate.value = false
  Object.assign(questionForm, {
    localId: row.localId,
    id: row.id,
    content: row.content,
    dimensions: row.dimensions?.length ? [...row.dimensions] : [''],
    type: row.type,
    active: row.active
  })
  questionDialogVisible.value = true
  nextTick(() => questionFormRef.value?.clearValidate?.())
}

function addQuestionDimension() {
  questionForm.dimensions.push('')
}

function removeQuestionDimension(index) {
  questionForm.dimensions.splice(index, 1)
  nextTick(() => questionFormRef.value?.validateField?.('dimensions').catch(() => {}))
}

// 组装上送题目：保留服务端字段与真实 id，剔除本地占位 id 与纯展示字段；数组顺序即排序
function buildQuestionPayloads(list) {
  return list.map((item) => {
    const payload = { ...item }
    delete payload.localId
    delete payload.dimensions
    delete payload.typeText
    delete payload.viewOptions
    delete payload.viewRequired
    payload.dimension = normalizeDimensionList(payload.dimension).join(',')
    // 后端要求 required 非 null：统一按必填归一化口径转布尔（PSQI 标准题默认必填）
    payload.required = normalizeQuestionRequired(item)
    // 后端要求每题 id 非空：历史 local- 占位或缺失时补临时 Long 型数字 ID（保存后由权威 id 覆盖）
    if (!asId(payload.id) || String(payload.id).startsWith('local-')) {
      payload.id = genTempQuestionId()
    }
    return payload
  })
}

// 全量保存题目配置（新增/编辑/启停/排序共用），成功后用返回的 data.questions 刷新列表
async function persistQuestions(nextList, successMessage) {
  if (!props.patientId) {
    ElMessage.warning('缺少患者 ID，无法保存题目配置')
    return false
  }
  if (questionSaving.value) return false
  const snapshot = questions.value
  questionSaving.value = true
  // 乐观更新，接口返回权威列表后覆盖
  questions.value = nextList
  try {
    const data = await saveSleepPsqiQuestionConfigByPatientId(String(props.patientId), {
      questions: buildQuestionPayloads(nextList)
    })
    questions.value = normalizeQuestions(data)
    ElMessage.success(successMessage)
    return true
  } catch (error) {
    // 失败回滚，避免界面与服务端不一致
    questions.value = snapshot
    ElMessage.error(error?.message || '题目配置保存失败，已恢复原配置')
    return false
  } finally {
    questionSaving.value = false
  }
}

async function submitQuestion() {
  const valid = await questionFormRef.value?.validate?.().catch(() => false)
  if (!valid) return
  const dimensions = normalizeDimensionList(questionForm.dimensions)
  const nextType = questionTypeByDimensions(dimensions, questionForm.type)
  const fields = {
    content: questionForm.content.trim(),
    dimensions,
    dimension: dimensions.join(','),
    type: nextType,
    typeText: questionTypeText(nextType),
    active: questionForm.active
  }
  if (questionDialogIsCreate.value) {
    const localId = `local-question-${Date.now()}`
    const nextList = [{ ...fields, id: genTempQuestionId(), localId }, ...questions.value]
    const ok = await persistQuestions(nextList, '题目已新增')
    if (ok) questionDialogVisible.value = false
  } else {
    const nextList = questions.value.map((item) =>
      item.localId === questionForm.localId ? { ...item, ...fields } : item
    )
    const ok = await persistQuestions(nextList, '题目已更新')
    if (ok) questionDialogVisible.value = false
  }
}

async function deleteQuestion(row) {
  try {
    await ElMessageBox.confirm(`确认删除题目“${row.content}”吗？保存后将全量更新当前方案。`, '删除确认', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      appendToBody: true
    })
  } catch {
    return
  }
  const nextList = questions.value.filter((item) => item.localId !== row.localId)
  await persistQuestions(nextList, '题目已删除')
}

// 启停：开关切换即全量保存，失败由 persistQuestions 回滚
async function toggleQuestionEnabled(row, active) {
  const nextList = questions.value.map((item) =>
    item.localId === row.localId ? { ...item, active } : item
  )
  await persistQuestions(nextList, active ? '题目已启用' : '题目已停用')
}

function onQuestionDragStart(event, row) {
  if (questionSaving.value) {
    event.preventDefault()
    return
  }
  draggingQuestionId.value = row.localId
  event.dataTransfer.effectAllowed = 'move'
}

function onQuestionDragOver(event, row) {
  event.preventDefault()
  dragOverQuestionId.value = row.localId
}

async function onQuestionDrop(event, targetRow) {
  event.preventDefault()
  const sourceId = draggingQuestionId.value
  const targetId = targetRow.localId
  if (!sourceId || sourceId === targetId) {
    onQuestionDragEnd()
    return
  }
  const sourceIndex = questions.value.findIndex((item) => item.localId === sourceId)
  const targetIndex = questions.value.findIndex((item) => item.localId === targetId)
  if (sourceIndex === -1 || targetIndex === -1) {
    onQuestionDragEnd()
    return
  }
  const nextList = [...questions.value]
  const [moved] = nextList.splice(sourceIndex, 1)
  nextList.splice(targetIndex, 0, moved)
  onQuestionDragEnd()
  await persistQuestions(nextList, '题目顺序已调整')
}

function onQuestionDragEnd() {
  draggingQuestionId.value = ''
  dragOverQuestionId.value = ''
}

const dimensionBarClass = (dimension) => {
  const threshold = dimension.maxScore / 2
  return dimension.score > threshold ? 'orange' : 'green'
}

// 切换患者（同路由不同 query.id）时重新加载，与其他健康面板行为对齐
watch(
  () => props.patientId,
  (id, oldId) => {
    if (id && id !== oldId) loadAll()
  }
)

onMounted(loadAll)
</script>

<template>
  <div v-loading="loading" class="sleep-panel">
    <div class="sleep-top-grid">
      <el-card class="panel-card assessment-card" shadow="never">
        <template #header>
          <div class="flex-between">
            <div class="card-header">
              <div>
                <h3>
                  <el-icon class="title-icon">
                    <Moon />
                  </el-icon>
                  最新睡眠评估结果
                </h3>
              </div>
            </div>
            <el-tag type="primary" effect="light">历史评估</el-tag>
          </div>
        </template>

        <template v-if="selectedAssessment">
          <div class="score-overview">
            <div class="score-main">
              <strong>{{ selectedAssessment.score }}</strong>
              <span>总分 / {{ selectedAssessment.totalScore || 21 }}</span>
            </div>
            <div class="score-meta">
              <el-tag type="danger" effect="light" round>
                {{ selectedAssessment.tier }}
              </el-tag>
              <div class="tier-desc">{{ selectedAssessment.tierText }}</div>
              <div class="meta-line">
                <el-icon>
                  <Clock />
                </el-icon>
                <span>评估时间：{{ selectedAssessment.assessmentTimeText || displayText(selectedAssessment.assessmentTime)
                  }}</span>
              </div>
              <div class="meta-line" v-if="selectedAssessment.statusText">
                <el-icon>
                  <CircleCheck />
                </el-icon>
                <span>评估状态：{{ selectedAssessment.statusText }}</span>
              </div>
            </div>
          </div>

          <div class="dimension-grid">
            <div v-for="dimension in selectedDimensions" :key="dimension.label" class="dimension-item">
              <div class="dimension-head">
                <span>{{ dimension.label }}</span>
                <div class="progress-track">

                  <div class="progress-bar" :class="dimensionBarClass(dimension)"
                    :style="{ width: `${Math.min(100, (dimension.score / dimension.maxScore) * 100)}%` }" />

                </div>
                <div class="flex-end">
                  <strong>{{ dimension.score }}/{{ dimension.maxScore }}</strong>
                  <p class="dimension-result">{{ dimension.result }}</p>
                </div>

              </div>

            </div>
          </div>

          <div class="advice-block sleep-advice-editor">
            <div class="advice-header">
              <div class="advice-title-wrap">
                <h4>
                  <el-icon>
                    <Document />
                  </el-icon>
                  AI 健康建议
                </h4>
                <el-tag v-if="selectedAssessment.aiSuggestionEdited === 1" size="small" effect="light">已人工编辑</el-tag>
              </div>
              <div v-if="!adviceEditing" class="advice-actions">
                <el-button size="small" :icon="Edit" plain @click="startAdviceEdit">编辑</el-button>
                <el-button size="small" type="primary" plain :icon="RefreshRight" :loading="adviceRegenerating"
                  @click="regenerateAdvice">
                  重新生成
                </el-button>
              </div>
            </div>
            <el-input v-if="adviceEditing" v-model="adviceDraft" type="textarea" :rows="5" maxlength="800"
              show-word-limit resize="none" placeholder="请输入 AI 健康建议" />
            <p v-else class="advice-text">{{ selectedAssessment.aiSuggestion || '暂无 AI 健康建议' }}</p>
            <div v-if="adviceEditing" class="editor-footer">
              <el-button size="small" @click="cancelAdviceEdit">取消</el-button>
              <el-button size="small" type="primary" :loading="adviceSaving" @click="saveAdvice">保存建议</el-button>
            </div>
            <div v-if="!adviceEditing && selectedAssessment.aiSuggestionEdited === 1" class="advice-editor-info">
              最后编辑：{{ selectedAssessment.aiEditedBy || '' }} · {{ displayText(selectedAssessment.aiEditedAt) }}
            </div>
          </div>
        </template>
        <el-empty v-else description="暂无睡眠评估记录" :image-size="90" />
      </el-card>

      <el-card class="panel-card device-card" shadow="never">
        <template #header>
          <div class="card-header">
            <div>
              <h3>
                <el-icon class="title-icon">
                  <Connection />
                </el-icon>
                睡眠设备连接
              </h3>
              <p>设备绑定、连接与同步状态</p>
            </div>
            <el-tag :type="device.connected ? 'success' : 'info'" effect="light" round
              v-if="device.connected !== undefined">
              {{ device.statusText }}
            </el-tag>
          </div>
        </template>
        <div v-if="device && Object.keys(device).length">
          <!-- <div class="device-hero" :class="{ disconnected: !device.connected }">
            <div class="device-icon">
              <el-icon>
                <Timer />
              </el-icon>
            </div>
            <div>
              <h4>{{ device.deviceName }}</h4>
              <p>设备编号：{{ displayText(device.deviceNo) }}</p>
            </div>
          </div> -->
          <div class="device-info-grid">
            <div>
              <span>设备名称</span>
              <strong>{{ device.name || displayText(device.name) }}</strong>
            </div>
            <div>
              <span>设备编号</span>
              <strong>{{ device.id || displayText(device.id) }}</strong>
            </div>
            <div>
              <span>最近连接时间</span>
             
              <strong v-if="device.lastSyncedMissing" class="missing">{{ MISSING_TEXT }}</strong>
              <strong v-else>2026-12-11</strong>
            </div>
            <div>
              <span>最近同步时间</span>
              <strong v-if="device.lastSyncedMissing" class="missing">{{ MISSING_TEXT }}</strong>
              <strong v-else>{{ device.lastSyncedText || displayText(device.lastSynced) }}</strong>
            </div>
           
          </div>
          <div class="sync-block">
            <div class="sync-head">
              <span>电量</span>
              <strong>{{ device.battery }}%</strong>
            </div>
            <el-progress :percentage="Number(device.battery) || 0" :stroke-width="9" :show-text="false" />
            <el-button class="refresh-device" type="primary" plain :icon="Refresh" :loading="deviceRefreshing"
              @click="refreshDevice">
              刷新设备状态
            </el-button>
          </div>
        </div>
        <el-empty v-else description="暂无睡眠设备信息" :image-size="90" />
      </el-card>
    </div>

    <el-card class="panel-card question-card" shadow="never">
      <template #header>
        <div class="card-header">
          <div>
            <h3>睡眠评估方案配置</h3>
            <p>当前方案：匹兹堡睡眠质量指数（PSQI）标准模板</p>
          </div>
          <el-button type="primary" :icon="Plus" :disabled="questionSaving" @click="openCreateQuestion">新增题目</el-button>
        </div>
      </template>
      <div v-loading="questionSaving" element-loading-text="题目配置保存中..." class="question-list">
        <div v-for="(row, index) in questions" :key="row.localId" class="question-item"
          :class="{ dragging: draggingQuestionId === row.localId, 'drag-over': dragOverQuestionId === row.localId }"
          @dragover="onQuestionDragOver($event, row)" @drop="onQuestionDrop($event, row)">
          <el-tooltip content="按住拖拽调整顺序" placement="top">
            <span class="q-badge" draggable="true" @dragstart="onQuestionDragStart($event, row)"
              @dragend="onQuestionDragEnd">Q{{ index + 1 }}</span>
          </el-tooltip>

          <div class="question-body">
            <p class="question-title">{{ row.content }}</p>
            <div class="question-tags">
              <span v-for="dimension in row.dimensions" :key="dimension" class="q-tag q-tag-dim">
                {{ dimension }}
              </span>
              <span v-if="row.viewRequired" class="q-tag q-tag-required">必填</span>
              <span class="q-tag q-tag-type">{{ row.typeText }}</span>
            </div>
            <div v-if="row.viewOptions && row.viewOptions.length" class="question-options">
              <span v-for="(option, optIndex) in row.viewOptions" :key="optIndex" class="option-chip">
                {{ formatQuestionOption(option) }}
              </span>
            </div>
            <p v-else class="question-no-options">暂无可选项</p>
          </div>

          <div class="question-side">
            <el-switch size="small" :model-value="row.active" :loading="questionSaving" inline-prompt
              @change="(value) => toggleQuestionEnabled(row, value)" />
            <el-button type="primary" link :icon="Edit" :disabled="questionSaving"
              @click="openEditQuestion(row)">编辑</el-button>
            <el-button type="danger" link :icon="Delete" :disabled="questionSaving"
              @click="deleteQuestion(row)">删除</el-button>


          </div>
        </div>
        <el-empty v-if="!questions.length" description="暂无评估题目" :image-size="90" />
      </div>
    </el-card>

    <el-dialog v-model="questionDialogVisible" width="500px" append-to-body destroy-on-close
      class="question-dialog">
      <template #header>
        <h2 class="question-dialog-title">{{ questionDialogIsCreate ? '新增题目' : '编辑题目' }}</h2>
      </template>
      <el-form ref="questionFormRef" :model="questionForm" :rules="questionRules" label-position="top"
        hide-required-asterisk class="question-form">
        <el-form-item label="题目内容" prop="content" class="question-content-item">
          <el-input v-model="questionForm.content" type="textarea" :rows="4" maxlength="512" resize="none"
            placeholder="请输入题目内容" />
        </el-form-item>
        <el-form-item prop="dimensions" class="question-dimensions-item">
          <template #label>
            <div class="dimension-form-label">
              <span>评估维度 <em class="dimension-required">*</em></span>
              <span class="dimension-type-hint">1 个维度为单选，多个维度为多选</span>
            </div>
          </template>
          <div class="dimension-editor">
            <div v-for="(dimension, index) in questionForm.dimensions" :key="index" class="dimension-input-row">
              <el-input v-model="questionForm.dimensions[index]" :placeholder="`请输入评估维度 ${index + 1}`"
                maxlength="64" @input="questionFormRef?.validateField?.('dimensions').catch(() => {})" />
              <el-button class="dimension-delete-button" text :icon="Delete" :aria-label="`删除评估维度 ${index + 1}`"
                @click="removeQuestionDimension(index)" />
            </div>
            <button type="button" class="add-dimension-button" @click="addQuestionDimension">
              <el-icon><Plus /></el-icon>
              <span>添加评估维度</span>
            </button>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="question-dialog-footer">
          <el-button class="question-cancel-button" @click="questionDialogVisible = false">取消</el-button>
          <el-button class="question-save-button" type="primary" :loading="questionSaving" @click="submitQuestion">保存</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.sleep-panel {
  --sleep-primary: #2563eb;
  --sleep-primary-light: #eff6ff;
  --sleep-success: #16a34a;
  --sleep-warning: #d97706;
  --sleep-danger: #dc2626;
  --sleep-text: #1f2937;
  --sleep-muted: #7b8494;
  --sleep-border: #e5e9f0;
  --sleep-bg: #f6f8fb;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 100%;
  color: var(--sleep-text);
}

.panel-card {
  border: 1px solid #e8edf4;
  border-radius: 10px;
  overflow: hidden;
}

.card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.card-header h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 15px;
  font-weight: normal;
  color: #111827;
}

.card-header p {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--sleep-muted);
}

.title-icon {
  color: var(--sleep-primary);
}

.sleep-top-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(320px, 0.75fr);
  gap: 16px;
  align-items: stretch;
}

.assessment-card,
.device-card {
  min-width: 0;
}

.advice-block {
  margin-top: 16px;
  padding: 16px;
  background: var(--sleep-bg);
  border: 1px solid #e8edf4;
  border-radius: 10px;
}

.advice-header,
.advice-actions,
.sync-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.advice-header h4 {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  font-size: 15px;
  color: #111827;
}

.advice-header h4 .el-icon {
  color: var(--sleep-primary);
}

.advice-text {
  margin: 12px 0 0;
  font-size: 13px;
  line-height: 1.8;
  color: #475569;
  word-break: break-word;
}

.device-hero {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
  background: #f0fdf4;
  border: 1px solid #dcfce7;
  border-radius: 10px;
}

.device-hero.disconnected {
  background: #f8fafc;
  border-color: #e5e7eb;
}

.device-icon {
  flex: 0 0 52px;
  width: 52px;
  height: 52px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #15803d;
  background: #dcfce7;
  border-radius: 10px;
  font-size: 25px;
}

.device-hero.disconnected .device-icon {
  color: #64748b;
  background: #e2e8f0;
}

.device-hero h4 {
  margin: 0;
  font-size: 18px;
  color: #111827;
}

.device-hero p {
  margin: 7px 0 0;
  font-size: 13px;
  color: var(--sleep-muted);
}

.device-info-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}

.device-info-grid strong.missing {
  color: #ef4444;
  font-weight: 400;
}

.device-info-grid div {
  padding: 12px;
  background: #fff;
  border: 1px solid #edf0f5;
  border-radius: 10px;
}

.device-info-grid span {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--sleep-muted);
}

.device-info-grid strong {
  font-size: 13px;
  color: #334155;
  font-weight: normal;
  word-break: break-all;
}

.device-info-grid em {
  margin-left: 2px;
  font-style: normal;
}

.success-text {
  color: #15803d;
}

.muted-text {
  color: var(--sleep-muted);
}

.sync-block {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid #edf0f5;
}

.sync-head {
  margin-bottom: 10px;
  font-size: 13px;
}

.sync-head span {
  color: var(--sleep-muted);
}

.sync-head strong {
  color: var(--sleep-primary);
}

.refresh-device {
  width: 100%;
  margin-top: 14px;
}

.question-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.question-item {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 16px 18px;
  border: 1px solid var(--sleep-border);
  border-radius: 12px;
  background: var(--sleep-bg);
  transition: border-color 0.2s, box-shadow 0.2s;
}

.question-item:hover {
  border-color: #bfdbfe;
  box-shadow: 0 4px 14px rgba(37, 99, 235, 0.08);
}

.question-item.dragging {
  opacity: 0.5;
  border-color: #bfdbfe;
}

.question-item.drag-over {
  border-color: #60a5fa;
  background: var(--sleep-primary-light);
}

.q-badge {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 26px;
  border-radius: 8px;
  background: #e0e7ff;
  color: #4338ca;
  font-size: 13px;
  font-weight: 700;
  cursor: move;
  user-select: none;
}

.question-body {
  flex: 1;
  min-width: 0;
}

.question-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--sleep-text);
  line-height: 1.5;
}

.question-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.q-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: 8px;
  font-size: 12px;
  line-height: 1.6;
  border: 1px solid transparent;
}

.q-tag-dim {
  color: #475569;
  background: #f1f5f9;
  border-color: #e2e8f0;
}

.q-tag-required {
  color: #dc2626;
  background: #fef2f2;
  border-color: #fecaca;
}

.q-tag-type {
  color: #2563eb;
  background: #eff6ff;
  border-color: #bfdbfe;
}

.question-options {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}

.option-chip {
  padding: 5px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fff;
  font-size: 13px;
  color: #334155;
}

.question-no-options {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--sleep-muted);
}

.question-side {
  flex-shrink: 0;
  display: flex;
  /* flex-direction: column; */
  align-items: center;
  gap: 12px;
}

.question-side .el-button+.el-button {
  margin-left: 0;
}

.question-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.question-dialog-title {
  margin: 0;
  font-size: 18px;
  line-height: 1.35;
  font-weight: 700;
  color: #111827;
}

.question-form :deep(.el-form-item__label) {
  width: 100%;
  /* padding: 0 0 10px; */
  line-height: 1.5;
  font-size: 16px;
  /* font-weight: 600; */
  color: #1f2937;
}

.question-content-item {
  margin-bottom: 24px;
}

.question-content-item :deep(.el-textarea__inner) {
  min-height: 124px !important;
  padding:15px  20px;
  color: #374151;
  font-size: 17px;
  line-height: 1.65;
  background: #f4f5f7;
  border: 1px solid transparent;
  border-radius: 10px;
  box-shadow: none;
}

.question-content-item :deep(.el-textarea__inner:focus) {
  background: #ffffff;
  border-color: #cbd5e1;
  box-shadow: 0 0 0 1px #cbd5e1;
}

.question-dimensions-item {
  margin-bottom: 0;
}

.dimension-form-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
}

.dimension-required {
  margin-left: 3px;
  color: #ef4444;
  font-style: normal;
}

.dimension-type-hint {
  font-size: 13px;
  font-weight: 400;
  color: #9ca3af;
}

.dimension-editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
}

.dimension-input-row {
  display: flex;
  align-items: center;
  gap: 14px;
}

.dimension-input-row :deep(.el-input) {
  flex: 1;
  min-width: 0;
}

.dimension-input-row :deep(.el-input__wrapper) {
  height: 40px;
  padding: 0 18px;
  background: #f4f5f7;
  border-radius: 5px;
  box-shadow: none;
  transition: background 0.2s, box-shadow 0.2s;
}

.dimension-input-row :deep(.el-input__wrapper:hover) {
  background: #eef0f3;
}

.dimension-input-row :deep(.el-input__wrapper.is-focus) {
  background: #ffffff;
  box-shadow: 0 0 0 2px #d1d5db;
}

.dimension-input-row :deep(.el-input__inner) {
  height: 52px;
  font-size: 16px;
  color: #1f2937;
}

.dimension-delete-button {
  flex: 0 0 36px;
  width: 36px;
  height: 40px;
  margin: 0;
  padding: 0;
  color: #a8b0bd;
  font-size: 21px;
}

.dimension-delete-button:hover,
.dimension-delete-button:focus {
  color: #dc2626;
  background: #fef2f2;
}

.add-dimension-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  height: 40px;
  padding: 10px 16px;
  color: #374151;
  font-size: 15px;
  cursor: pointer;
  background: #ffffff;
  border: 1px dashed #dfe3e8;
  border-radius: 10px;
  transition: color 0.2s, border-color 0.2s, background 0.2s;
}

.add-dimension-button .el-icon {
  font-size: 18px;
}

.add-dimension-button:hover {
  color: #2563eb;
  background: #f8fbff;
  border-color: #93c5fd;
}

.question-dialog-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}

.question-dialog-footer .el-button {
  min-width: 84px;
  /* height: 40px; */
  margin-left: 0;
  padding: 0 22px;
  font-size: 16px;
  border-radius: 10px;
}

.question-cancel-button {
  color: #374151;
  background: #ffffff;
  border-color: #e5e7eb;
}

/* .question-save-button {
  color: #ffffff;
  background: #070b1a;
  border-color: #070b1a;
} */

.question-save-button:hover,
.question-save-button:focus {
  color: #ffffff;
  background: #1f2937;
  border-color: #1f2937;
}

.question-form :deep(.el-form-item__error) {
  padding-top: 5px;
}

.score-overview {
  display: flex;
  gap: 20px;
  align-items: center;
  margin-bottom: 20px;
}

.score-main {
  flex-shrink: 0;
  width: 80px;
  height: 80px;
  background: #f0f4ff;
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.score-main strong {
  font-size: 30px;
  color: #2b5bdb;
  line-height: 1;
}

.score-main span {
  font-size: 14px;
  color: #666;
  margin-top: 8px;
}
.tier-desc{
  line-height: 1.5;
  margin:5px 0;
  color:#9ca3af
}
.score-meta {
  flex: 1;
}

.meta-line {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #666;
  margin-bottom: 4px;
}

.dimension-grid {
  display: grid;
  gap: 14px;
  margin-bottom: 20px;
}

.dimension-item {
  width: 100%;
}

.dimension-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
  font-size: 14px;
  color: #333;
  display: grid;
  grid-template-columns: 90px 1fr 90px;
}

.dimension-head .flex-end {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 5px;
}

.progress-track {
  width: 100%;
  height: 10px;
  background-color: #f0f2f5;
  border-radius: 5px;
  overflow: hidden;
}

.progress-bar {
  height: 100%;
  border-radius: 5px;
  transition: width 0.3s;
}

.progress-bar.orange {
  background-color: #ffb428;
}

.progress-bar.green {
  background-color: #36c96c;
}

.dimension-result {
  margin: 4px 0 0;
  text-align: right;
  font-size: 13px;
  color: #666;
}

.advice-block {
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 16px;
  background: #fff;
}

.advice-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 12px;
}

.advice-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}

.advice-title-wrap h4 {
  margin: 0;
  font-size: 15px;
  display: flex;
  align-items: center;
  gap: 4px;
}

.advice-text {
  color: #333;
  line-height: 1.6;
  margin: 0 0 8px;
}

.advice-editor-info {
  font-size: 12px;
  color: #888;
  margin-top: 8px;
}

.editor-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}

:global(.sleep-panel .el-card__body) {
  padding: 18px;
}

:global(.sleep-panel .el-card__header) {
  padding: 16px 18px;
  border-bottom: 1px solid #edf0f5;
}

:global(.sleep-panel .el-button) {
  border-radius: 5px;
}

:global(.sleep-panel .el-tag) {
  border-radius: 999px;
}

:global(.sleep-panel .el-table th.el-table__cell) {
  background: #f8fafc;
  color: #475569;
  font-weight: 700;
}

:global(.question-dialog.el-dialog) {
  padding: 0;
  overflow: hidden;
  background: #ffffff;
  border-radius: 16px;
  box-shadow: 0 24px 70px rgba(15, 23, 42, 0.22);
}

:global(.question-dialog .el-dialog__header) {
  padding: 26px 30px 10px;
  margin-right: 0;
}

:global(.question-dialog .el-dialog__headerbtn) {
  top: 24px;
  right: 26px;
  width: 32px;
  height: 32px;
}

:global(.question-dialog .el-dialog__close) {
  color: #6b7280;
  font-size: 22px;
}

:global(.question-dialog .el-dialog__body) {
  padding: 14px 30px 10px;
}

:global(.question-dialog .el-dialog__footer) {
  padding: 20px 30px 26px;
}

:global(.question-dialog .el-dialog__headerbtn:hover .el-dialog__close) {
  color: #111827;
}

.sleep-top-grid :deep(.el-tag__content) {
  white-space: normal;
}

@media (max-width: 900px) {
  .sleep-top-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 760px) {

  .card-header,
  .score-overview,
  .advice-header,
  .sync-head {
    align-items: stretch;
    flex-direction: column;
  }

  .meta-line {
    justify-content: flex-start;
  }

  .dimension-grid,
  .device-info-grid {
    grid-template-columns: 1fr;
  }

  .dimension-form-label {
    align-items: flex-start;
    flex-direction: column;
    gap: 5px;
  }
}
</style>
