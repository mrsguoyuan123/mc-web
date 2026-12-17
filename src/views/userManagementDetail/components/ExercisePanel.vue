<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Delete,
  Edit,
  Picture,
  Plus,
  Rank,
  Search,
  Upload,
  VideoCamera,
  View
} from '@element-plus/icons-vue'
import * as echarts from 'echarts'
import Sortable from 'sortablejs'
import {
  archiveExercisePlanItemById,
  archiveExercisePlanItemsById,
  getExerciseLibrary,
  getExerciseLibraryCategories,
  getExercisePlanById,
  getExerciseSelfEvalConfigById,
  getExerciseSelfEvalLibrary,
  getExerciseWeeklyCompletionById,
  saveExercisePlanById,
  saveExercisePlanOrderById,
  saveExerciseSelfEvalConfigById,
  uploadFile
} from '../../../api/index.js'
import { filterRecentChartData, resolveFileUrl, safeParseJson } from '../../../utils/index.js'

const props = defineProps({
  patientId: { type: [String, Number], default: '' }
})

const activeTab = ref('plan')
const chartRef = ref(null)
let trendChart = null
let trendObserver = null

const pageLoading = ref(false)
const planSaving = ref(false)
const evalSaving = ref(false)
const archiving = ref(false)
const uploading = ref(false)

const weekly = ref({ completionRate: 0, completedCount: 0, plannedCount: 0, weekRange: '', trend: [] })
const plan = ref({ planId: '', items: [], loopEnabled: false })
const actionLibrary = ref([])
const evalLibrary = ref([])
const evalFields = ref([])

const planKeyword = ref('')
const planStatus = ref('ALL')
const libraryCategory = ref('ALL')
const libraryCategories = ref([])
const libraryKeyword = ref('')
const libraryMediaType = ref('ALL')
const selectedPlanIds = ref([])
const planDirty = ref(false)
const evalKeyword = ref('')
const evalType = ref('ALL')
const evalDirty = ref(false)
const actionLibraryPage = ref(1)
const evalLibraryPage = ref(1)
const LIBRARY_PAGE_SIZE = 10

const planDialogVisible = ref(false)
const evalDialogVisible = ref(false)
const previewVisible = ref(false)
const editingPlanItem = ref(createEmptyPlanItem())
const editingEvalField = ref(createEmptyEvalField())
const planDialogIsCreate = ref(true)
const evalDialogIsCreate = ref(true)
const previewForm = ref({})
const evalOptionInput = ref('')

const planZoneRef = ref(null)
const actionLibraryRef = ref(null)
const evalZoneRef = ref(null)
const evalLibraryRef = ref(null)
let planSortable = null
let actionLibrarySortable = null
let evalSortable = null
let evalLibrarySortable = null

const PLAN_STATUS_OPTIONS = [
  { label: '全部状态', value: 'ALL' },
  { label: '已启用', value: 'ENABLED' },
  { label: '已停用', value: 'DISABLED' }
]
const MEDIA_OPTIONS = [
  { label: '全部媒体', value: 'ALL' },
  { label: '视频演示', value: 'VIDEO' },
  { label: '动作图解', value: 'IMAGE' },
  { label: '无媒体', value: 'NONE' }
]
const EVAL_TYPE_OPTIONS = [
  { label: '全部类型', value: 'ALL' },
  { label: '数字评分', value: 'NUMERIC' },
  { label: '单选', value: 'SINGLE' },
  { label: '多选', value: 'MULTIPLE' },
  { label: '是否', value: 'YESNO' },
  { label: '文本补充', value: 'TEXT' }
]
const EVAL_TYPE_LABEL = {
  NUMERIC: '数字评分',
  NUM_SCORE: '数字评分',
  SINGLE: '单选',
  MULTIPLE: '多选',
  YESNO: '是否',
  YES_NO: '是否',
  TEXT: '文本补充'
}
const DURATION_UNIT_OPTIONS = ['秒', '分钟']

function asId(value) {
  return value === undefined || value === null || value === '' ? '' : String(value)
}

function toArray(response) {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.list)) return response.list
  if (Array.isArray(response?.records)) return response.records
  if (Array.isArray(response?.data)) return response.data
  return []
}

function normalizeEvalType(type) {
  if (type === 'NUM_SCORE') return 'NUMERIC'
  if (type === 'YES_NO') return 'YESNO'
  return ['NUMERIC', 'SINGLE', 'MULTIPLE', 'YESNO', 'TEXT'].includes(type) ? type : 'TEXT'
}

function normalizeOptions(value) {
  const parsed = safeParseJson(value, [])
  if (Array.isArray(parsed)) {
    return parsed
      .map((item) => {
        if (item && typeof item === 'object') {
          return {
            label: item.label ?? item.name ?? item.text ?? item.value,
            value: item.value ?? item.id ?? item.label ?? item.name
          }
        }
        return { label: item, value: item }
      })
      .filter((item) => item.label !== undefined && item.label !== null && item.label !== '')
  }
  if (typeof parsed === 'string') {
    return parsed
      .split(/[，,]/)
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => ({ label: item, value: item }))
  }
  return []
}

function normalizePlanItem(item = {}, index = 0) {
  const mediaType = item.mediaType ? String(item.mediaType).toUpperCase() : ''
  const mediaUrl = item.mediaUrl ? resolveFileUrl(item.mediaUrl) : ''
  return {
    ...item,
    localId: asId(item.id) || asId(item.localId) || `local-plan-${Date.now()}-${index}-${Math.random().toString(16).slice(2)}`,
    id: asId(item.id),
    planId: asId(item.planId),
    sourceActionId: asId(item.sourceActionId),
    orderNo: Number(item.orderNo ?? index + 1) || index + 1,
    name: item.name || '未命名训练动作',
    surgeryCategory: item.surgeryCategory || '通用训练',
    mediaType: ['VIDEO', 'IMAGE'].includes(mediaType) ? mediaType : '',
    mediaUrl,
    videoUrl: item.videoUrl ? resolveFileUrl(item.videoUrl) : mediaType === 'VIDEO' ? mediaUrl : '',
    mode: item.mode === 'TIMER' ? 'TIMER' : 'REPS',
    targetSets: Number(item.targetSets ?? item.defaultSets ?? 1) || 1,
    targetReps: Number(item.targetReps ?? item.defaultReps ?? 0) || 0,
    targetDurationSec: Number(item.targetDurationSec ?? item.defaultDuration ?? 0) || 0,
    durationUnit: item.durationUnit || '秒',
    description: item.description || '',
    notes: item.notes || item.description || '',
    archived: Number(item.archived ?? 0) || 0,
    deactivated: Number(item.deactivated ?? 0) || 0
  }
}

function normalizeEvalField(item = {}, index = 0) {
  const type = normalizeEvalType(item.evalType || item.type)
  return {
    ...item,
    localId: asId(item.id) || asId(item.localId) || `local-eval-${Date.now()}-${index}-${Math.random().toString(16).slice(2)}`,
    id: asId(item.id),
    sourceEvalId: asId(item.sourceEvalId || item.sourceId),
    orderNo: Number(item.orderNo ?? index + 1) || index + 1,
    name: item.name || '未命名自评项目',
    prompt: item.prompt || item.description || '',
    evalType: type,
    type,
    required: [true, 1, '1'].includes(item.required),
    minValue: item.minValue === undefined || item.minValue === null ? 0 : Number(item.minValue) || 0,
    maxValue: item.maxValue === undefined || item.maxValue === null ? 10 : Number(item.maxValue) || 10,
    options: normalizeOptions(item.optionsJson ?? item.options),
    optionsJson: item.optionsJson || '',
    enabled: Number(item.enabled ?? (item.deactivated ? 0 : 1)) === 1 ? 1 : 0,
    deactivated: Number(item.deactivated ?? 0) || 0
  }
}

function createEmptyPlanItem() {
  return {
    localId: '', id: '', planId: '', sourceActionId: '', orderNo: 1,
    name: '', surgeryCategory: '通用训练', mediaType: '', mediaUrl: '', videoUrl: '',
    mode: 'REPS', targetSets: 1, targetReps: 10, targetDurationSec: 30,
    durationUnit: '秒', description: '', notes: '', archived: 0, deactivated: 0
  }
}

function createEmptyEvalField() {
  return {
    localId: '', id: '', sourceEvalId: '', orderNo: 1, name: '', prompt: '',
    evalType: 'NUMERIC', required: true, minValue: 0, maxValue: 10, options: [], enabled: 1
  }
}

const activePlanItems = computed(() =>
  plan.value.items
    .filter((item) => Number(item.archived) !== 1)
    .filter((item) => !planKeyword.value || item.name.includes(planKeyword.value) || item.surgeryCategory.includes(planKeyword.value))
    .filter((item) => {
      if (planStatus.value === 'ENABLED') return Number(item.deactivated) !== 1
      if (planStatus.value === 'DISABLED') return Number(item.deactivated) === 1
      return true
    })
    .sort((a, b) => a.orderNo - b.orderNo)
)

