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
  Timer
} from '@element-plus/icons-vue'
import {
  getMyPsqiQuestions,
  getSleepAssessmentsByPatientId,
  getSleepDeviceByPatientId,
  saveSleepAssessmentAdviceById
} from '../../../api/index.js'
import { displayText, formatTime, safeParseJson } from '../../../utils/index.js'

const props = defineProps({
  patientId: { type: [String, Number], default: '' }
})

const DIMENSION_OPTIONS = ['睡眠质量', '入睡时间', '睡眠时间', '睡眠效率', '睡眠障碍', '催眠药物', '日间功能']
const QUESTION_TYPE_OPTIONS = [
  { label: '单选', value: 'SINGLE' },
  { label: '多选', value: 'MULTIPLE' },
  { label: '数值输入', value: 'NUMBER' }
]

const loading = ref(false)
const adviceSaving = ref(false)
const adviceRegenerating = ref(false)
const deviceRefreshing = ref(false)
const assessments = ref([])
const selectedAssessmentId = ref('')
const device = ref(createFallbackDevice())
const questions = ref([])
const questionDialogVisible = ref(false)
const questionDialogIsCreate = ref(true)
const questionFormRef = ref()
const questionForm = reactive(createDefaultQuestionForm())
const questionRules = {
  content: [{ required: true, message: '请输入题目内容', trigger: 'blur' }],
  dimension: [{ required: true, message: '请选择评估维度', trigger: 'change' }],
  type: [{ required: true, message: '请选择题目类型', trigger: 'change' }]
}
const adviceEditing = ref(false)
const adviceDraft = ref('')
const draggingQuestionId = ref('')
const dragOverQuestionId = ref('')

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
  return { localId: '', id: '', content: '', dimension: DIMENSION_OPTIONS[0], type: 'SINGLE', enabled: true }
}

function createFallbackDimensions(version = 'latest') {
  const latest = [
    { label: '睡眠质量', score: 2, maxScore: 3, result: '较差' },
    { label: '入睡时间', score: 2, maxScore: 3, result: '较长' },
    { label: '睡眠时间', score: 1, maxScore: 3, result: '一般' },
    { label: '睡眠效率', score: 2, maxScore: 3, result: '偏低' },
    { label: '睡眠障碍', score: 1, maxScore: 3, result: '轻度' },
    { label: '催眠药物', score: 1, maxScore: 3, result: '偶尔使用' },
    { label: '日间功能', score: 2, maxScore: 3, result: '受影响' }
  ]
  return version === 'latest'
    ? latest
    : latest.map((item) => item.label === '日间功能' ? { ...item, score: 1, result: '轻度受影响' } : { ...item })
}

function createFallbackAssessments() {
  const latestDimensions = createFallbackDimensions('latest')
  const previousDimensions = createFallbackDimensions('previous')
  return [
    {
      id: 'local-sleep-assessment-20261020', patientId: asId(props.patientId), scaleCode: 'PSQI',
      score: 11, totalScore: 21, tier: 'POOR', tierText: '睡眠质量差',
      dimensions: latestDimensions, dimensionsJson: JSON.stringify(latestDimensions),
      aiSuggestion: '本次 PSQI 总分为 11 分，提示睡眠质量差。建议固定每日起床时间，睡前 1 小时减少手机使用和剧烈活动，避免咖啡因、酒精和过饱饮食；入睡困难明显时可配合呼吸放松，并持续记录睡眠时长、夜醒和日间精神状态。若连续两周影响日间功能，请及时联系医生评估。',
      status: 'SUBMITTED', valid: 1, createTime: '2026-10-20 09:15', updateTime: '2026-10-20 09:15'
    },
    {
      id: 'local-sleep-assessment-20260928', patientId: asId(props.patientId), scaleCode: 'PSQI',
      score: 10, totalScore: 21, tier: 'POOR', tierText: '睡眠质量差',
      dimensions: previousDimensions, dimensionsJson: JSON.stringify(previousDimensions),
      aiSuggestion: '本次 PSQI 总分为 10 分，睡眠问题仍较明显。建议继续保持规律作息，减少日间长时间午睡，睡前建立稳定放松流程；同时关注入睡时间和睡眠效率变化，按周复盘睡眠记录。',
      status: 'SUBMITTED', valid: 1, createTime: '2026-09-28 10:00', updateTime: '2026-09-28 10:00'
    }
  ]
}

