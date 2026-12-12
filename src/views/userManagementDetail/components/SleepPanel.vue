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
  Rank
} from '@element-plus/icons-vue'
import {
  getMyPsqiQuestions,
  getSleepAssessmentsByPatientId,
  getSleepDeviceByPatientId,
  saveSleepAssessmentAdviceById,
  regenerateSleepAssessmentAdviceById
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
const device = ref({})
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
  const lastConnected = pickFirst(raw, ['lastConnectedAt', 'lastConnectedTime', 'lastConnectTime', 'connectedAt', 'lastActiveAt', 'updateTime'])
  const lastSynced = pickFirst(raw, ['lastSyncedAt', 'lastSyncTime', 'syncedAt', 'syncTime', 'updateTime', 'createTime'])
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
  if (assessments.value.length) {
    selectedAssessmentId.value = assessments.value[0].localId
    adviceDraft.value = assessments.value[0].aiSuggestion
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
  // const data = await getMyPsqiQuestions()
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
    ElMessage.error(results[0].reason?.message || '睡眠评估历史加载失败')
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

const dimensionBarClass = (dimension) => {
  const threshold = dimension.maxScore / 2
  return dimension.score > threshold ? 'orange' : 'green'
}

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
                <strong>{{ dimension.score }}/{{ dimension.maxScore }}</strong>
              </div>
              <div class="progress-track">
                <div class="progress-bar" :class="dimensionBarClass(dimension)"
                  :style="{ width: `${Math.min(100, (dimension.score / dimension.maxScore) * 100)}%` }" />
              </div>
              <p class="dimension-result">{{ dimension.result }}</p>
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
          <div class="device-hero" :class="{ disconnected: !device.connected }">
            <div class="device-icon">
              <el-icon>
                <Timer />
              </el-icon>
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
              <strong>{{ device.battery ?? '-' }}<em
                  v-if="device.battery !== undefined && device.battery !== null">%</em></strong>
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
          <el-button type="primary" :icon="Plus" @click="openCreateQuestion">新增题目</el-button>
        </div>
      </template>
      <el-table :data="questions" class="question-table" empty-text="暂无评估题目" row-key="localId">
        <el-table-column label="拖拽" width="70" align="center">
          <template #default="{ row }">
            <span class="drag-handle"
              :class="{ dragging: draggingQuestionId === row.localId, 'drag-over': dragOverQuestionId === row.localId }"
              draggable="true" @dragstart="onQuestionDragStart($event, row)" @dragover="onQuestionDragOver($event, row)"
              @drop="onQuestionDrop($event, row)" @dragend="onQuestionDragEnd">
              <el-icon>
                <Rank />
              </el-icon>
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

    <el-dialog v-model="questionDialogVisible" :title="questionDialogIsCreate ? '新增题目' : '编辑题目'" width="620px"
      append-to-body destroy-on-close class="question-dialog">
      <el-form ref="questionFormRef" :model="questionForm" :rules="questionRules" label-position="top">
        <el-form-item label="题目内容" prop="content">
          <el-input v-model="questionForm.content" type="textarea" :rows="4" maxlength="300" show-word-limit
            resize="none" placeholder="请输入题目内容" />
        </el-form-item>
        <div class="dialog-form-grid">
          <el-form-item label="评估维度" prop="dimension">
            <el-select v-model="questionForm.dimension" placeholder="请选择评估维度" class="full-control">
              <el-option v-for="dimension in DIMENSION_OPTIONS" :key="dimension" :label="dimension"
                :value="dimension" />
            </el-select>
          </el-form-item>
          <el-form-item label="题目类型" prop="type">
            <el-select v-model="questionForm.type" placeholder="请选择题目类型" class="full-control">
              <el-option v-for="type in QUESTION_TYPE_OPTIONS" :key="type.value" :label="type.label"
                :value="type.value" />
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
  border-radius: 5px;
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

.score-overview {
  display: flex;
  gap: 20px;
  align-items: flex-start;
  margin-bottom: 20px;
}

.score-main {
  flex-shrink: 0;
  width: 120px;
  height: 120px;
  background: #f0f4ff;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.score-main strong {
  font-size: 48px;
  color: #2b5bdb;
  line-height: 1;
}

.score-main span {
  font-size: 14px;
  color: #666;
  margin-top: 8px;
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

:global(.sleep-panel .question-dialog .el-dialog) {
  border-radius: 10px;
  overflow: hidden;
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
  .device-info-grid,
  .dialog-form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