const allPlanChecked = computed(
  () => activePlanItems.value.length > 0 &&
    activePlanItems.value.every((item) => selectedPlanIds.value.includes(item.localId))
)

const planIndeterminate = computed(() => {
  const count = activePlanItems.value.filter((item) => selectedPlanIds.value.includes(item.localId)).length
  return count > 0 && count < activePlanItems.value.length
})

const categoryOptions = computed(() => [
  'ALL',
  ...new Set([
    ...libraryCategories.value,
    ...actionLibrary.value.map((item) => item.surgeryCategory)
  ].filter(Boolean))
])

const filteredActionLibrary = computed(() =>
  actionLibrary.value
    .filter((item) => libraryCategory.value === 'ALL' || item.surgeryCategory === libraryCategory.value)
    .filter((item) => !libraryKeyword.value ||
      item.name.includes(libraryKeyword.value) ||
      item.description?.includes(libraryKeyword.value))
    .filter((item) => {
      if (libraryMediaType.value === 'ALL') return true
      if (libraryMediaType.value === 'NONE') return !item.mediaType
      return item.mediaType === libraryMediaType.value
    })
)

const filteredEvalLibrary = computed(() =>
  evalLibrary.value
    .filter((item) => evalType.value === 'ALL' || normalizeEvalType(item.evalType) === evalType.value)
    .filter((item) => !evalKeyword.value ||
      item.name.includes(evalKeyword.value) ||
      item.prompt?.includes(evalKeyword.value))
)

const pagedActionLibrary = computed(() => {
  const start = (actionLibraryPage.value - 1) * LIBRARY_PAGE_SIZE
  return filteredActionLibrary.value.slice(start, start + LIBRARY_PAGE_SIZE)
})

const pagedEvalLibrary = computed(() => {
  const start = (evalLibraryPage.value - 1) * LIBRARY_PAGE_SIZE
  return filteredEvalLibrary.value.slice(start, start + LIBRARY_PAGE_SIZE)
})

const enabledEvalFields = computed(() =>
  evalFields.value
    .filter((item) => Number(item.enabled) === 1 && Number(item.deactivated) !== 1)
    .sort((a, b) => a.orderNo - b.orderNo)
)

const completionRate = computed(() => Number(weekly.value.completionRate ?? 0))
const selectedPlanCount = computed(() => selectedPlanIds.value.length)

function mediaLabel(item) {
  if (item.mediaType === 'VIDEO') return '视频'
  if (item.mediaType === 'IMAGE') return '图解'
  return '无媒体'
}

function evalTypeLabel(type) {
  return EVAL_TYPE_LABEL[normalizeEvalType(type)] || '文本补充'
}

function formatDosage(item = {}) {
  const sets = Number(item.targetSets ?? item.defaultSets ?? 1) || 1
  if (item.mode === 'TIMER' || (!item.targetReps && (item.targetDurationSec || item.defaultDuration))) {
    const duration = Number(item.targetDurationSec ?? item.defaultDuration ?? 0) || 0
    return `${sets}组 × ${duration}${item.durationUnit || '秒'}`
  }
  return `${sets}组 × ${Number(item.targetReps ?? item.defaultReps ?? 0) || 0}次`
}

function isPlanActive(item) {
  return Number(item.deactivated) !== 1
}

watch([libraryCategory, libraryKeyword, libraryMediaType], () => {
  actionLibraryPage.value = 1
})

watch([evalKeyword, evalType], () => {
  evalLibraryPage.value = 1
})

function getTrendDay(item) {
  const rawDay = item?.date || item?.day || item?.recordDate || item?.label || ''
  return rawDay ? String(rawDay).slice(0, 10) : ''
}

function getTrendTime(item) {
  const raw = item?.updateTime || item?.createTime || item?.recordDate || item?.date || item?.day || ''
  if (!raw) return 0
  if (typeof raw === 'number') return raw
  const parsed = new Date(String(raw).replace(' ', 'T')).getTime()
  return Number.isFinite(parsed) ? parsed : 0
}

function dedupeTrendByDay(list) {
  const source = Array.isArray(list) ? list : []
  const dayMap = new Map()

  source.forEach((item, index) => {
    const day = getTrendDay(item)
    if (!day) return
    const current = dayMap.get(day)
    const sortTime = getTrendTime(item)
    if (!current || sortTime > current.sortTime
      || (sortTime === current.sortTime && index > current.index)) {
      dayMap.set(day, { ...item, day, sortTime, index })
    }
  })

  return Array.from(dayMap.values())
    .sort((a, b) => {
      if (a.sortTime !== b.sortTime) return a.sortTime - b.sortTime
      return String(a.day).localeCompare(String(b.day))
    })
    .map(({ sortTime, index, ...item }) => item)
}

function disposeTrendChart() {
  trendObserver?.disconnect()
  trendObserver = null
  trendChart?.dispose()
  trendChart = null
}

function observeTrendChart() {
  if (!chartRef.value || !trendChart || typeof ResizeObserver === 'undefined') return
  trendObserver = new ResizeObserver(() => {
    if (chartRef.value?.offsetWidth && chartRef.value?.offsetHeight) {
      trendChart?.resize()
    }
  })
  trendObserver.observe(chartRef.value)
}

function renderTrendChart() {
  if (!chartRef.value) return
  disposeTrendChart()
  trendChart = echarts.init(chartRef.value)
  const source = filterRecentChartData(dedupeTrendByDay(weekly.value.trend))
  const xData = source.map((item, index) => item.date || item.day || item.label || `第${index + 1}天`)
  const yData = source.map((item) => Number(item.completionRate ?? item.rate ?? item.value ?? 0))
  trendChart.setOption({
    title: {
      text: '最近7天完成率趋势',
      left: 0,
      top: 0,
      textStyle: {
        fontSize: 13,
        color: '#333',
        fontWeight: 500
      }
    },
    grid: { left: 34, right: 12, top: 38, bottom: 28 },
    tooltip: { trigger: 'axis', valueFormatter: (value) => `${value}%` },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: xData.length ? xData : ['一', '二', '三', '四', '五', '六', '日'],
      axisLine: { lineStyle: { color: '#d8dee9' } },
      axisTick: { show: false },
      axisLabel: { color: '#8a94a6' }
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      splitNumber: 2,
      ticks: [0, 50, 100],
      axisLabel: { color: '#8a94a6', formatter: '{value}%' },
      splitLine: { lineStyle: { color: '#eef1f6', type: 'dashed' } }
    },
    series: [{
      name: '完成率',
      type: 'line',
      smooth: true,
      symbol: 'circle',
      symbolSize: 7,
      data: yData.length ? yData : [0, 0, 0, 0, 0, 0, 0],
      itemStyle: { color: '#4f46e5' },
      lineStyle: { width: 3, color: '#4f46e5' },
      areaStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: 'rgba(79,70,229,0.22)' },
          { offset: 1, color: 'rgba(79,70,229,0.02)' }
        ])
      }
    }]
  })
  observeTrendChart()
}

async function loadLibraryCategories() {
  try {
    const response = await getExerciseLibraryCategories()
    libraryCategories.value = [...new Set(
      toArray(response)
        .map((item) => {
          if (typeof item === 'string') return item
          return item?.category ?? item?.name ?? item?.label ?? item?.value
        })
        .filter(Boolean)
        .map((item) => String(item))
    )]
  } catch (error) {
    ElMessage.error(error?.message || '术式分类加载失败')
  }
}