function createFallbackDevice() {
  return {
    id: 'local-sleep-device', localId: 'local-sleep-device', deviceType: 'SLEEP_MONITOR',
    connected: true, status: 'CONNECTED', statusText: '已连接', deviceName: '君远睡眠仪 S2',
    deviceNo: 'SL-20240316-089', lastConnected: '2026-10-23 06:32', lastSynced: '2026-10-23 06:33',
    lastConnectedText: '2026-10-23 06:32', lastSyncedText: '2026-10-23 06:33', syncProgress: 100, battery: 86
  }
}

function createFallbackQuestions() {
  return [
    { id: 'local-psqi-question-1', localId: 'local-psqi-question-1', content: '过去一个月，晚上上床后到入睡通常需要多长时间？', dimension: '入睡时间', type: 'SINGLE', typeText: '单选', enabled: true },
    { id: 'local-psqi-question-2', localId: 'local-psqi-question-2', content: '过去一个月，您每晚通常睡几个小时？', dimension: '睡眠时间', type: 'NUMBER', typeText: '数值输入', enabled: true },
    { id: 'local-psqi-question-3', localId: 'local-psqi-question-3', content: '过去一个月，您如何评价自己的睡眠质量？', dimension: '睡眠质量', type: 'SINGLE', typeText: '单选', enabled: true }
  ]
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
  if (!raw) return createFallbackDevice()
  const status = String(raw.status || '').toUpperCase()
  const disconnected = ['DISCONNECTED', 'UNBOUND', 'OFFLINE', '0', 'INACTIVE'].includes(status)
  const connected = typeof raw.connected === 'boolean' ? raw.connected : !disconnected
  const lastConnected = pickFirst(raw, ['lastConnectedAt', 'lastConnectedTime', 'lastConnectTime', 'connectedAt', 'lastActiveAt', 'updateTime'])
  const lastSynced = pickFirst(raw, ['lastSyncedAt', 'lastSyncTime', 'syncedAt', 'syncTime', 'updateTime', 'createTime'])
  const id = asId(raw.id) || 'local-sleep-device'
  return {
    ...raw,
    id,
    localId: id,
    connected,
    statusText: connected ? '已连接' : '未连接',
    deviceName: raw.deviceName || raw.name || raw.model || '君远睡眠仪 S2',
    deviceNo: pickFirst(raw, ['deviceNo', 'deviceCode', 'serialNumber', 'sn', 'mac', 'id']) || '-',
    lastConnected,
    lastSynced,
    lastConnectedText: formatTime(lastConnected),
    lastSyncedText: formatTime(lastSynced),
    syncProgress: normalizePercent(raw.syncProgress ?? raw.progress ?? raw.percent, 100)
  }
}

function normalizeQuestionType(value) {
  const raw = String(value || '').toUpperCase()
  if (['MULTIPLE', 'MULTI', 'CHECKBOX'].includes(raw)) return 'MULTIPLE'
  if (['NUMBER', 'NUMERIC', 'INTEGER', 'DECIMAL'].includes(raw)) return 'NUMBER'
  if (['SINGLE', 'RADIO', 'FREQ', 'FREQ8', 'FREQ9', 'TIME', ''].includes(raw)) return 'SINGLE'
  return 'SINGLE'
}

function questionTypeText(type) {
  return QUESTION_TYPE_OPTIONS.find((item) => item.value === type)?.label || '单选'
}

function inferDimension(item, content) {
  const explicit = item.dimension || item.dimensionName || item.evalDimension || item.category || item.groupName
  if (explicit) return String(explicit)
  const text = `${content} ${item.questionCode || item.code || item.key || ''}`
  return DIMENSION_OPTIONS.find((dimension) => text.includes(dimension)) || DIMENSION_OPTIONS[0]
}