async function loadAll() {
  if (!props.patientId) {
    ElMessage.warning('缺少患者 ID，无法加载运动方案')
    return
  }
  pageLoading.value = true
  try {
    const results = await Promise.allSettled([
      getExerciseWeeklyCompletionById(props.patientId),
      getExercisePlanById(props.patientId),
      getExerciseLibrary({ page: 1, pageSize: 500 }),
      getExerciseSelfEvalLibrary({ page: 1, pageSize: 500 }),
      getExerciseSelfEvalConfigById(props.patientId)
    ])

    const [weeklyRes, planRes, libraryRes, evalLibRes, evalConfigRes] = results
    if (weeklyRes.status === 'fulfilled') {
      const data = weeklyRes.value || {}
      weekly.value = {
        completionRate: Number(data.completionRate ?? 0),
        completedCount: Number(data.completedCount ?? 0),
        plannedCount: Number(data.plannedCount ?? 0),
        weekRange: data.weekRange || '',
        trend: Array.isArray(data.trend) ? data.trend : []
      }
    } else {
      ElMessage.error(weeklyRes.reason?.message || '周运动完成率加载失败')
    }

    if (planRes.status === 'fulfilled') {
      const data = planRes.value || {}
      plan.value = {
        planId: asId(data.planId),
        items: toArray(data.items).map((item, index) => normalizePlanItem(item, index)),
        loopEnabled: Boolean(data.loopEnabled)
      }
    } else {
      ElMessage.error(planRes.reason?.message || '运动方案加载失败')
    }

    if (libraryRes.status === 'fulfilled') {
      actionLibrary.value = toArray(libraryRes.value).map((item, index) => normalizePlanItem(item, index))
    } else {
      ElMessage.error(libraryRes.reason?.message || '运动动作库加载失败')
    }

    if (evalLibRes.status === 'fulfilled') {
      evalLibrary.value = toArray(evalLibRes.value).map((item, index) => normalizeEvalField(item, index))
    } else {
      ElMessage.error(evalLibRes.reason?.message || '自评项目库加载失败')
    }

    if (evalConfigRes.status === 'fulfilled') {
      const data = evalConfigRes.value || {}
      const source = data.fields || safeParseJson(data.fieldsJson, []) || []
      evalFields.value = toArray(source).map((item, index) => normalizeEvalField(item, index))
    } else {
      ElMessage.error(evalConfigRes.reason?.message || '自评配置加载失败')
    }

    planDirty.value = false
    evalDirty.value = false
    await nextTick()
    renderTrendChart()
  } finally {
    pageLoading.value = false
  }
}

function markPlanDirty() {
  planDirty.value = true
}

function markEvalDirty() {
  evalDirty.value = true
}

function reindexPlan() {
  plan.value.items = plan.value.items
    .filter((item) => Number(item.archived) !== 1)
    .sort((a, b) => a.orderNo - b.orderNo)
    .map((item, index) => ({ ...item, orderNo: index + 1 }))
}

function reindexEval() {
  evalFields.value = [...evalFields.value]
    .sort((a, b) => a.orderNo - b.orderNo)
    .map((item, index) => ({ ...item, orderNo: index + 1 }))
}

function toggleAllPlans(value) {
  selectedPlanIds.value = value ? activePlanItems.value.map((item) => item.localId) : []
}

function togglePlanItem(item) {
  if (selectedPlanIds.value.includes(item.localId)) {
    selectedPlanIds.value = selectedPlanIds.value.filter((id) => id !== item.localId)
  } else {
    selectedPlanIds.value.push(item.localId)
  }
}

function openCreatePlanDialog() {
  planDialogIsCreate.value = true
  editingPlanItem.value = {
    ...createEmptyPlanItem(),
    orderNo: activePlanItems.value.length + 1,
    localId: `local-new-${Date.now()}`
  }
  planDialogVisible.value = true
}

function openEditPlanDialog(item) {
  planDialogIsCreate.value = false
  editingPlanItem.value = { ...item }
  planDialogVisible.value = true
}

function handlePlanModeChange() {
  const item = editingPlanItem.value
  if (item.mode === 'REPS') {
    item.targetDurationSec = 0
  } else {
    item.targetReps = 0
    if (!item.targetDurationSec) item.targetDurationSec = 30
  }
}

function submitPlanDialog() {
  const item = editingPlanItem.value
  if (!item.name?.trim()) {
    ElMessage.warning('请输入训练动作名称')
    return
  }
  const payload = {
    ...item,
    name: item.name.trim(),
    surgeryCategory: item.surgeryCategory?.trim() || '通用训练',
    notes: item.notes || item.description,
    targetSets: Number(item.targetSets) || 1,
    targetReps: item.mode === 'REPS' ? Number(item.targetReps) || 0 : 0,
    targetDurationSec: item.mode === 'TIMER' ? Number(item.targetDurationSec) || 0 : 0
  }
  const index = plan.value.items.findIndex((row) => row.localId === payload.localId)
  if (index >= 0) {
    plan.value.items[index] = payload
  } else {
    payload.orderNo = activePlanItems.value.length + 1
    plan.value.items.push(payload)
  }
  reindexPlan()
  planDialogVisible.value = false
  markPlanDirty()
  ElMessage.success(planDialogIsCreate.value ? '已新增患者训练条目' : '患者训练条目已更新')
}

async function handlePlanUpload(option) {
  const file = option?.file
  if (!file) {
    ElMessage.warning('未获取到待上传文件')
    option?.onError?.(new Error('未获取到待上传文件'))
    return
  }
  const isVideo = file.type?.startsWith('video/')
  const isImage = file.type?.startsWith('image/')
  if (!isVideo && !isImage) {
    ElMessage.warning('仅支持上传图片或视频文件')
    option?.onError?.(new Error('文件类型不支持'))
    return
  }
  uploading.value = true
  try {
    const url = await uploadFile(file, 'common')
    const resolvedUrl = resolveFileUrl(url)
    editingPlanItem.value.mediaType = isVideo ? 'VIDEO' : 'IMAGE'
    editingPlanItem.value.mediaUrl = resolvedUrl
    if (isVideo) editingPlanItem.value.videoUrl = resolvedUrl
    ElMessage.success(isVideo ? '视频上传成功' : '图片上传成功')
    option?.onSuccess?.(url)
  } catch (error) {
    ElMessage.error(error?.message || '媒体上传失败')
    option?.onError?.(error)
  } finally {
    uploading.value = false
  }
}

function hasPlanSource(sourceId, excludeLocalId = '') {
  const source = asId(sourceId)
  if (!source) return false
  return plan.value.items.some(
    (item) => Number(item.archived) !== 1 &&
      asId(item.sourceActionId) === source &&
      item.localId !== excludeLocalId
  )
}

function addActionToPlan(template, options = { silent: false }) {
  if (!template) return
  if (hasPlanSource(template.id || template.sourceActionId)) {
    ElMessage.warning('该动作已在当前训练库中')
    return
  }
  const nextOrder = activePlanItems.value.length + 1
  const item = normalizePlanItem({
    ...template,
    id: '',
    planId: '',
    sourceActionId: template.id || template.sourceActionId || '',
    orderNo: nextOrder,
    targetSets: template.defaultSets ?? template.targetSets ?? 1,
    targetReps: template.defaultReps ?? template.targetReps ?? 10,
    targetDurationSec: template.defaultDuration ?? template.targetDurationSec ?? 0,
    archived: 0,
    deactivated: 0,
    localId: `local-plan-${Date.now()}-${Math.random().toString(16).slice(2)}`
  }, nextOrder - 1)
  plan.value.items.push(item)
  reindexPlan()
  markPlanDirty()
  if (!options.silent) ElMessage.success('已复制模板到用户训练库')
}

async function addAllFilteredActions() {
  const available = filteredActionLibrary.value.filter((item) => !hasPlanSource(item.id))
  if (!available.length) {
    ElMessage.info('筛选结果中的动作均已添加')
    return
  }
  let order = activePlanItems.value.length
  available.forEach((template) => {
    order += 1
    plan.value.items.push(normalizePlanItem({
      ...template,
      id: '',
      planId: '',
      sourceActionId: template.id || '',
      orderNo: order,
      targetSets: template.defaultSets ?? 1,
      targetReps: template.defaultReps ?? 10,
      targetDurationSec: template.defaultDuration ?? 0,
      archived: 0,
      deactivated: 0,
      localId: `local-plan-${Date.now()}-${order}-${Math.random().toString(16).slice(2)}`
    }, order - 1))
  })
  reindexPlan()
  markPlanDirty()
  ElMessage.success(`已添加 ${available.length} 个动作`)
}

function togglePlanEnabled(item) {
  item.deactivated = Number(item.deactivated) === 1 ? 0 : 1
  markPlanDirty()
}