function normalizeQuestion(item, index) {
  const content = pickFirst(item, ['content', 'title', 'questionText', 'label', 'name']) || `PSQI 题目 ${index + 1}`
  const type = normalizeQuestionType(item.type || item.questionType || item.inputType || item.answerType)
  const id = asId(item.id ?? item.questionId ?? item.key) || `local-question-${index}-${Date.now()}`
  const status = String(item.status ?? item.enabled ?? item.statusEnabled ?? '').toUpperCase()
  const enabled = item.enabled === undefined && item.statusEnabled === undefined
    ? !['DISABLED', 'OFF', '0', 'FALSE'].includes(status)
    : Number(item.enabled ?? item.statusEnabled ?? 1) !== 0
  return {
    ...item,
    id,
    localId: id,
    content: String(content),
    dimension: inferDimension(item, String(content)),
    type,
    typeText: questionTypeText(type),
    enabled
  }
}

function normalizeQuestions(response) {
  const source = response?.questions || response?.data?.questions || toArray(response)
  return toArray(source).map((item, index) => normalizeQuestion(item, index))
}

async function fetchAssessments() {
  if (!props.patientId) return
  const data = await getSleepAssessmentsByPatientId(String(props.patientId), { page: 1, pageSize: 100 })
  assessments.value = normalizeAssessments(toArray(data))
}

async function fetchDevice() {
  if (!props.patientId) return
  const data = await getSleepDeviceByPatientId(String(props.patientId))
  device.value = normalizeDevice(data)
}

async function fetchQuestions() {
  const data = await getMyPsqiQuestions()
  questions.value = normalizeQuestions(data)
}

async function loadAll() {
  loading.value = true
  const fallbackAssessments = normalizeAssessments(createFallbackAssessments())
  assessments.value = fallbackAssessments
  selectedAssessmentId.value = fallbackAssessments[0]?.localId || ''
  questions.value = createFallbackQuestions()
  adviceDraft.value = fallbackAssessments[0]?.aiSuggestion || ''

  const results = await Promise.allSettled([fetchAssessments(), fetchDevice(), fetchQuestions()])
  if (results[0].status === 'fulfilled' && assessments.value.length) {
    selectedAssessmentId.value = assessments.value[0].localId
    adviceDraft.value = assessments.value[0].aiSuggestion
  } else {
    assessments.value = fallbackAssessments
    selectedAssessmentId.value = fallbackAssessments[0]?.localId || ''
    if (results[0].status === 'rejected') ElMessage.error(results[0].reason?.message || '睡眠评估历史加载失败，已展示本地示例数据')
  }
  if (results[1].status === 'rejected') {
    device.value = createFallbackDevice()
    ElMessage.error(results[1].reason?.message || '睡眠设备信息加载失败，已展示本地示例数据')
  }
  if (results[2].status === 'rejected' || !questions.value.length) {
    questions.value = createFallbackQuestions()
    if (results[2].status === 'rejected') ElMessage.error(results[2].reason?.message || 'PSQI 题目加载失败，已展示本地示例题目')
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

function regenerateAdvice() {
  const assessment = selectedAssessment.value
  if (!assessment) return
  adviceRegenerating.value = true
  window.setTimeout(() => {
    adviceDraft.value = buildAdvice(assessment.score, assessment.tierText, assessment.dimensions)
    assessment.aiSuggestion = adviceDraft.value
    adviceEditing.value = true
    adviceRegenerating.value = false
    ElMessage.success('已根据当前评估结果重新生成建议，请确认后保存')
  }, 500)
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
    dimension: row.dimension,
    type: row.type,
    enabled: row.enabled
  })
  questionDialogVisible.value = true
  nextTick(() => questionFormRef.value?.clearValidate?.())
}