async function archivePlanItem(item) {
  try {
    await ElMessageBox.confirm(
      `将归档已选中的 1 个训练方案。方案会从当前训练库移除，但历史使用记录会保留。`,
      '归档确认',
      { confirmButtonText: '确认归档', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  archiving.value = true
  try {
    if (item.id) {
      await archiveExercisePlanItemById(props.patientId, item.id)
    }
    plan.value.items = plan.value.items.filter((row) => row.localId !== item.localId)
    selectedPlanIds.value = selectedPlanIds.value.filter((id) => id !== item.localId)
    reindexPlan()
    markPlanDirty()
    ElMessage.success('已归档')
  } catch (error) {
    ElMessage.error(error?.message || '归档失败，请稍后重试')
  } finally {
    archiving.value = false
  }
}

async function archiveSelectedPlans() {
  const selectedItems = activePlanItems.value.filter((item) => selectedPlanIds.value.includes(item.localId))
  if (!selectedItems.length) {
    ElMessage.warning('请先勾选需要归档的训练方案')
    return
  }
  try {
    await ElMessageBox.confirm(
      `将归档已选中的 ${selectedItems.length} 个训练方案。方案会从当前训练库移除，但历史使用记录会保留。`,
      '批量归档确认',
      { confirmButtonText: '确认归档', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  archiving.value = true
  try {
    const realIds = selectedItems.map((item) => asId(item.id)).filter(Boolean)
    if (realIds.length) await archiveExercisePlanItemsById(props.patientId, realIds)
    const localIds = new Set(selectedItems.map((item) => item.localId))
    plan.value.items = plan.value.items.filter((item) => !localIds.has(item.localId))
    selectedPlanIds.value = []
    reindexPlan()
    markPlanDirty()
    ElMessage.success('批量归档成功')
  } catch (error) {
    ElMessage.error(error?.message || '批量归档失败，请稍后重试')
  } finally {
    archiving.value = false
  }
}

function buildPlanPayload() {
  return {
    planId: plan.value.planId || undefined,
    loopEnabled: Boolean(plan.value.loopEnabled),
    items: plan.value.items
      .filter((item) => Number(item.archived) !== 1)
      .map((item, index) => ({
        ...item,
        id: asId(item.id) || undefined,
        planId: asId(item.planId) || undefined,
        sourceActionId: asId(item.sourceActionId) || undefined,
        localId: undefined,
        orderNo: index + 1,
        mediaUrl: item.mediaUrl || '',
        videoUrl: item.videoUrl || '',
        notes: item.notes || item.description || '',
        archived: 0
      }))
  }
}

async function savePlan() {
  if (!plan.value.items.filter((item) => Number(item.archived) !== 1).length) {
    ElMessage.warning('请至少保留一个训练动作')
    return
  }
  planSaving.value = true
  try {
    const payload = buildPlanPayload()
    const response = await saveExercisePlanById(props.patientId, payload)
    const saved = response?.items ? response : null
    plan.value = {
      planId: asId(saved?.planId || response?.planId || plan.value.planId),
      loopEnabled: Boolean(saved?.loopEnabled ?? response?.loopEnabled ?? plan.value.loopEnabled),
      items: (saved?.items || payload.items).map((item, index) => normalizePlanItem(item, index))
    }
    reindexPlan()
    const realIds = plan.value.items.map((item) => asId(item.id)).filter(Boolean)
    if (realIds.length === plan.value.items.length) {
      await saveExercisePlanOrderById(props.patientId, realIds)
    }
    planDirty.value = false
    ElMessage.success('运动方案已保存')
  } catch (error) {
    ElMessage.error(error?.message || '运动方案保存失败')
  } finally {
    planSaving.value = false
  }
}

function reorderListByVisible(fullList, visibleIds, oldIndex, newIndex) {
  const movedVisible = visibleIds.splice(oldIndex, 1)[0]
  visibleIds.splice(newIndex, 0, movedVisible)
  const visibleSet = new Set(visibleIds)
  const merged = []
  let visibleCursor = 0
  fullList.forEach((item) => {
    if (visibleSet.has(item.localId)) {
      merged.push(visibleIds[visibleCursor])
      visibleCursor += 1
    } else {
      merged.push(item.localId)
    }
  })
  const positionMap = new Map(merged.map((id, index) => [id, index + 1]))
  return fullList
    .map((item) =>
      positionMap.has(item.localId)
        ? { ...item, orderNo: positionMap.get(item.localId) }
        : item
    )
    .sort((a, b) => a.orderNo - b.orderNo)
}

function reorderPlanItems(oldIndex, newIndex) {
  const fullList = [...plan.value.items].sort((a, b) => a.orderNo - b.orderNo)
  const visibleIds = activePlanItems.value.map((item) => item.localId)
  plan.value.items = reorderListByVisible(fullList, visibleIds, oldIndex, newIndex)
  markPlanDirty()
}

function initPlanSortable() {
  if (!planZoneRef.value) return
  planSortable = Sortable.create(planZoneRef.value, {
    group: 'exercise-plan',
    animation: 180,
    draggable: '.action-card, .template-card',
    filter: '.el-empty',
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    dragClass: 'sortable-drag',
    onUpdate({ oldIndex, newIndex }) {
      if (oldIndex === newIndex || oldIndex == null || newIndex == null) return
      reorderPlanItems(oldIndex, newIndex)
    },
    onAdd({ item }) {
      const index = Number(item.dataset.libraryIndex)
      const template = Number.isFinite(index) ? pagedActionLibrary.value[index] : null
      item.remove()
      if (template) addActionToPlan(template)
    }
  })
}

function initActionLibrarySortable() {
  if (!actionLibraryRef.value) return
  actionLibrarySortable = Sortable.create(actionLibraryRef.value, {
    group: { name: 'exercise-plan', pull: 'clone', put: false },
    sort: false,
    animation: 180,
    draggable: '.template-card',
    filter: '.el-empty, .library-pagination',
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    dragClass: 'sortable-drag'
  })
}

function hasEvalSource(sourceId) {
  const source = asId(sourceId)
  return Boolean(source) && evalFields.value.some((item) => asId(item.sourceEvalId) === source)
}

function createEvalFromTemplate(template) {
  return normalizeEvalField({
    ...template,
    id: '',
    sourceEvalId: template.id || template.sourceEvalId || '',
    orderNo: evalFields.value.length + 1,
    enabled: 1,
    deactivated: 0,
    localId: `local-eval-${Date.now()}-${Math.random().toString(16).slice(2)}`
  }, evalFields.value.length)
}

function addEvalField(template, options = { silent: false }) {
  if (!template) return
  if (hasEvalSource(template.id || template.sourceEvalId)) {
    ElMessage.warning('该自评项目已配置')
    return
  }
  evalFields.value.push(createEvalFromTemplate(template))
  reindexEval()
  markEvalDirty()
  if (!options.silent) ElMessage.success('已添加到用户自评配置')
}

function openCreateEvalDialog() {
  evalDialogIsCreate.value = true
  evalOptionInput.value = ''
  editingEvalField.value = {
    ...createEmptyEvalField(),
    orderNo: evalFields.value.length + 1,
    localId: `local-eval-new-${Date.now()}`
  }
  evalDialogVisible.value = true
}

function openEditEvalDialog(item) {
  evalDialogIsCreate.value = false
  evalOptionInput.value = ''
  const options = Array.isArray(item.options) ? item.options.map((option) => ({ ...option })) : []
  editingEvalField.value = {
    ...item,
    options: options.length || !['SINGLE', 'MULTIPLE'].includes(item.evalType)
      ? options
      : ['无', '轻度', '中度', '重度'].map((label) => ({ label, value: label }))
  }
  evalDialogVisible.value = true
}

function handleEvalTypeChange() {
  if (['SINGLE', 'MULTIPLE'].includes(editingEvalField.value.evalType)) {
    if (!editingEvalField.value.options?.length) {
      editingEvalField.value.options = ['无', '轻度', '中度', '重度'].map((label) => ({ label, value: label }))
    }
    return
  }
  if (editingEvalField.value.evalType === 'NUMERIC') {
    editingEvalField.value.minValue = Number(editingEvalField.value.minValue) || 0
    editingEvalField.value.maxValue = Number(editingEvalField.value.maxValue) || 10
  }
}

function addEvalOption() {
  const label = evalOptionInput.value.trim()
  if (!label) {
    ElMessage.warning('请输入选项内容')
    return
  }
  if (!Array.isArray(editingEvalField.value.options)) {
    editingEvalField.value.options = []
  }
  if (editingEvalField.value.options.some((option) => option.label === label || option.value === label)) {
    ElMessage.warning('该选项已存在')
    return
  }
  editingEvalField.value.options.push({ label, value: label })
  evalOptionInput.value = ''
}

function removeEvalOption(index) {
  editingEvalField.value.options.splice(index, 1)
}

function submitEvalDialog() {
  const item = editingEvalField.value
  if (!item.name?.trim()) {
    ElMessage.warning('请输入自评名称')
    return
  }
  if (item.evalType === 'NUMERIC' && Number(item.maxValue) <= Number(item.minValue)) {
    ElMessage.warning('最大值需要大于最小值')
    return
  }
  if (['SINGLE', 'MULTIPLE'].includes(item.evalType) && !item.options?.length) {
    ElMessage.warning(item.evalType === 'SINGLE' ? '单选至少保留一个选项' : '多选至少保留一个选项')
    return
  }
  const payload = {
    ...item,
    name: item.name.trim(),
    prompt: item.prompt?.trim() || '',
    type: item.evalType,
    optionsJson: JSON.stringify(item.options || [])
  }
  const index = evalFields.value.findIndex((row) => row.localId === payload.localId)
  if (index >= 0) evalFields.value[index] = payload
  else evalFields.value.push(payload)
  reindexEval()
  evalDialogVisible.value = false
  markEvalDirty()
  ElMessage.success(evalDialogIsCreate.value ? '自评项目已新增' : '自评项目已更新')
}

function toggleEvalEnabled(item) {
  item.enabled = Number(item.enabled) === 1 ? 0 : 1
  item.deactivated = item.enabled === 1 ? 0 : 1
  markEvalDirty()
}

async function deleteEvalField(item) {
  try {
    await ElMessageBox.confirm('确认删除该自评项目吗？删除后小程序端将不再展示。', '删除自评项目', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  evalFields.value = evalFields.value.filter((row) => row.localId !== item.localId)
  reindexEval()
  markEvalDirty()
  ElMessage.success('已删除')
}

function reorderEvalFields(oldIndex, newIndex) {
  const fullList = [...evalFields.value].sort((a, b) => a.orderNo - b.orderNo)
  const visibleIds = fullList.map((item) => item.localId)
  evalFields.value = reorderListByVisible(fullList, visibleIds, oldIndex, newIndex)
  markEvalDirty()
}

function initEvalSortable() {
  if (!evalZoneRef.value) return
  evalSortable = Sortable.create(evalZoneRef.value, {
    group: 'exercise-eval',
    animation: 180,
    draggable: '.eval-card, .template-card',
    filter: '.el-empty',
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    dragClass: 'sortable-drag',
    onUpdate({ oldIndex, newIndex }) {
      if (oldIndex === newIndex || oldIndex == null || newIndex == null) return
      reorderEvalFields(oldIndex, newIndex)
    },
    onAdd({ item }) {
      const index = Number(item.dataset.libraryIndex)
      const template = Number.isFinite(index) ? pagedEvalLibrary.value[index] : null
      item.remove()
      if (template) addEvalField(template)
    }
  })
}

function initEvalLibrarySortable() {
  if (!evalLibraryRef.value) return
  evalLibrarySortable = Sortable.create(evalLibraryRef.value, {
    group: { name: 'exercise-eval', pull: 'clone', put: false },
    sort: false,
    animation: 180,
    draggable: '.template-card',
    filter: '.el-empty, .library-pagination',
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    dragClass: 'sortable-drag'
  })
}

async function saveEvalConfig() {
  evalSaving.value = true
  try {
    const fields = evalFields.value.map((item, index) => ({
      ...item,
      id: asId(item.id) || undefined,
      sourceEvalId: asId(item.sourceEvalId) || undefined,
      localId: undefined,
      orderNo: index + 1,
      type: item.evalType,
      evalType: item.evalType,
      optionsJson: JSON.stringify(item.options || [])
    }))
    await saveExerciseSelfEvalConfigById(props.patientId, { fields })
    evalFields.value = fields.map((item, index) => normalizeEvalField(item, index))
    evalDirty.value = false
    ElMessage.success('自评配置已保存')
  } catch (error) {
    ElMessage.error(error?.message || '自评配置保存失败')
  } finally {
    evalSaving.value = false
  }
}

function openPreview() {
  const form = {}
  enabledEvalFields.value.forEach((item) => {
    if (item.evalType === 'MULTIPLE') {
      form[item.localId] = []
    } else if (item.evalType === 'NUMERIC') {
      form[item.localId] = evalMinValue(item)
    } else if (item.evalType === 'SINGLE' && item.options?.length) {
      form[item.localId] = item.options[0].value
    } else if (item.evalType === 'YESNO') {
      form[item.localId] = 'yes'
    } else {
      form[item.localId] = ''
    }
  })
  previewForm.value = form
  previewVisible.value = true
}

// 小程序端预览：数字评分区间、端点文案、异常阈值（接口未提供时按 0/10 与无阈值兜底）
function evalMinValue(field) {
  return Number(field.minValue) || 0
}

function evalMaxValue(field) {
  const min = evalMinValue(field)
  const max = Number(field.maxValue)
  return Number.isFinite(max) && max >= min ? max : Math.max(min, 10)
}

function evalEndLabels(field) {
  const left = field.minLabel ?? field.leftLabel ?? ''
  const right = field.maxLabel ?? field.rightLabel ?? ''
  return { left, right }
}

function evalThreshold(field) {
  const value = Number(field.abnormalThreshold ?? field.threshold)
  return Number.isFinite(value) ? value : null
}

// 小程序端预览：单选/多选/是否统一为分段按钮
function previewOptions(field) {
  if (field.evalType === 'YESNO') {
    return [{ label: '是', value: 'yes' }, { label: '否', value: 'no' }]
  }
  return Array.isArray(field.options) ? field.options : []
}

function isPreviewActive(field, value) {
  const current = previewForm.value[field.localId]
  return field.evalType === 'MULTIPLE'
    ? Array.isArray(current) && current.includes(value)
    : current === value
}

function selectPreview(field, value) {
  if (field.evalType === 'MULTIPLE') {
    const current = Array.isArray(previewForm.value[field.localId]) ? [...previewForm.value[field.localId]] : []
    const index = current.indexOf(value)
    if (index >= 0) current.splice(index, 1)
    else current.push(value)
    previewForm.value[field.localId] = current
    return
  }
  previewForm.value[field.localId] = value
}

function resizeChart() {
  trendChart?.resize()
}

function initSortables() {
  destroySortables()
  initPlanSortable()
  initActionLibrarySortable()
  initEvalSortable()
  initEvalLibrarySortable()
}

function destroySortables() {
  planSortable?.destroy()
  actionLibrarySortable?.destroy()
  evalSortable?.destroy()
  evalLibrarySortable?.destroy()
  planSortable = null
  actionLibrarySortable = null
  evalSortable = null
  evalLibrarySortable = null
}

watch(activeTab, async () => {
  await nextTick()
  resizeChart()
  initSortables()
})

onMounted(async () => {
  loadAll()
  loadLibraryCategories()
  window.addEventListener('resize', resizeChart)
  await nextTick()
  initSortables()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resizeChart)
  disposeTrendChart()
  destroySortables()
})
</script>

<template>
  <div v-loading="pageLoading" class="exercise-panel">
    <section class="weekly-card">
      <div class="weekly-main">
        <div class="section-heading mb-10">
          <div>
            <h2>本周运动完成率</h2>
          </div>
          <el-tag v-if="weekly.weekRange" type="info" effect="plain">{{ weekly.weekRange }}</el-tag>
        </div>

      </div>
      <div class="week-wrapper">
        <div class="weekly-number">
          <strong>{{ completionRate }}<span>%</span></strong>
          <em>{{ weekly.completedCount }}/{{ weekly.plannedCount }} 项</em>
        </div>
        <div ref="chartRef" class="trend-chart" />

      </div>
    </section>

    <el-tabs v-model="activeTab" class="exercise-tabs">
      <el-tab-pane label="运动方案" name="plan">
        <div class="two-column-layout">
          <el-card class="config-card patient-plan-card" shadow="never">
            <template #header>
              <div class="card-header">
                <div>
                  <h3>用户训练库</h3>
                  <p>患者个人方案，保存后同步到小程序</p>
                </div>
                <el-tag type="primary" effect="light">小程序训练任务</el-tag>
              </div>
            </template>

            <div class="loop-row">
              <div>
                <strong>全列表自动循环</strong>
                <span>按当前顺序完成全部训练动作后，从第一项从新开始</span>
              </div>
              <el-switch size="small" v-model="plan.loopEnabled" inline-prompt @change="markPlanDirty" />
            </div>

            <div class="toolbar-grid">
              <div class="flex-between mb-10">
                <el-input v-model="planKeyword" clearable :prefix-icon="Search" placeholder="搜索动作 / 分类" />
                <el-select v-model="planStatus" placeholder="全部状态">
                  <el-option v-for="option in PLAN_STATUS_OPTIONS" :key="option.value" :label="option.label"
                    :value="option.value" />
                </el-select>
              </div>
              <div class="flex-between">
                <el-checkbox :model-value="allPlanChecked" :indeterminate="planIndeterminate" @change="toggleAllPlans">
                  全选
                </el-checkbox>
                <div>
                  <el-button v-can="'patient:exercise-delete'" size="small" :disabled="!selectedPlanCount" :loading="archiving"
                    @click="archiveSelectedPlans">
                    批量归档
                  </el-button>
                  <el-button v-can="'patient:exercise-edit'" size="small" type="primary" :icon="Plus" @click="openCreatePlanDialog">新增条目</el-button>

                </div>
              </div>
            </div>

            <div ref="planZoneRef" class="drop-zone">
              <el-empty v-if="!activePlanItems.length" description="暂无训练动作，可从右侧模板添加" :image-size="86" />
              <div v-for="item in activePlanItems" :key="item.localId" class="action-card">
                <div class="action-card-top">
                  <el-checkbox :model-value="selectedPlanIds.includes(item.localId)" @change="togglePlanItem(item)" />
                  <el-icon class="drag-handle">
                    <Rank />
                  </el-icon>
                  <span class="order-no">{{ item.orderNo }}</span>
                  <h4>{{ item.name }}</h4>
                  <el-tag size="small"
                    :type="item.mediaType === 'VIDEO' ? 'danger' : item.mediaType === 'IMAGE' ? 'warning' : 'info'">
                    {{ mediaLabel(item) }}
                  </el-tag>
                  <el-tag size="small" type="info" effect="plain">{{ item.surgeryCategory }}</el-tag>
                </div>
                <div class="action-card-body">
                  <div>
                    <el-tag size="small" type="warning" effect="plain">
                      {{ formatDosage(item) }}
                    </el-tag>

                    <p>{{ item.description || item.notes || '暂无训练说明' }}</p>
                  </div>
                  <div class="card-actions">
                    <el-button v-can="'patient:exercise-edit'" link type="primary" :icon="Edit" @click="openEditPlanDialog(item)"></el-button>
                    <el-switch v-can="'patient:exercise-edit'" size="small" :model-value="isPlanActive(item)" inline-prompt
                      @change="togglePlanEnabled(item)" />
                    <el-button v-can="'patient:exercise-delete'" link type="danger" :icon="Delete" :loading="archiving"
                      @click="archivePlanItem(item)"></el-button>
                  </div>
                </div>
              </div>
            </div>

            <div class="save-bar">
              <el-tag v-if="planDirty" type="warning" effect="light">有未保存的修改</el-tag>
              <el-tag v-else type="success" effect="light">配置已同步</el-tag>
              <el-button v-can="'patient:exercise-edit'" type="primary" :loading="planSaving" :disabled="!planDirty" @click="savePlan">保存方案</el-button>
            </div>
          </el-card>

          <el-card class="config-card library-card" shadow="never">
            <template #header>
              <div class="card-header">
                <div>
                  <h3>运动方案列表</h3>
                  <!-- <p>从标准模板库复制动作，不修改源模板</p> -->
                </div>
              </div>
            </template>

            <div class="library-filters">

              <el-select class="mb-10" v-model="libraryCategory" placeholder="术式分类">
                <el-option label="全部分类" value="ALL" />
                <el-option v-for="category in categoryOptions.filter((item) => item !== 'ALL')" :key="category"
                  :label="category" :value="category" />
              </el-select>
              <el-input class="mb-10" v-model="libraryKeyword" clearable :prefix-icon="Search"
                placeholder="搜索动作名称 / 简介" />
              <div class="flex-between mb-10" style="gap:10px">
                <el-select v-model="libraryMediaType" placeholder="媒体类型">
                  <el-option v-for="option in MEDIA_OPTIONS" :key="option.value" :label="option.label"
                    :value="option.value" />
                </el-select>
                <el-button type="primary" plain :icon="Plus" @click="addAllFilteredActions">一键添加</el-button>

              </div>

            </div>

            <div ref="actionLibraryRef" class="template-list">
              <el-empty v-if="!filteredActionLibrary.length" description="暂无匹配模板" :image-size="82" />
              <div v-for="(template, libraryIndex) in pagedActionLibrary" :key="template.id || template.localId"
                class="template-card" :data-library-index="libraryIndex">
                <div class="template-icon"
                  :class="template.mediaType === 'VIDEO' ? 'video' : template.mediaType === 'IMAGE' ? 'image' : 'none'">
                  <el-icon>
                    <VideoCamera v-if="template.mediaType === 'VIDEO'" />
                    <Picture v-else />
                  </el-icon>
                </div>
                <div class="template-main">
                  <div class="template-title">
                    <h4>{{ template.name }}</h4>
                    <el-tag size="small" effect="plain">{{ template.surgeryCategory }}</el-tag>
                  </div>
                  <p>{{ template.description || '暂无模板简介' }}</p>
                  <span>{{ formatDosage(template) }}</span>
                </div>
                <el-button circle type="primary" :icon="Plus" :disabled="hasPlanSource(template.id)"
                  @click="addActionToPlan(template)" />
              </div>
              <div v-if="filteredActionLibrary.length" class="library-pagination">
                <el-pagination v-model:current-page="actionLibraryPage" :page-size="LIBRARY_PAGE_SIZE"
                  :total="filteredActionLibrary.length" layout="prev, pager, next" small background />
              </div>
            </div>
          </el-card>
        </div>
      </el-tab-pane>

      <el-tab-pane label="自评配置" name="evaluation">
        <div class="two-column-layout">
          <el-card class="config-card eval-config-card" shadow="never">
            <template #header>
              <div class="card-header">
                <div class="flex-between">
                  <h3>用户自评配置</h3>
                  <div class="header-actions flex-end">
                    <el-button size="small" :icon="View" @click="openPreview">预览</el-button>
                    <el-button v-can="'patient:exercise-edit'" size="small" type="primary" :icon="Plus" @click="openCreateEvalDialog">新增项目</el-button>
                  </div>
                </div>
                <p>从右侧自评项目库拖拽或添加，配置完成后可在小程序端填写。</p>

              </div>
            </template>

            <div ref="evalZoneRef" class="drop-zone eval-drop-zone">
              <el-empty v-if="!evalFields.length" description="暂无自评配置，请从右侧添加" :image-size="86" />
              <div v-for="field in [...evalFields].sort((a, b) => a.orderNo - b.orderNo)" :key="field.localId"
                class="eval-card">
                <div>
                  <div class="eval-card-main">

                    <el-icon class="drag-handle">
                      <Rank />
                    </el-icon>
                    <span class="order-no">{{ field.orderNo }}</span>
                    <div class="eval-title-line">
                      <h4>
                        <i v-if="field.required" class="required-star">*</i>
                        {{ field.name }}
                      </h4>
                      <div class="tag-row">
                        <el-tag size="small" type="primary">{{ evalTypeLabel(field.evalType) }}</el-tag>
                        <el-tag size="small" :type="field.required ? 'danger' : 'info'">
                          {{ field.required ? '必填' : '选填' }}
                        </el-tag>
                      </div>
                    </div>
                  </div>
                  <p class="eval-prompt">{{ field.prompt || '暂无提示语' }}</p>
                </div>

                <div class="card-actions">
                  <el-button v-can="'patient:exercise-edit'" link type="primary" :icon="Edit" @click="openEditEvalDialog(field)"></el-button>
                  <el-switch v-can="'patient:exercise-edit'" size="small" :model-value="Number(field.enabled) === 1" inline-prompt
                    @change="toggleEvalEnabled(field)" />
                  <el-button v-can="'patient:exercise-delete'" link type="danger" :icon="Delete" @click="deleteEvalField(field)"></el-button>
                </div>
              </div>
            </div>

            <div class="save-bar">
              <el-tag v-if="evalDirty" type="warning" effect="light">有未保存的修改</el-tag>
              <el-tag v-else type="success" effect="light">配置已同步</el-tag>
              <el-button v-can="'patient:exercise-edit'" type="primary" :loading="evalSaving" :disabled="!evalDirty" @click="saveEvalConfig">
                保存配置
              </el-button>
            </div>
          </el-card>

          <el-card class="config-card library-card" shadow="never">
            <template #header>
              <div class="card-header">
                <div>
                  <h3>自评项目库</h3>
                  <!-- <p>标准自评模板，添加后生成患者个人配置</p> -->
                </div>
              </div>
            </template>

            <div class="library-filters">
              <el-input class="mb-10" v-model="evalKeyword" clearable :prefix-icon="Search" placeholder="搜索自评项目" />
              <el-select v-model="evalType" placeholder="全部类型">
                <el-option v-for="option in EVAL_TYPE_OPTIONS.filter((item) => item.value !== 'ALL')"
                  :key="option.value" :label="option.label" :value="option.value" />
              </el-select>
            </div>

            <div ref="evalLibraryRef" class="template-list eval-template-list">
              <el-empty v-if="!filteredEvalLibrary.length" description="暂无匹配自评项目" :image-size="82" />
              <div v-for="(template, libraryIndex) in pagedEvalLibrary" :key="template.id || template.localId"
                class="template-card eval-template-card" :data-library-index="libraryIndex">
                <div class="template-main">
                  <div class="template-title">
                    <h4>{{ template.name }}</h4>
                    <el-tag size="small" type="primary">{{ evalTypeLabel(template.evalType) }}</el-tag>
                  </div>
                  <p>{{ template.prompt || '暂无提示语' }}</p>
                </div>
                <el-button circle type="primary" :icon="Plus" :disabled="hasEvalSource(template.id)"
                  @click="addEvalField(template)" />
              </div>
              <div v-if="filteredEvalLibrary.length" class="library-pagination">
                <el-pagination v-model:current-page="evalLibraryPage" :page-size="LIBRARY_PAGE_SIZE"
                  :total="filteredEvalLibrary.length" layout="prev, pager, next" small background />
              </div>
            </div>
          </el-card>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="planDialogVisible" :title="planDialogIsCreate ? '新增训练条目' : '编辑训练条目'" width="680px"
      append-to-body destroy-on-close>
      <el-form label-position="top" class="exercise-dialog-form">
        <el-form-item label="训练动作名称" required>
          <el-input v-model="editingPlanItem.name" maxlength="50" show-word-limit placeholder="请输入动作名称" />
        </el-form-item>
        <el-form-item label="所属训练库 / 手术类型">
          <el-select v-model="editingPlanItem.surgeryCategory" filterable allow-create placeholder="选择或输入分类">
            <el-option v-for="category in categoryOptions.filter((item) => item !== 'ALL')" :key="category"
              :label="category" :value="category" />
          </el-select>
        </el-form-item>
        <el-form-item label="图片 / 视频">
          <div class="upload-row">
            <el-input v-model="editingPlanItem.mediaUrl" clearable placeholder="上传后自动回填媒体地址">
              <template #prepend>
                <el-icon>
                  <Picture v-if="editingPlanItem.mediaType !== 'VIDEO'" />
                  <VideoCamera v-else />
                </el-icon>
              </template>
            </el-input>
            <el-upload accept="image/*,video/*" :show-file-list="false" :http-request="handlePlanUpload">
              <el-button :loading="uploading" :icon="Upload">上传媒体</el-button>
            </el-upload>
          </div>
        </el-form-item>
        <div class="form-grid-3">
          <el-form-item label="组数">
            <el-input-number v-model="editingPlanItem.targetSets" :min="1" :max="20" controls-position="right" />
          </el-form-item>
          <el-form-item label="训练方式">
            <el-radio-group v-model="editingPlanItem.mode" @change="handlePlanModeChange">
              <el-radio-button label="REPS">按次数</el-radio-button>
              <el-radio-button label="TIMER">按时长</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="editingPlanItem.mode === 'REPS'" label="次数">
            <el-input-number v-model="editingPlanItem.targetReps" :min="1" :max="999" controls-position="right" />
          </el-form-item>
          <template v-else>
            <el-form-item label="计时数值">
              <el-input-number v-model="editingPlanItem.targetDurationSec" :min="1" :max="9999"
                controls-position="right" />
            </el-form-item>
            <el-form-item label="单位">
              <el-select v-model="editingPlanItem.durationUnit">
                <el-option v-for="unit in DURATION_UNIT_OPTIONS" :key="unit" :label="unit" :value="unit" />
              </el-select>
            </el-form-item>
          </template>
        </div>
        <el-form-item label="备注 / 训练说明">
          <el-input v-model="editingPlanItem.notes" type="textarea" :rows="4" maxlength="300" show-word-limit
            resize="none" placeholder="请输入训练说明、注意事项" />
        </el-form-item>
        <el-alert type="info" :closable="false" show-icon title="修改后的数据仅影响当前患者方案，不会修改训练库原始模板。" />
      </el-form>
      <template #footer>
        <el-button @click="planDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitPlanDialog">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="evalDialogVisible" :title="evalDialogIsCreate ? '新增自评项目' : '编辑自评项目'" width="620px"
      append-to-body destroy-on-close class="eval-option-dialog">
      <el-form label-position="top">
        <el-form-item label="自评名称" required>
          <el-input v-model="editingEvalField.name" maxlength="40" show-word-limit placeholder="请输入自评名称" />
        </el-form-item>
        <el-form-item label="评估提示语">
          <el-input v-model="editingEvalField.prompt" type="textarea" :rows="3" maxlength="200" show-word-limit
            resize="none" />
        </el-form-item>
        <div class="form-grid-2">
          <el-form-item label="自评类型">
            <el-select v-model="editingEvalField.evalType" @change="handleEvalTypeChange">
              <el-option v-for="option in EVAL_TYPE_OPTIONS.filter((item) => item.value !== 'ALL')" :key="option.value"
                :label="option.label" :value="option.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="是否必填">
            <el-switch size="small" v-model="editingEvalField.required" inline-prompt />
          </el-form-item>
        </div>
        <div v-if="editingEvalField.evalType === 'NUMERIC'" class="form-grid-2">
          <el-form-item label="最小值">
            <el-input-number v-model="editingEvalField.minValue" controls-position="right" />
          </el-form-item>
          <el-form-item label="最大值">
            <el-input-number v-model="editingEvalField.maxValue" controls-position="right" />
          </el-form-item>
        </div>
        <el-form-item v-if="['SINGLE', 'MULTIPLE'].includes(editingEvalField.evalType)" label="选项列表">
          <div class="eval-option-editor">
            <div class="eval-option-tags">
              <el-tag size="small" v-for="(option, index) in editingEvalField.options" :key="`${option.value}-${index}`"
                class="eval-option-tag" closable disable-transitions @close="removeEvalOption(index)">
                {{ option.label }}
              </el-tag>
              <span v-if="!editingEvalField.options?.length" class="eval-option-empty">暂无选项，请先添加</span>
            </div>
            <div class="eval-option-input-row">
              <el-input v-model="evalOptionInput" clearable placeholder="输入选项" @keyup.enter="addEvalOption" />
              <el-button @click="addEvalOption">添加</el-button>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="evalDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitEvalDialog">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="previewVisible" title="自评预览（小程序端效果）" width="430px" append-to-body destroy-on-close>
      <div class="phone-preview">
        <el-empty v-if="!enabledEvalFields.length" description="暂无已启用的自评项目" :image-size="90" />
        <div v-else class="preview-form">
          <div v-for="(field, index) in enabledEvalFields" :key="field.localId" class="preview-card">
            <div class="preview-card-head">
              <span class="preview-index">{{ index + 1 }}.</span>
              <span class="preview-name">{{ field.name }}</span>
              <span v-if="field.required" class="preview-required">必填</span>
            </div>
            <p v-if="field.prompt" class="preview-prompt">{{ field.prompt }}</p>

            <!-- 数字评分：滑块 + 分值气泡 + 端点/异常阈值 -->
            <div v-if="field.evalType === 'NUMERIC'" class="preview-slider-block">
              <div class="preview-slider-top">
                <span class="preview-endpoint">{{ evalEndLabels(field).left || '无痛' }}</span>
                <span class="preview-score-bubble">{{ previewForm[field.localId] ?? evalMinValue(field) }} 分</span>
                <span class="preview-endpoint preview-endpoint-right">{{ evalEndLabels(field).right || '剧痛' }}</span>
              </div>
              <el-slider v-model="previewForm[field.localId]" :min="evalMinValue(field)" :max="evalMaxValue(field)"
                :step="1" class="preview-slider" />
              <div v-if="evalThreshold(field) !== null" class="preview-threshold">
                异常预警阈值：≥ {{ evalThreshold(field) }} 分
              </div>
            </div>

            <!-- 单选 / 多选 / 是否：分段按钮 -->
            <div v-else-if="['SINGLE', 'MULTIPLE', 'YESNO'].includes(field.evalType)" class="preview-options">
              <el-button v-for="option in previewOptions(field)" :key="option.value" type="button"
                class="preview-option" :class="{ 'is-active': isPreviewActive(field, option.value) }"
                @click="selectPreview(field, option.value)">
                {{ option.label }}
              </el-button>
            </div>

            <!-- 文本补充：输入框 -->
            <el-input v-else v-model="previewForm[field.localId]" type="textarea" :rows="2" resize="none"
              placeholder="请输入" class="preview-textarea" />
          </div>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<style scoped>
.exercise-panel {
  --exercise-primary: #4f46e5;
  --exercise-primary-light: #eef2ff;
  --exercise-border: #e5e7eb;
  --exercise-text: #1f2937;
  --exercise-muted: #8a94a6;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 100%;
  color: var(--exercise-text);
}

.weekly-card {

  min-height: 190px;
  padding: 22px 24px;
  background: #fff;
  border: 1px solid #edf0f5;
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.04);
}

.weekly-main {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
}

.section-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.section-heading h2,
.card-header h3 {
  margin: 0;
  font-size: 15px;
  line-height: 1.35;
  font-weight: normal;
  color: #111827;
}

.section-heading p,
.card-header p {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--exercise-muted);
}



.trend-chart {
  width: 100%;
  min-width: 0;
  height: 150px;
}

.two-column-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  gap: 16px;
  align-items: stretch;
}

.config-card {
  border: 1px solid #e7eaf0;
  border-radius: 10px;
  overflow: hidden;
}

.card-header {
  /* display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px; */
}

.header-actions {
  display: flex;
  /* gap: 8px; */
  align-items: flex-end;
  /* flex-direction: column; */
  flex-wrap: wrap;
}

.loop-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  margin-bottom: 14px;
  background: linear-gradient(135deg, #f8faff 0%, #f5f3ff 100%);
  border: 1px solid #e0e7ff;
  border-radius: 5px;
}

.loop-row strong {
  display: block;
  font-size: 13px;
  color: #1f2937;
}

.loop-row span {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: var(--exercise-muted);
}

.toolbar-grid,
.library-filters {
  /* display: grid;
  grid-template-columns: minmax(150px, 1.2fr) 120px auto auto auto;
  gap: 8px; */
  align-items: center;
  margin-bottom: 14px;
}

.toolbar-grid .flex-between {
  gap: 15px
}

.library-filters {
  grid-template-columns: 1fr 150px;
}

.drop-zone {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 360px;
  max-height: 620px;
  padding: 4px;
  overflow-y: auto;
  border-radius: 10px;
  transition: background 0.2s ease, box-shadow 0.2s ease;
}

.action-card,
.eval-card {
  padding: 13px 14px;
  background: #fff;
  border: 1px solid var(--exercise-border);
  border-radius: 5px;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.action-card:hover,
.eval-card:hover,
.template-card:hover {
  border-color: #c7d2fe;
  box-shadow: 0 8px 20px rgba(17, 24, 39, 0.06);
}

.action-card,
.eval-card,
.template-card {
  cursor: grab;
}

.action-card.sortable-chosen,
.eval-card.sortable-chosen,
.template-card.sortable-chosen,
.sortable-drag {
  cursor: grabbing;
}

.sortable-ghost {
  opacity: 0.55;
  background: #eef2ff !important;
  border-color: #a5b4fc !important;
  box-shadow: inset 0 0 0 1px #c7d2fe;
}

.sortable-chosen {
  border-color: #c7d2fe;
  box-shadow: 0 8px 20px rgba(17, 24, 39, 0.08);
}

.sortable-drag {
  opacity: 0.92;
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.18);
}

.action-card-top,
.eval-card-main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.drag-handle {
  flex: 0 0 auto;
  color: #a3aab8;
  font-size: 17px;
}

.order-no {
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--exercise-primary-light);
  color: var(--exercise-primary);
  font-size: 12px;
  font-weight: 700;
}

.action-card-top h4,
.eval-title-line h4,
.template-title h4 {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: #111827;
}

.action-card-top h4 {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.action-card-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0 0 34px;
}

.action-card-body p,
.template-main p,
.eval-prompt {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--exercise-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.dosage {
  display: inline-flex;
  align-items: center;
  padding: 3px 8px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #475569;
  font-size: 12px;
  font-weight: 600;
}

.card-actions,
.save-bar {
  display: flex;
  align-items: center;
  gap: 8px;
}

.card-actions {
  flex: 0 0 auto;
  justify-content: flex-end;
}

.save-bar {
  justify-content: space-between;
  padding-top: 14px;
  margin-top: 14px;
  border-top: 1px solid #edf0f5;
}

.template-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 420px;
  max-height: 720px;
  overflow-y: auto;
  padding-right: 2px;
}

.library-pagination {
  display: flex;
  justify-content: center;
  padding-top: 4px;
}

.template-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 13px;
  background: #fff;
  border: 1px solid var(--exercise-border);
  border-radius: 10px;
}

.template-icon {
  flex: 0 0 42px;
  width: 42px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  font-size: 20px;
}

.template-icon.video {
  color: #e11d48;
  background: #fff1f2;
}

.template-icon.image {
  color: #d97706;
  background: #fffbeb;
}

.template-icon.none {
  color: #64748b;
  background: #f1f5f9;
}

.template-main {
  flex: 1;
  min-width: 0;
}

.template-title,
.eval-title-line,
.tag-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.template-title h4 {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.template-main span {
  display: inline-block;
  margin-top: 8px;
  font-size: 12px;
  color: var(--exercise-primary);
  font-weight: 600;
}

.eval-card {
  cursor: grab;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.eval-title-line {
  flex: 1;
  justify-content: flex-start;
  gap: 15px;
}

.required-star {
  color: #ef4444;
  margin-right: 2px;
  font-style: normal;
}

.eval-prompt {
  margin-left: 34px;
}

.eval-card .card-actions {
  margin-top: 8px;
  padding-left: 34px;
}

.eval-template-card {
  align-items: center;
}

.upload-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  width: 100%;
}

.form-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.form-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.phone-preview {
  padding: 12px;
  background: #f8fafc;
  border-radius: 10px;
  border: 1px solid #e2e8f0;
}

.preview-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.preview-card {
  padding: 16px;
  background: #f5f7fb;
  border-radius: 14px;
}

.preview-card-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.preview-index {
  font-size: 14px;
  font-weight: 400;
  color: #1f2937;
}

.preview-name {
  font-size: 14px;
  font-weight: 400;
  color: #1f2937;
}

.preview-required {
  font-size: 14px;
  font-weight: 600;
  color: #ef4444;
}

.preview-prompt {
  margin: 8px 0 12px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--exercise-muted);
}

/* 数字评分：滑块 + 分值气泡 */
.preview-slider-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}

.preview-endpoint {
  font-size: 14px;
  color: #94a3b8;
}

.preview-endpoint-right {
  color: #ef4444;
}

.preview-score-bubble {
  padding: 4px 16px;
  border: 1px solid var(--exercise-primary);
  border-radius: 999px;
  font-size: 15px;
  font-weight: 700;
  color: var(--exercise-primary);
  background: #fff;
}

.preview-slider {
  margin: 6px 4px 0;
}

.preview-threshold {
  margin-top: 10px;
  text-align: right;
  font-size: 13px;
  color: #94a3b8;
}

/* 单选 / 多选 / 是否 分段按钮 */
.preview-options {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 10px;
}

.preview-option {
  /* padding: 12px 8px;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #fff;
  font-size: 15px;
  font-weight: 600;
  color: #334155;
  cursor: pointer;
  transition: all 0.15s ease; */
}

/* .preview-option.is-active {
  border-color: var(--exercise-primary);
  background: var(--exercise-primary-light);
  color: var(--exercise-primary);
} */

.preview-textarea :deep(.el-textarea__inner) {
  border-radius: 12px;
}

.eval-option-editor {
  width: 100%;
}

.eval-option-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  min-height: 38px;
  margin-bottom: 12px;
}