async function submitQuestion() {
  const valid = await questionFormRef.value?.validate?.().catch(() => false)
  if (!valid) return
  const payload = {
    content: questionForm.content.trim(),
    dimension: questionForm.dimension,
    type: questionForm.type,
    typeText: questionTypeText(questionForm.type),
    enabled: questionForm.enabled
  }
  if (questionDialogIsCreate.value) {
    const localId = `local-question-${Date.now()}`
    questions.value.unshift({ ...payload, id: localId, localId })
    ElMessage.success('题目已新增，当前为本地维护状态')
  } else {
    const index = questions.value.findIndex((item) => item.localId === questionForm.localId)
    if (index !== -1) questions.value[index] = { ...questions.value[index], ...payload }
    ElMessage.success('题目已更新，当前为本地维护状态')
  }
  questionDialogVisible.value = false
}

async function deleteQuestion(row) {
  try {
    await ElMessageBox.confirm(`确认删除题目“${row.content}”吗？删除后仅影响当前本地配置。`, '删除确认', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      appendToBody: true
    })
  } catch {
    return
  }
  questions.value = questions.value.filter((item) => item.localId !== row.localId)
  ElMessage.success('题目已删除，当前为本地维护状态')
}

function onQuestionDragStart(event, row) {
  draggingQuestionId.value = row.localId
  event.dataTransfer.effectAllowed = 'move'
}

function onQuestionDragOver(event, row) {
  event.preventDefault()
  dragOverQuestionId.value = row.localId
}

function onQuestionDrop(event, targetRow) {
  event.preventDefault()
  const sourceId = draggingQuestionId.value
  const targetId = targetRow.localId
  if (!sourceId || sourceId === targetId) return
  const sourceIndex = questions.value.findIndex((item) => item.localId === sourceId)
  const targetIndex = questions.value.findIndex((item) => item.localId === targetId)
  if (sourceIndex === -1 || targetIndex === -1) return
  const [moved] = questions.value.splice(sourceIndex, 1)
  questions.value.splice(targetIndex, 0, moved)
  ElMessage.success('题目顺序已调整，当前为本地维护状态')
}

function onQuestionDragEnd() {
  draggingQuestionId.value = ''
  dragOverQuestionId.value = ''
}

function dimensionBarClass(dimension) {
  const ratio = dimension.maxScore ? dimension.score / dimension.maxScore : 0
  if (ratio >= 0.67) return 'bar-danger'
  if (ratio >= 0.34) return 'bar-warning'
  return 'bar-good'
}

onMounted(loadAll)
</script>

<template>
  <div v-loading="loading" class="sleep-panel">
    <div class="sleep-top-grid">
      <el-card class="panel-card assessment-card" shadow="never">
        <template #header>
          <div class="card-header">
            <div>
              <h3>
                <el-icon class="title-icon"><Moon /></el-icon>
                匹兹堡睡眠质量指数（PSQI）
              </h3>
              <!-- <p>综合评估近一个月睡眠质量与日间功能影响</p> -->
            </div>
            <el-tag v-if="selectedAssessment" type="danger" effect="light" round>
              {{ selectedAssessment.tierText }}
            </el-tag>
          </div>
        </template>

        <template v-if="selectedAssessment">
          <div class="score-overview">
            <div class="score-main">
              <strong>{{ selectedAssessment.score }}</strong>
              <span>总分 / {{ selectedAssessment.totalScore || 21 }}</span>
            </div>
            <div class="score-meta">
              <div class="meta-line">
                <el-icon><Clock /></el-icon>
                <span>评估时间：{{ selectedAssessment.assessmentTimeText || displayText(selectedAssessment.assessmentTime) }}</span>
              </div>
              <div class="meta-line">
                <el-icon><CircleCheck /></el-icon>
                <span>评估状态：{{ selectedAssessment.statusText }}</span>
              </div>
            </div>
          </div>

          <div class="dimension-grid">
            <div v-for="dimension in selectedDimensions" :key="dimension.label" class="dimension-item">
              <div class="dimension-head">
                <span>{{ dimension.label }}</span>
                <strong>{{ dimension.score }}/{{ dimension.maxScore }}</strong>
              </div>
              <div class="progress-track">
                <div
                  class="progress-bar"
                  :class="dimensionBarClass(dimension)"
                  :style="{ width: `${Math.min(100, (dimension.score / dimension.maxScore) * 100)}%` }"
                />
              </div>
              <p>{{ dimension.result }}</p>
            </div>
          </div>

          <div class="advice-block sleep-advice-editor">
            <div class="advice-header">
              <div>
                <h4>
                  <el-icon><Document /></el-icon>
                  AI 健康建议
                </h4>
                <p>结合本次总分和七个维度结果生成</p>
              </div>
              <div v-if="!adviceEditing" class="advice-actions">
                <el-button :icon="Edit" plain @click="startAdviceEdit">编辑</el-button>
                <el-button type="primary" plain :icon="RefreshRight" :loading="adviceRegenerating" @click="regenerateAdvice">
                  重新生成
                </el-button>
              </div>
            </div>
            <el-input
              v-if="adviceEditing"
              v-model="adviceDraft"
              type="textarea"
              :rows="5"
              maxlength="800"
              show-word-limit
              resize="none"
              placeholder="请输入 AI 健康建议"
            />
            <p v-else class="advice-text">{{ selectedAssessment.aiSuggestion || '暂无 AI 健康建议' }}</p>
            <div v-if="adviceEditing" class="editor-footer">
              <el-button @click="cancelAdviceEdit">取消</el-button>
              <el-button type="primary" :loading="adviceSaving" @click="saveAdvice">保存建议</el-button>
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
                <el-icon class="title-icon"><Connection /></el-icon>
                睡眠设备连接
              </h3>
              <p>设备绑定、连接与同步状态</p>
            </div>
            <el-tag :type="device.connected ? 'success' : 'info'" effect="light" round>
              {{ device.statusText }}
            </el-tag>
          </div>
        </template>

        <div class="device-hero" :class="{ disconnected: !device.connected }">
          <div class="device-icon">
            <el-icon><Timer /></el-icon>
          </div>
          <div>
            <h4>{{ device.deviceName }}</h4>
            <p>设备编号：{{ displayText(device.deviceNo) }}</p>
          </div>
        </div>

        <div class="device-info-grid">
          <div>
            <span>最近连接时间</span>
            <strong>{{ device.lastConnectedText || displayText(device.lastConnected) }}</strong>
          </div>
          <div>
            <span>最近同步时间</span>
            <strong>{{ device.lastSyncedText || displayText(device.lastSynced) }}</strong>
          </div>
          <div>
            <span>设备电量</span>
            <strong>{{ device.battery ?? '-' }}<em v-if="device.battery !== undefined && device.battery !== null">%</em></strong>
          </div>
          <div>
            <span>连接状态</span>
            <strong :class="device.connected ? 'success-text' : 'muted-text'">{{ device.statusText }}</strong>
          </div>
        </div>

        <div class="sync-block">
          <div class="sync-head">
            <span>同步进度</span>
            <strong>{{ device.syncProgress }}%</strong>
          </div>
          <el-progress :percentage="Number(device.syncProgress) || 0" :stroke-width="9" :show-text="false" />
          <el-button class="refresh-device" type="primary" plain :icon="Refresh" :loading="deviceRefreshing" @click="refreshDevice">
            刷新设备状态
          </el-button>
        </div>
      </el-card>
    </div>

    <el-card class="panel-card history-card" shadow="never">
      <template #header>
        <div class="card-header">
          <div>
            <h3>历史评估记录</h3>
            <p>选择一条记录后，上方总分、维度与 AI 建议会同步切换</p>
          </div>
          <el-tag type="primary" effect="light" round>共 {{ assessments.length }} 次</el-tag>
        </div>
      </template>
      <el-empty v-if="!assessments.length" description="暂无历史评估记录" :image-size="82" />
      <div v-else class="history-list">
        <button
          v-for="item in assessments"
          :key="item.localId"
          type="button"
          class="history-item"
          :class="{ active: item.localId === selectedAssessmentId }"
          @click="selectAssessment(item)"
        >
          <div class="history-time">{{ item.assessmentTimeText || displayText(item.assessmentTime) }}</div>
          <div class="history-score">
            <strong>{{ item.score }}</strong>
            <span>分 / {{ item.totalScore || 21 }}</span>
          </div>
          <el-tag size="small" :type="item.score >= 8 ? 'danger' : 'success'" effect="light">
            {{ item.tierText }}
          </el-tag>
        </button>
      </div>
    </el-card>

    <el-card class="panel-card question-card" shadow="never">
      <template #header>
        <div class="card-header">
          <div>
            <h3>睡眠评估方案配置</h3>
            <p>当前方案：匹兹堡睡眠质量指数（PSQI）标准模板</p>
          </div>
          <el-button type="primary" :icon="Plus" @click="openCreateQuestion">新增题目</el-button>
        </div>
      </template>

      <el-table :data="questions" class="question-table" empty-text="暂无评估题目" row-key="localId">
        <el-table-column label="拖拽" width="70" align="center">
          <template #default="{ row }">
            <span
              class="drag-handle"
              :class="{ dragging: draggingQuestionId === row.localId, 'drag-over': dragOverQuestionId === row.localId }"
              draggable="true"
              @dragstart="onQuestionDragStart($event, row)"
              @dragover="onQuestionDragOver($event, row)"
              @drop="onQuestionDrop($event, row)"
              @dragend="onQuestionDragEnd"
            >
              <el-icon><Rank /></el-icon>
            </span>
          </template>
        </el-table-column>
        <el-table-column type="index" label="序号" width="72" align="center" />
        <el-table-column prop="content" label="题目内容" min-width="280" show-overflow-tooltip />
        <el-table-column prop="dimension" label="评估维度" width="130" />
        <el-table-column prop="typeText" label="题目类型" width="120" />
        <el-table-column label="启用状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="row.enabled ? 'success' : 'info'" effect="light">
              {{ row.enabled ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <div class="table-actions">
              <el-button type="primary" link :icon="Edit" @click="openEditQuestion(row)">编辑</el-button>
              <el-button type="danger" link :icon="Delete" @click="deleteQuestion(row)">删除</el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog
      v-model="questionDialogVisible"
      :title="questionDialogIsCreate ? '新增题目' : '编辑题目'"
      width="620px"
      append-to-body
      destroy-on-close
      class="question-dialog"
    >
      <el-form ref="questionFormRef" :model="questionForm" :rules="questionRules" label-position="top">
        <el-form-item label="题目内容" prop="content">
          <el-input
            v-model="questionForm.content"
            type="textarea"
            :rows="4"
            maxlength="300"
            show-word-limit
            resize="none"
            placeholder="请输入题目内容"
          />
        </el-form-item>
        <div class="dialog-form-grid">
          <el-form-item label="评估维度" prop="dimension">
            <el-select v-model="questionForm.dimension" placeholder="请选择评估维度" class="full-control">
              <el-option v-for="dimension in DIMENSION_OPTIONS" :key="dimension" :label="dimension" :value="dimension" />
            </el-select>
          </el-form-item>
          <el-form-item label="题目类型" prop="type">
            <el-select v-model="questionForm.type" placeholder="请选择题目类型" class="full-control">
              <el-option v-for="type in QUESTION_TYPE_OPTIONS" :key="type.value" :label="type.label" :value="type.value" />
            </el-select>
          </el-form-item>
        </div>
        <el-form-item>
          <el-switch v-model="questionForm.enabled" active-text="启用" inactive-text="停用" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="questionDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitQuestion">
          {{ questionDialogIsCreate ? '确认新增' : '确认保存' }}
        </el-button>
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
  border-radius: 14px;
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

.score-overview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 18px;
  background: linear-gradient(135deg, #f8fbff 0%, #eef5ff 100%);
  border: 1px solid #dbeafe;
  border-radius: 13px;
}

.score-main {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.score-main strong {
  font-size: 46px;
  line-height: 1;
  font-weight: 850;
  color: var(--sleep-primary);
}

.score-main span {
  font-size: 14px;
  color: #526074;
}

.score-meta {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: #475569;
  font-size: 13px;
}

.meta-line {
  display: flex;
  align-items: center;
  gap: 7px;
  justify-content: flex-end;
}

.meta-line .el-icon {
  color: var(--sleep-primary);
}

.dimension-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 16px;
}

.dimension-item {
  padding: 13px;
  background: #fff;
  border: 1px solid #edf0f5;
  border-radius: 12px;
}

.dimension-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 9px;
  font-size: 13px;
}

.dimension-head span {
  color: #334155;
  font-weight: 650;
}

.dimension-head strong {
  color: #111827;
  font-size: 13px;
}

.progress-track {
  height: 8px;
  overflow: hidden;
  background: #edf1f7;
  border-radius: 999px;
}

.progress-bar {
  height: 100%;
  border-radius: inherit;
  transition: width 0.25s ease;
}

.bar-good {
  background: linear-gradient(90deg, #22c55e, #16a34a);
}

.bar-warning {
  background: linear-gradient(90deg, #f59e0b, #d97706);
}

.bar-danger {
  background: linear-gradient(90deg, #fb7185, #dc2626);
}

.dimension-item p {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--sleep-muted);
}

.advice-block {
  margin-top: 16px;
  padding: 16px;
  background: var(--sleep-bg);
  border: 1px solid #e8edf4;
  border-radius: 13px;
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

.advice-header p {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--sleep-muted);
}

.advice-text {
  margin: 12px 0 0;
  font-size: 13px;
  line-height: 1.8;
  color: #475569;
  word-break: break-word;
}

.editor-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 12px;
}

.device-hero {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
  background: #f0fdf4;
  border: 1px solid #dcfce7;
  border-radius: 13px;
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
  border-radius: 15px;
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

.device-info-grid div {
  padding: 12px;
  background: #fff;
  border: 1px solid #edf0f5;
  border-radius: 11px;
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

.history-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}

.history-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px;
  text-align: left;
  background: #fff;
  border: 1px solid var(--sleep-border);
  border-radius: 12px;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}

.history-item:hover {
  border-color: #bfdbfe;
  box-shadow: 0 8px 20px rgba(37, 99, 235, 0.07);
}

.history-item.active {
  background: var(--sleep-primary-light);
  border-color: #60a5fa;
  box-shadow: 0 8px 20px rgba(37, 99, 235, 0.1);
}

.history-time {
  min-width: 0;
  font-size: 13px;
  font-weight: 650;
  color: #334155;
}

.history-score {
  display: flex;
  align-items: baseline;
  gap: 4px;
  white-space: nowrap;
}

.history-score strong {
  font-size: 24px;
  color: var(--sleep-primary);
}

.history-score span {
  font-size: 12px;
  color: var(--sleep-muted);
}

.question-table {
  width: 100%;
}

.table-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.drag-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  color: #64748b;
  background: #f8fafc;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  cursor: move;
}

.drag-handle.dragging {
  color: var(--sleep-primary);
  border-color: #bfdbfe;
}

.drag-handle.drag-over {
  background: var(--sleep-primary-light);
  border-color: #60a5fa;
}

.dialog-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 14px;
}

.full-control,
.question-dialog :global(.el-select) {
  width: 100%;
}

:global(.sleep-panel .el-card__body) {
  padding: 18px;
}

:global(.sleep-panel .el-card__header) {
  padding: 16px 18px;
  border-bottom: 1px solid #edf0f5;
}

:global(.sleep-panel .el-button) {
  border-radius: 9px;
}

:global(.sleep-panel .el-tag) {
  border-radius: 999px;
}

:global(.sleep-panel .el-table th.el-table__cell) {
  background: #f8fafc;
  color: #475569;
  font-weight: 700;
}

:global(.sleep-panel .question-dialog .el-dialog) {
  border-radius: 16px;
  overflow: hidden;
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
  .device-info-grid,
  .dialog-form-grid {
    grid-template-columns: 1fr;
  }

  .history-item {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