.eval-option-tag {
  /* min-height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 15px;
  font-weight: 600; */
}

.eval-option-empty {
  font-size: 13px;
  color: var(--exercise-muted);
}

.eval-option-input-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 88px;
  gap: 12px;
}

:global(.exercise-panel .el-card__body) {
  padding: 18px;
}

:global(.exercise-panel .el-card__header) {
  padding: 16px 18px;
  border-bottom: 1px solid #edf0f5;
}

:global(.exercise-panel .el-tabs__header) {
  margin-bottom: 16px;
}

:global(.exercise-panel .el-tabs__item) {
  height: 40px;
  font-size: 15px;
  font-weight: 600;
}

:global(.exercise-panel .el-tabs__active-bar) {
  height: 3px;
  border-radius: 999px;
  background: var(--exercise-primary);
}

:global(.exercise-panel .el-input__wrapper),
:global(.exercise-panel .el-select__wrapper) {
  min-height: 34px;
  border-radius: 5px;
  font-size: 12px;
  box-shadow: 0 0 0 1px #dce2ec inset;
}

:global(.exercise-panel .el-button) {
  border-radius: 10px;
}

:global(.exercise-panel .el-button--primary) {
  --el-button-bg-color: var(--exercise-primary);
  --el-button-border-color: var(--exercise-primary);
  --el-button-hover-bg-color: #4338ca;
  --el-button-hover-border-color: #4338ca;
  --el-button-active-bg-color: #3730a3;
  --el-button-active-border-color: #3730a3;
}

:global(.exercise-panel .el-tag) {
  border-radius: 999px;
}

:global(.exercise-panel .el-dialog) {
  border-radius: 10px;
}

:global(.exercise-panel .el-dialog__body) {
  padding-top: 12px;
}


.weekly-number strong {
  font-size: 40px;
  line-height: 1;
  font-weight: 800;
  color: #fe9a00;
  letter-spacing: -1px;
}

.weekly-number strong span {
  margin-left: 2px;
  font-size: 24px;
}

.weekly-number em {
  font-style: normal;
  font-size: 12px;
  color: #64748b;
}

.weekly-number {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 10px;
  width: 100px;
  height: 100px;

}

.week-wrapper {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  gap: 24px;
  align-items: center
}

@media (max-width: 900px) {
  .two-column-layout {
    grid-template-columns: 1fr;
  }


  .trend-chart {
    height: 190px;
  }
}

@media (max-width: 760px) {

  .toolbar-grid,
  .library-filters,
  .form-grid-3,
  .form-grid-2,
  .upload-row {
    grid-template-columns: 1fr;
  }

  .action-card-body,
  .eval-card .card-actions {
    padding-left: 0;
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
