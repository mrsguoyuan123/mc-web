<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  CircleClose,
  DataAnalysis,
  Delete,
  Edit,
  Files,
  MagicStick,
  Picture,
  Plus,
  Refresh,
  Search,
  TrendCharts,
  UploadFilled,
  View,
  Warning
} from '@element-plus/icons-vue'
import {
  createExamCategoryByPatientId,
  createExamIndicatorByPatientId,
  createExamReportByPatientId,
  deleteExamCategoryById,
  deleteExamIndicatorById,
  deleteExamReportById,
  generateExamAiSummaryByPatientId,
  getExamAiSummaryByPatientId,
  getExamCategoriesByPatientId,
  getExamIndicatorPageByPatientId,
  getExamReportPageByPatientId,
  runExamReportOcrById,
  updateExamAiSummaryByPatientId,
  updateExamCategoryById,
  updateExamIndicatorById,
  uploadFile
} from '@/api/index.js'
import { displayText, formatTime, resolveFileUrl, toPage } from '@/utils/index.js'
import * as echarts from 'echarts'

const props = defineProps({
  patientId: { type: [String, Number], default: '' }
})

/* -------------------------------------------------------------------------- */
/*  常量与枚举                                                                 */
/* -------------------------------------------------------------------------- */
const PAGE_SIZE = 20
const TREND_PAGE_SIZE = 100
const MAX_FILE_SIZE = 20 * 1024 * 1024
const ALLOWED_EXTS = ['pdf', 'jpg', 'jpeg', 'png']
const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp']

const OCR_STATUS_META = {
  PENDING: { label: '待识别', type: 'info' },
  PROCESSING: { label: '识别中', type: 'warning' },
  SUCCESS: { label: '识别成功', type: 'success' },
  FAILED: { label: '识别失败', type: 'danger' }
}

const SOURCE_TEXT = {
  OCR: 'OCR 识别',
  MANUAL: '人工录入'
}

/* -------------------------------------------------------------------------- */
/*  响应式状态                                                                 */
/* -------------------------------------------------------------------------- */
const categoryLoading = ref(false)
const sectionLoading = ref(false)
const uploading = ref(false)
const ocrLoadingId = ref('')
const reportDeletingId = ref('')

const categories = ref([])
const activeCategoryId = ref('')

const reports = ref([])
const reportsTotal = ref(0)
const reportsPage = ref(1)

const indicators = ref([])
const indicatorsTotal = ref(0)
const indicatorsPage = ref(1)
const keyword = ref('')

// 趋势图与异常徽标取分类下较全量的指标（服务端单页上限 100）
const allIndicators = ref([])

const aiSummary = ref(null)
const aiEditing = ref(false)
const aiDraft = ref('')
const aiSaving = ref(false)
const aiGenerating = ref(false)

const fileInput = ref(null)

// 新增/编辑分类弹窗
const categoryDialogVisible = ref(false)
const categoryDialogIsCreate = ref(true)
const categorySaving = ref(false)
const categoryFormRef = ref()
const categoryForm = reactive({ id: '', name: '' })
const categoryRules = {
  name: [{ required: true, message: '请输入分类名称', trigger: 'blur' }]
}

// 新增/编辑指标弹窗
const indicatorDialogVisible = ref(false)
const indicatorDialogIsCreate = ref(true)
const indicatorSaving = ref(false)
const indicatorFormRef = ref()
const indicatorForm = reactive(createDefaultIndicatorForm())
const indicatorRules = {
  name: [{ required: true, message: '请输入指标名称', trigger: 'blur' }],
  result: [{ required: true, message: '请输入检查结果', trigger: 'blur' }]
}

// 停用指标弹窗
const stopDialogVisible = ref(false)
const stopLoading = ref(false)
const stopTarget = ref(null)

// 删除报告弹窗
const deleteDialogVisible = ref(false)
const deleteTarget = ref(null)
const cascadeChecked = ref(true)

// 文件预览
const viewerVisible = ref(false)
const previewUrl = ref('')
const pdfVisible = ref(false)
const previewName = ref('')

// ECharts 实例管理
const chartMap = new Map()
let resizeHandlerBound = false

// OCR 轮询定时器句柄
let pollTimer = null

/* -------------------------------------------------------------------------- */
/*  计算属性                                                                   */
/* -------------------------------------------------------------------------- */
const activeCategory = computed(
  () => categories.value.find((item) => item.id === activeCategoryId.value) || null
)

const abnormalCount = computed(
  () => allIndicators.value.filter((item) => Number(item.isAbnormal) === 1 && Number(item.enabled) !== 0).length
)

const filteredIndicators = computed(() => {
  const word = keyword.value.trim().toLowerCase()
  if (!word) return indicators.value
  return indicators.value.filter((item) => String(item.name || '').toLowerCase().includes(word))
})

const hasActiveCategory = computed(() => !!activeCategoryId.value)

const aiDisplayText = computed(() => aiSummary.value?.editedText || aiSummary.value?.originalText || '')

const aiModified = computed(
  () => Number(aiSummary.value?.isManuallyEdited) === 1 && !!aiSummary.value?.editedAt
)

// 趋势图按指标名称分组，仅保留可量化为数字的结果
const trendGroups = computed(() => {
  const groupMap = new Map()
  allIndicators.value.forEach((item) => {
    const value = Number(item.result)
    if (!Number.isFinite(value)) return
    if (!groupMap.has(item.name)) groupMap.set(item.name, [])
    groupMap.get(item.name).push(item)
  })

  return Array.from(groupMap.entries())
    .map(([name, list]) => {
      const sorted = [...list].sort((a, b) => examTimeValue(a.examTime) - examTimeValue(b.examTime))
      const reference = [...list].reverse().find((item) => item.referenceRange)?.referenceRange || ''
      const unit = [...list].reverse().find((item) => item.unit)?.unit || ''
      return { name, list: sorted, referenceRange: reference, unit }
    })
    .filter((group) => group.list.length)
})

/* -------------------------------------------------------------------------- */
/*  通用工具                                                                   */
/* -------------------------------------------------------------------------- */
function createDefaultIndicatorForm() {
  return {
    id: '',
    name: '',
    result: '',
    unit: '',
    referenceRange: '',
    examTime: todayText(),
    isAbnormal: 0
  }
}

function asId(value) {
  return value === undefined || value === null || value === '' ? '' : String(value)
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

function todayText() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function getExt(fileName) {
  return String(fileName || '').split('.').pop().toLowerCase()
}

function formatSize(bytes) {
  const size = Number(bytes)
  if (!Number.isFinite(size) || size <= 0) return '-'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function fileTypeOf(fileName) {
  return getExt(fileName) === 'pdf' ? 'PDF' : IMAGE_EXTS.includes(getExt(fileName)) ? '图片' : '文件'
}

function isImage(fileName) {
  return IMAGE_EXTS.includes(getExt(fileName))
}

function isPdf(fileName) {
  return getExt(fileName) === 'pdf'
}

function ocrMeta(status) {
  return OCR_STATUS_META[String(status || '').toUpperCase()] || { label: displayText(status), type: 'info' }
}

function sourceText(source) {
  return SOURCE_TEXT[String(source || '').toUpperCase()] || ''
}

function examTimeValue(value) {
  if (!value) return 0
  const time = new Date(String(value).replace(' ', 'T')).getTime()
  return Number.isFinite(time) ? time : 0
}

function monthDay(value) {
  const part = String(value || '').slice(0, 10)
  const segments = part.split('-')
  return segments.length === 3 ? `${segments[1]}-${segments[2]}` : part || '-'
}

// 解析参考范围，支持 0-5 / 0~5 / 3.9～6.1 / <5 / >10 等写法
function parseReferenceRange(text) {
  const result = { min: null, max: null }
  if (!text) return result
  const str = String(text)
  const pair = str.match(/(-?\d+(?:\.\d+)?)\s*(?:-|~|～|至|到)\s*(-?\d+(?:\.\d+)?)/)
  if (pair) {
    result.min = Number(pair[1])
    result.max = Number(pair[2])
    return result
  }
  const lower = str.match(/≥?\s*>\s*=?\s*(-?\d+(?:\.\d+)?)/)
  const upper = str.match(/≤?\s*<\s*=?\s*(-?\d+(?:\.\d+)?)/)
  if (lower) result.min = Number(lower[1])
  if (upper) result.max = Number(upper[1])
  return result
}

function showError(error, fallback) {
  ElMessage.error(error?.message || fallback)
}


/* -------------------------------------------------------------------------- */
/*  数据归一化（雪花 ID 一律字符串化）                                         */
/* -------------------------------------------------------------------------- */
function normalizeCategory(item, index) {
  return {
    ...item,
    id: asId(item.id) || `local-category-${index}`,
    patientId: asId(item.patientId),
    name: item.name || item.categoryName || `检查分类 ${index + 1}`,
    isDefault: Number(item.isDefault) === 1,
    enabled: item.enabled === undefined ? 1 : Number(item.enabled),
    sortNo: Number(item.sortNo ?? index) || 0
  }
}

function normalizeReport(item, index) {
  return {
    ...item,
    id: asId(item.id) || `local-report-${index}`,
    categoryId: asId(item.categoryId),
    patientId: asId(item.patientId),
    reportId: asId(item.reportId),
    fileName: item.fileName || item.name || '未命名报告',
    fileType: item.fileType || fileTypeOf(item.fileName),
    fileSize: item.fileSize,
    url: item.url || item.fileUrl || '',
    uploadTime: item.uploadTime || item.createTime || item.updateTime || '',
    ocrStatus: String(item.ocrStatus || 'PENDING').toUpperCase(),
    ocrError: item.ocrError || ''
  }
}

function normalizeIndicator(item, index) {
  return {
    ...item,
    id: asId(item.id) || `local-indicator-${index}`,
    categoryId: asId(item.categoryId),
    reportId: asId(item.reportId),
    patientId: asId(item.patientId),
    name: item.name || item.indicatorName || '未命名指标',
    result: item.result === undefined || item.result === null ? '' : String(item.result),
    unit: item.unit || '',
    referenceRange: item.referenceRange || item.range || '',
    isAbnormal: Number(item.isAbnormal) === 1 ? 1 : 0,
    examTime: item.examTime ? String(item.examTime).slice(0, 10) : '',
    source: item.source || '',
    enabled: item.enabled === undefined ? 1 : Number(item.enabled)
  }
}

function normalizeAiSummary(data) {
  if (!data || typeof data !== 'object') return null
  return {
    ...data,
    id: asId(data.id),
    categoryId: asId(data.categoryId),
    patientId: asId(data.patientId),
    editedBy: asId(data.editedBy),
    originalText: data.originalText || '',
    editedText: data.editedText || '',
    isManuallyEdited: Number(data.isManuallyEdited) === 1 ? 1 : 0,
    editedAt: data.editedAt || '',
    generatedAt: data.generatedAt || ''
  }
}

/* -------------------------------------------------------------------------- */
/*  数据加载                                                                   */
/* -------------------------------------------------------------------------- */
async function fetchCategories() {
  const data = await getExamCategoriesByPatientId(String(props.patientId))
  const list = toArray(data).map(normalizeCategory)
  categories.value = list
    .slice()
    .sort((a, b) => a.sortNo - b.sortNo || String(a.name).localeCompare(String(b.name)))
}

async function fetchReports() {
  const data = await getExamReportPageByPatientId(String(props.patientId), {
    categoryId: String(activeCategoryId.value),
    page: reportsPage.value,
    pageSize: PAGE_SIZE
  })
  const page = toPage(data)
  reports.value = page.list.map(normalizeReport)
  reportsTotal.value = page.total
}

async function fetchIndicators() {
  const data = await getExamIndicatorPageByPatientId(String(props.patientId), {
    categoryId: String(activeCategoryId.value),
    page: indicatorsPage.value,
    pageSize: PAGE_SIZE
  })
  const page = toPage(data)
  indicators.value = page.list.map(normalizeIndicator)
  indicatorsTotal.value = page.total
}

async function fetchAllIndicators() {
  const data = await getExamIndicatorPageByPatientId(String(props.patientId), {
    categoryId: String(activeCategoryId.value),
    page: 1,
    pageSize: TREND_PAGE_SIZE
  })
  allIndicators.value = toArray(data).map(normalizeIndicator)
}

async function fetchAiSummary() {
  const data = await getExamAiSummaryByPatientId(String(props.patientId), {
    categoryId: String(activeCategoryId.value)
  })
  aiSummary.value = normalizeAiSummary(data)
  aiEditing.value = false
  aiDraft.value = aiSummary.value ? aiDisplayText.value : ''
}

function resetCategoryData() {
  reports.value = []
  reportsTotal.value = 0
  reportsPage.value = 1
  indicators.value = []
  indicatorsTotal.value = 0
  indicatorsPage.value = 1
  keyword.value = ''
  allIndicators.value = []
  aiSummary.value = null
  aiEditing.value = false
  aiDraft.value = ''
  disposeTrendCharts()
}

async function loadCategoryData() {
  if (!activeCategoryId.value) {
    resetCategoryData()
    return
  }
  sectionLoading.value = true
  const results = await Promise.allSettled([
    fetchReports(),
    fetchIndicators(),
    fetchAllIndicators(),
    fetchAiSummary()
  ])
  if (results[0].status === 'rejected') {
    reports.value = []
    showError(results[0].reason, '检查报告列表加载失败')
  }
  if (results[1].status === 'rejected') {
    indicators.value = []
    showError(results[1].reason, '检查指标加载失败')
  }
  if (results[2].status === 'rejected') {
    allIndicators.value = []
    showError(results[2].reason, '指标趋势数据加载失败')
  }
  if (results[3].status === 'rejected') {
    aiSummary.value = null
    showError(results[3].reason, 'AI 识别总结加载失败')
  }
  sectionLoading.value = false
  await nextTick()
  renderTrendCharts()
}

async function loadCategories(preferId = '') {
  if (!props.patientId) {
    categories.value = []
    activeCategoryId.value = ''
    return
  }
  categoryLoading.value = true
  try {
    await fetchCategories()
    const candidate = categories.value.find((item) => item.id === String(preferId))
    activeCategoryId.value = candidate?.id || categories.value[0]?.id || ''
    await loadCategoryData()
  } catch (error) {
    categories.value = []
    activeCategoryId.value = ''
    resetCategoryData()
    showError(error, '检查分类加载失败')
  } finally {
    categoryLoading.value = false
  }
}

function selectCategory(item) {
  if (activeCategoryId.value === item.id) return
  activeCategoryId.value = item.id
  reportsPage.value = 1
  indicatorsPage.value = 1
  loadCategoryData()
}

async function refreshAll() {
  await loadCategories(activeCategoryId.value)
}

/* -------------------------------------------------------------------------- */
/*  检查分类                                                                   */
/* -------------------------------------------------------------------------- */
function openCreateCategory(item) {
  categoryDialogIsCreate.value = true
  categoryForm.id = ''
  categoryForm.name = ''
  categoryDialogVisible.value = true
  nextTick(() => categoryFormRef.value?.clearValidate?.())
}

function openEditCategory(item) {
  if (!item) return
  categoryDialogIsCreate.value = false
  categoryForm.id = item.id
  categoryForm.name = item.name
  categoryDialogVisible.value = true
  nextTick(() => categoryFormRef.value?.clearValidate?.())
}


async function submitCategory() {
  const valid = await categoryFormRef.value?.validate?.().catch(() => false)
  if (!valid) return
  categorySaving.value = true
  try {
    const payload = { name: categoryForm.name.trim() }
    if (categoryDialogIsCreate.value) {
      await createExamCategoryByPatientId(String(props.patientId), payload)
      ElMessage.success('检查分类已新增')
    } else {
      await updateExamCategoryById(String(props.patientId), String(categoryForm.id), payload)
      ElMessage.success('检查分类已更新')
    }
    categoryDialogVisible.value = false
    await loadCategories(categoryForm.id || activeCategoryId.value)
  } catch (error) {
    showError(error, categoryDialogIsCreate.value ? '新增分类失败' : '编辑分类失败')
  } finally {
    categorySaving.value = false
  }
}
async function removeCategory(item) {
  const target = item
  if (!target) return

  const tip = target.isDefault
    ? `默认分类“${target.name}”不可删除，将执行停用，确认继续？`
    : `确认删除分类“${target.name}”吗？删除后该分类下数据将不再展示。`
  try {
    await ElMessageBox.confirm(tip, target.isDefault ? '停用分类' : '删除分类', {
      type: 'warning',
      confirmButtonText: target.isDefault ? '确认停用' : '确认删除',
      cancelButtonText: '取消',
      appendToBody: true
    })
  } catch {
    return
  }
  try {
    await deleteExamCategoryById(String(props.patientId), String(target.id))
    ElMessage.success(target.isDefault ? '分类已停用' : '分类已删除')
    const nextId = categories.value.find(c => c.id !== target.id)?.id || ''
    await loadCategories(nextId)
  } catch (error) {
    showError(error, '分类操作失败')
  }
}


/* -------------------------------------------------------------------------- */
/*  检查报告：上传 / 查看 / 重新识别 / 删除                                     */
/* -------------------------------------------------------------------------- */
function triggerUpload() {
  if (!activeCategoryId.value) {
    ElMessage.warning('请先选择检查分类')
    return
  }
  fileInput.value?.click()
}

function onFileChange(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  const ext = getExt(file.name)
  if (!ALLOWED_EXTS.includes(ext)) {
    ElMessage.error('仅支持 PDF、JPG、PNG 格式')
    return
  }
  if (file.size > MAX_FILE_SIZE) {
    ElMessage.error('文件不能超过 20MB')
    return
  }
  submitUpload(file)
}

// 两步上传：先传文件本体拿 url，再登记报告元数据
async function submitUpload(file) {
  if (uploading.value) return
  uploading.value = true
  try {
    const url = await uploadFile(file, 'medical')
    const reportRes = await createExamReportByPatientId(String(props.patientId), {
      categoryId: String(activeCategoryId.value),
      fileName: file.name,
      fileType: getExt(file.name).toUpperCase(),
      fileSize: file.size,
      url
    })
    ElMessage.success('报告已上传，系统将自动识别')

    // 拿到新报告 id，开始轮询
    const newReportId = asId(reportRes?.id)
    if (newReportId) {
      ocrLoadingId.value = newReportId
      pollOcrStatus(newReportId)
    }

    reportsPage.value = 1
    await Promise.allSettled([fetchReports(), fetchAllIndicators()])
    await nextTick()
    renderTrendCharts()
  } catch (error) {
    showError(error, '报告上传失败')
  } finally {
    uploading.value = false
  }
}

async function pollOcrStatus(reportId) {
  const maxTimes = 20
  let count = 0
  const loop = async () => {
    count++
    try {
      await fetchReports()
      const target = reports.value.find(r => r.id === reportId)
      const shouldStop = !target ||
        !['PENDING', 'PROCESSING'].includes(target.ocrStatus) ||
        count >= maxTimes

      if (shouldStop) {
        ocrLoadingId.value = ''
        pollTimer = null
        await Promise.allSettled([fetchIndicators(), fetchAllIndicators()])
        await nextTick()
        renderTrendCharts()
        return
      }
      pollTimer = setTimeout(loop, 1500)
    } catch (err) {
      console.error('轮询OCR状态异常：', err)
      ocrLoadingId.value = ''
      pollTimer = null
    }
  }
  loop()
}

function viewReport(item) {
  if (!item.url) {
    ElMessage.warning('文件地址缺失，无法查看原件')
    return
  }
  previewName.value = item.fileName || '报告原件'
  previewUrl.value = resolveFileUrl(item.url)
  if (isImage(item.fileName)) {
    viewerVisible.value = true
  } else if (isPdf(item.fileName)) {
    pdfVisible.value = true
  } else {
    ElMessage.info('该格式暂不支持在线预览，将为您下载文件')
    downloadReport(item)
  }
}

function downloadReport(item) {
  if (!item.url) {
    ElMessage.warning('文件地址缺失，无法下载')
    return
  }
  const link = document.createElement('a')
  link.href = resolveFileUrl(item.url)
  link.download = item.fileName || ''
  link.target = '_blank'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

async function rerunOcr(item) {
  ocrLoadingId.value = item.id
  try {
    await runExamReportOcrById(String(props.patientId), String(item.id))
    ElMessage.success('已发起重新识别，正在自动检测识别状态')
    pollOcrStatus(item.id)
  } catch (error) {
    showError(error, '重新识别失败')
    ocrLoadingId.value = ''
  }
}

function openDeleteReport(item) {
  deleteTarget.value = item
  cascadeChecked.value = true
  deleteDialogVisible.value = true
}

async function confirmDeleteReport() {
  if (!deleteTarget.value) return
  reportDeletingId.value = deleteTarget.value.id
  try {
    await deleteExamReportById(String(props.patientId), String(deleteTarget.value.id), {
      cascade: cascadeChecked.value
    })
    ElMessage.success('报告已删除')
    deleteDialogVisible.value = false
    deleteTarget.value = null
    await Promise.allSettled([fetchReports(), fetchIndicators(), fetchAllIndicators(), fetchAiSummary()])
    await nextTick()
    renderTrendCharts()
  } catch (error) {
    showError(error, '删除报告失败')
  } finally {
    reportDeletingId.value = ''
  }
}

function onReportsPageChange(page) {
  reportsPage.value = page
  fetchReports().catch((error) => showError(error, '报告分页加载失败'))
}

/* -------------------------------------------------------------------------- */
/*  检查指标：新增 / 编辑 / 停用                                               */
/* -------------------------------------------------------------------------- */
function onIndicatorsPageChange(page) {
  indicatorsPage.value = page
  fetchIndicators().catch((error) => showError(error, '指标分页加载失败'))
}

function openCreateIndicator() {
  if (!activeCategoryId.value) {
    ElMessage.warning('请先选择检查分类')
    return
  }
  indicatorDialogIsCreate.value = true
  Object.assign(indicatorForm, createDefaultIndicatorForm())
  indicatorDialogVisible.value = true
  nextTick(() => indicatorFormRef.value?.clearValidate?.())
}

function openEditIndicator(row) {
  indicatorDialogIsCreate.value = false
  Object.assign(indicatorForm, {
    id: row.id,
    name: row.name,
    result: row.result,
    unit: row.unit,
    referenceRange: row.referenceRange,
    examTime: row.examTime || todayText(),
    isAbnormal: Number(row.isAbnormal) === 1 ? 1 : 0
  })
  indicatorDialogVisible.value = true
  nextTick(() => indicatorFormRef.value?.clearValidate?.())
}

async function submitIndicator() {
  const valid = await indicatorFormRef.value?.validate?.().catch(() => false)
  if (!valid) return
  const payload = {
    categoryId: String(activeCategoryId.value),
    name: indicatorForm.name.trim(),
    result: String(indicatorForm.result).trim(),
    unit: indicatorForm.unit?.trim() || '',
    referenceRange: indicatorForm.referenceRange?.trim() || '',
    isAbnormal: indicatorForm.isAbnormal ? 1 : 0,
    examTime: indicatorForm.examTime,
    source: indicatorDialogIsCreate.value ? 'MANUAL' : undefined,
    enabled: 1
  }
  indicatorSaving.value = true
  try {
    if (indicatorDialogIsCreate.value) {
      await createExamIndicatorByPatientId(String(props.patientId), payload)
      ElMessage.success('检查指标已新增')
    } else {
      await updateExamIndicatorById(String(props.patientId), String(indicatorForm.id), payload)
      ElMessage.success('检查指标已更新')
    }
    indicatorDialogVisible.value = false
    await Promise.allSettled([fetchIndicators(), fetchAllIndicators()])
    await nextTick()
    renderTrendCharts()
  } catch (error) {
    showError(error, indicatorDialogIsCreate.value ? '新增指标失败' : '编辑指标失败')
  } finally {
    indicatorSaving.value = false
  }
}

function openStopIndicator(row) {
  stopTarget.value = row
  stopDialogVisible.value = true
}

async function confirmStopIndicator() {
  if (!stopTarget.value) return
  stopLoading.value = true
  try {
    await deleteExamIndicatorById(String(props.patientId), String(stopTarget.value.id))
    ElMessage.success('指标已停用，历史数据已保留')
    stopDialogVisible.value = false
    stopTarget.value = null
    await Promise.allSettled([fetchIndicators(), fetchAllIndicators()])
    await nextTick()
    renderTrendCharts()
  } catch (error) {
    showError(error, '停用指标失败')
  } finally {
    stopLoading.value = false
  }
}

/* -------------------------------------------------------------------------- */
/*  AI 识别总结                                                               */
/* -------------------------------------------------------------------------- */
function startAiEdit() {
  aiDraft.value = aiDisplayText.value
  aiEditing.value = true
  nextTick(() => document.querySelector('.check-ai-editor textarea')?.focus())
}

function cancelAiEdit() {
  aiEditing.value = false
  aiDraft.value = aiDisplayText.value
}

async function saveAiSummary() {
  const text = aiDraft.value.trim()
  if (!text) {
    ElMessage.warning('请输入 AI 识别总结内容')
    return
  }
  aiSaving.value = true
  try {
    await updateExamAiSummaryByPatientId(String(props.patientId), {
      categoryId: String(activeCategoryId.value),
      editedText: text
    })
    ElMessage.success('AI 总结已保存')
    aiEditing.value = false
    await fetchAiSummary()
  } catch (error) {
    showError(error, 'AI 总结保存失败')
  } finally {
    aiSaving.value = false
  }
}

async function regenerateAiSummary() {
  aiGenerating.value = true
  try {
    const data = await generateExamAiSummaryByPatientId(String(props.patientId), {
      categoryId: String(activeCategoryId.value)
    })
    const next = normalizeAiSummary(data)
    if (next) {
      aiSummary.value = next
      aiDraft.value = next.editedText || next.originalText || ''
    }
    ElMessage.success('AI 总结已重新生成，请确认后保存')
    aiEditing.value = true
  } catch (error) {
    showError(error, 'AI 总结生成失败')
  } finally {
    aiGenerating.value = false
  }
}

/* -------------------------------------------------------------------------- */
/*  变化趋势图（ECharts，按指标名称分组）                                     */
/* -------------------------------------------------------------------------- */
function disposeTrendCharts() {
  chartMap.forEach((chart) => chart.dispose())
  chartMap.clear()
}

function renderTrendCharts() {
  disposeTrendCharts()
  trendGroups.value.forEach((group, index) => {
    const el = document.getElementById(`trend-chart-${index}`)
    if (!el) return
    const chart = echarts.init(el)
    chartMap.set(index, chart)

    const xData = group.list.map((item) => monthDay(item.examTime))
    const yData = group.list.map((item) => Number(item.result))
    const range = parseReferenceRange(group.referenceRange)
    const numericValues = [...yData]
    if (range.min !== null) numericValues.push(range.min)
    if (range.max !== null) numericValues.push(range.max)
    const minValue = Math.min(...numericValues)
    const maxValue = Math.max(...numericValues)
    const padding = minValue === maxValue ? 1 : Math.max(0.5, (maxValue - minValue) * 0.2)

    const markLineData = []
    if (range.min !== null) markLineData.push({ yAxis: range.min, name: '参考下限' })
    if (range.max !== null) markLineData.push({ yAxis: range.max, name: '参考上限' })

    chart.setOption({
      grid: { left: 44, right: 18, top: 34, bottom: 38 },
      tooltip: {
        trigger: 'axis',
        valueFormatter: (value) => `${value}${group.unit ? ` ${group.unit}` : ''}`
      },
      xAxis: {
        type: 'category',
        data: xData,
        axisLine: { lineStyle: { color: '#d8dee9' } },
        axisTick: { show: false },
        axisLabel: { color: '#8a94a6' }
      },
      yAxis: {
        type: 'value',
        min: Math.floor((minValue - padding) * 10) / 10,
        max: Math.ceil((maxValue + padding) * 10) / 10,
        axisLabel: { color: '#8a94a6' },
        splitLine: { lineStyle: { type: 'dashed', color: '#e5e7eb' } }
      },
      series: [
        {
          name: group.name,
          type: 'line',
          symbol: 'circle',
          symbolSize: 8,
          data: yData,
          itemStyle: { color: '#fff', borderColor: '#2563eb', borderWidth: 2 },
          lineStyle: { color: '#2563eb', width: 2 },
          areaStyle: { color: 'rgba(37, 99, 235, 0.08)' },
          markLine: markLineData.length
            ? {
              silent: true,
              symbol: 'none',
              label: { color: '#16a34a', formatter: '{c}', position: 'insideEndTop' },
              lineStyle: { type: 'dashed', color: '#22c55e', width: 1.5 },
              data: markLineData
            }
            : undefined
        }
      ]
    })
  })
}

function handleWindowResize() {
  chartMap.forEach((chart) => chart.resize())
}

/* -------------------------------------------------------------------------- */
/*  生命周期与侦听                                                             */
/* -------------------------------------------------------------------------- */
watch(
  () => props.patientId,
  (value, oldValue) => {
    if (value && value !== oldValue) loadCategories()
  }
)

onMounted(() => {
  loadCategories()
  window.addEventListener('resize', handleWindowResize)
  resizeHandlerBound = true
})

onBeforeUnmount(() => {
  if (pollTimer) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
  if (resizeHandlerBound) window.removeEventListener('resize', handleWindowResize)
  disposeTrendCharts()
})
</script>


<template>
  <div v-loading="categoryLoading || sectionLoading" class="check-report-panel">
    <div class="check-layout">
      <!-- 左侧检查分类菜单 -->
      <aside class="category-sidebar">
        <div class="sidebar-head">
          <h3>
            <el-icon>
              <Files />
            </el-icon>
            检查分类
          </h3>
          <el-button type="primary" circle :icon="Plus" title="新增分类" @click="openCreateCategory" />
        </div>

        <el-empty v-if="!categories.length" description="暂无检查分类" :image-size="70" class="sidebar-empty" />

        <ul v-else class="category-list">
          <li v-for="item in categories" :key="item.id" class="category-li">
            <button type="button" class="category-item"
              :class="{ active: item.id === activeCategoryId, disabled: Number(item.enabled) === 0 }"
              @click="selectCategory(item)">
              <span class="category-name">{{ item.name }}</span>

              <!-- 操作按钮：hover 才显示 -->
              <div class="category-action">
                <el-button text size="small" :icon="Edit" @click="openEditCategory(item)"></el-button>
                <el-button text size="small" :icon="Delete" @click="removeCategory(item)"></el-button>
              </div>

              <!-- 标签：常态显示，hover 隐藏 -->
              <span class="category-tag">
                <el-tag v-if="item.isDefault" size="small" type="info" effect="plain">默认</el-tag>
                <el-tag v-else-if="Number(item.enabled) === 0" size="small" type="warning" effect="plain">停用</el-tag>
              </span>
            </button>
          </li>
        </ul>



      </aside>

      <!-- 右侧主内容区 -->
      <main class="check-main">
        <el-empty v-if="!hasActiveCategory" description="请选择或新增检查分类" :image-size="110" class="main-empty" />

        <template v-else>
          <!-- ① 检查报告区域 -->
          <el-card class="panel-card" shadow="never">
            <template #header>
              <div class="card-header">
                <div>
                  <h3>
                    <el-icon class="title-icon">
                      <Document />
                    </el-icon>
                    检查报告
                  </h3>
                  <p>支持 PDF、JPG、PNG，单文件最大 20MB</p>
                </div>
                <div class="header-actions">
                  <el-button :icon="Refresh" :loading="sectionLoading" @click="refreshAll">刷新</el-button>
                  <el-button type="primary" :icon="UploadFilled" :loading="uploading" @click="triggerUpload">
                    上传报告
                  </el-button>
                  <input ref="fileInput" type="file" class="hidden-input" accept=".pdf,.jpg,.jpeg,.png"
                    @change="onFileChange">
                </div>
              </div>
            </template>

            <el-empty v-if="!reports.length" description="暂无检查报告" :image-size="84" />
            <div v-else class="report-grid">
              <article v-for="item in reports" :key="item.id" class="report-card">
                <div class="report-icon" :class="isPdf(item.fileName) ? 'is-pdf' : 'is-image'">
                  <el-icon>
                    <component :is="isPdf(item.fileName) ? Document : Picture" />
                  </el-icon>
                </div>
                <div class="report-info">
                  <strong class="report-name" :title="item.fileName">{{ item.fileName }}</strong>
                  <div class="report-meta">
                    <span>{{ formatTime(item.uploadTime) }}</span>
                    <el-tag size="small" :type="ocrMeta(item.ocrStatus).type" effect="light">
                      {{ ocrMeta(item.ocrStatus).label }}
                    </el-tag>
                  </div>
                  <p v-if="item.ocrStatus === 'FAILED' && item.ocrError" class="report-error">
                    {{ item.ocrError }}
                  </p>
                </div>
                <div class="report-actions">
                  <el-button size="small" :icon="View" @click="viewReport(item)"></el-button>
                  <el-button size="small" :icon="Refresh" :loading="ocrLoadingId === item.id"
                    @click="rerunOcr(item)">重新识别</el-button>
                  <el-button size="small" type="danger" :icon="Delete" :loading="reportDeletingId === item.id"
                    @click="openDeleteReport(item)"></el-button>
                </div>
              </article>
            </div>

            <div v-if="reportsTotal > PAGE_SIZE" class="pager-row">
              <el-pagination background small layout="prev, pager, next" :current-page="reportsPage"
                :page-size="PAGE_SIZE" :total="reportsTotal" @current-change="onReportsPageChange" />
            </div>
          </el-card>

          <!-- ② 检查指标表格区域 -->
          <el-card class="panel-card" shadow="never">
            <template #header>
              <div class="card-header">
                <div class="indicator-title">
                  <h3>
                    <el-icon class="title-icon">
                      <DataAnalysis />
                    </el-icon>
                    检查指标
                  </h3>
                  <el-tag type="danger" effect="dark" round>
                    {{ abnormalCount }} 项异常
                  </el-tag>
                </div>
                <div class="header-actions">
                  <el-input v-model="keyword" :prefix-icon="Search" placeholder="搜索指标名称" clearable
                    class="search-input" />
                  <el-button type="primary" :icon="Plus" @click="openCreateIndicator">新增指标</el-button>
                </div>
              </div>
            </template>

            <el-table :data="filteredIndicators" class="indicator-table" row-key="id" empty-text="暂无检查指标">
              <el-table-column prop="name" label="指标名称" min-width="140" show-overflow-tooltip>
                <template #default="{ row }">
                  <span :class="{ 'abnormal-text': row.isAbnormal === 1 }">{{ row.name }}</span>
                </template>
              </el-table-column>
              <el-table-column label="结果" min-width="110">
                <template #default="{ row }">
                  <span :class="{ 'abnormal-text': row.isAbnormal === 1 }">
                    {{ displayText(row.result) }}
                  </span>
                </template>
              </el-table-column>
              <el-table-column prop="unit" label="单位" min-width="90">
                <template #default="{ row }">{{ displayText(row.unit) }}</template>
              </el-table-column>
              <el-table-column prop="referenceRange" label="参考范围" min-width="120">
                <template #default="{ row }">{{ displayText(row.referenceRange) }}</template>
              </el-table-column>
              <el-table-column label="状态" width="100" align="center">
                <template #default="{ row }">
                  <el-tag :type="row.isAbnormal === 1 ? 'danger' : 'success'" effect="light">
                    {{ row.isAbnormal === 1 ? '异常' : '正常' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="检查时间" width="130">
                <template #default="{ row }">{{ displayText(row.examTime) }}</template>
              </el-table-column>
              <el-table-column label="来源" width="110" align="center">
                <template #default="{ row }">
                  <el-tag v-if="sourceText(row.source)" size="small" type="info" effect="plain">
                    {{ sourceText(row.source) }}
                  </el-tag>
                  <span v-else>-</span>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="150" fixed="right">
                <template #default="{ row }">
                  <div class="table-actions">
                    <el-button type="primary" link :icon="Edit" @click="openEditIndicator(row)">编辑</el-button>
                    <el-button type="warning" link :icon="CircleClose" @click="openStopIndicator(row)">停用</el-button>
                  </div>
                </template>
              </el-table-column>
            </el-table>

            <div v-if="indicatorsTotal > PAGE_SIZE" class="pager-row">
              <el-pagination background small layout="prev, pager, next" :current-page="indicatorsPage"
                :page-size="PAGE_SIZE" :total="indicatorsTotal" @current-change="onIndicatorsPageChange" />
            </div>
          </el-card>

          <!-- ③ 变化趋势区域 -->
          <el-card class="panel-card" shadow="never">
            <template #header>
              <div class="card-header">
                <div>
                  <h3>
                    <el-icon class="title-icon">
                      <TrendCharts />
                    </el-icon>
                    变化趋势
                  </h3>
                  <p>根据历史报告自动生成</p>
                </div>
              </div>
            </template>

            <el-empty v-if="!trendGroups.length" description="暂无可量化的趋势数据" :image-size="84" />
            <div v-else class="trend-grid">
              <section v-for="(group, index) in trendGroups" :key="`${group.name}-${index}`" class="trend-card">
                <div class="trend-card-head">
                  <strong>{{ group.name }}</strong>
                  <el-tag v-if="group.referenceRange" size="small" type="success" effect="plain">
                    参考 {{ group.referenceRange }}{{ group.unit ? ` ${group.unit}` : '' }}
                  </el-tag>
                </div>
                <div :id="`trend-chart-${index}`" class="trend-chart" />
              </section>
            </div>
          </el-card>

          <!-- ④ AI 识别总结区域 -->
          <el-card class="panel-card" shadow="never">
            <template #header>
              <div class="card-header">
                <div>
                  <h3>
                    <el-icon class="title-icon">
                      <MagicStick />
                    </el-icon>
                    AI 识别总结
                  </h3>
                  <p v-if="aiModified" class="modified-tip">
                    人工修改于 {{ formatTime(aiSummary.editedAt) }}
                  </p>
                </div>
                <div v-if="!aiEditing" class="header-actions">
                  <el-button :icon="Edit" @click="startAiEdit">编辑</el-button>
                  <el-button type="primary" plain :icon="Refresh" :loading="aiGenerating" @click="regenerateAiSummary">
                    重新生成
                  </el-button>
                </div>
              </div>
            </template>

            <el-empty v-if="!aiSummary && !aiEditing" description="暂无 AI 识别总结" :image-size="80" />
            <div v-else class="ai-body check-ai-editor">
              <el-input v-if="aiEditing" v-model="aiDraft" type="textarea" :rows="5" maxlength="1000" show-word-limit
                resize="none" placeholder="请输入 AI 识别总结" />
              <p v-else class="ai-text">{{ aiDisplayText || '暂无 AI 识别总结' }}</p>
              <div v-if="aiEditing" class="editor-footer">
                <el-button @click="cancelAiEdit">取消</el-button>
                <el-button type="primary" :loading="aiSaving" @click="saveAiSummary">保存总结</el-button>
              </div>
              <p class="ai-disclaimer">AI 内容仅供健康管理参考，不构成医学诊断结论</p>
            </div>
          </el-card>
        </template>
      </main>
    </div>

    <!-- 新增/编辑检查分类弹窗 -->
    <el-dialog v-model="categoryDialogVisible" :title="categoryDialogIsCreate ? '新增检查分类' : '编辑检查分类'" width="460px"
      append-to-body destroy-on-close class="check-dialog">
      <el-form ref="categoryFormRef" :model="categoryForm" :rules="categoryRules" label-position="top">
        <el-form-item label="分类名称" prop="name">
          <el-input v-model="categoryForm.name" maxlength="30" show-word-limit placeholder="请输入分类名称，如肿瘤标志物" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="categoryDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="categorySaving" @click="submitCategory">
          {{ categoryDialogIsCreate ? '确认新增' : '保存修改' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 新增/编辑检查指标弹窗 -->
    <el-dialog v-model="indicatorDialogVisible" :title="indicatorDialogIsCreate ? '新增检查指标' : '编辑检查指标'" width="720px"
      append-to-body destroy-on-close class="check-dialog indicator-dialog">
      <el-form ref="indicatorFormRef" :model="indicatorForm" :rules="indicatorRules" label-position="top">
        <div class="dialog-form-grid">
          <el-form-item label="指标名称" prop="name">
            <el-input v-model="indicatorForm.name" maxlength="50" placeholder="请输入指标名称" />
          </el-form-item>
          <el-form-item label="结果" prop="result">
            <el-input v-model="indicatorForm.result" maxlength="30" placeholder="请输入检查结果" />
          </el-form-item>
          <el-form-item label="单位">
            <el-input v-model="indicatorForm.unit" maxlength="30" placeholder="如 ng/mL" />
          </el-form-item>
          <el-form-item label="参考范围">
            <el-input v-model="indicatorForm.referenceRange" maxlength="50" placeholder="如 0-5" />
          </el-form-item>
          <el-form-item label="检查时间">
            <el-date-picker v-model="indicatorForm.examTime" type="date" value-format="YYYY-MM-DD" placeholder="请选择检查时间"
              class="full-control" />
          </el-form-item>
          <el-form-item label="是否异常">
            <el-radio-group v-model="indicatorForm.isAbnormal" class="abnormal-switch">
              <el-radio-button :value="0">正常</el-radio-button>
              <el-radio-button :value="1">异常</el-radio-button>
            </el-radio-group>
          </el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="indicatorDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="indicatorSaving" @click="submitIndicator">
          {{ indicatorDialogIsCreate ? '确认新增' : '保存修改' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 停用检查指标弹窗 -->
    <el-dialog v-model="stopDialogVisible" title="停用检查指标" width="460px" append-to-body destroy-on-close
      class="check-dialog stop-dialog">
      <div v-if="stopTarget" class="stop-content">
        <el-icon class="stop-icon">
          <Warning />
        </el-icon>
        <p>
          指标“<strong>{{ stopTarget.name }}</strong>”将被停用，历史数据保留。确认继续？
        </p>
      </div>
      <template #footer>
        <el-button @click="stopDialogVisible = false">取消</el-button>
        <el-button type="warning" :loading="stopLoading" @click="confirmStopIndicator">
          确认停用
        </el-button>
      </template>
    </el-dialog>

    <!-- 删除报告弹窗 -->
    <el-dialog v-model="deleteDialogVisible" title="确认删除报告" width="500px" append-to-body destroy-on-close
      class="check-dialog delete-dialog">
      <div v-if="deleteTarget" class="delete-content">
        <!-- <el-icon class="delete-icon"><Warning /></el-icon> -->
        <div>
          <p class="delete-warning">删除后不可恢复，请谨慎操作。</p>
          <p class="delete-file">报告文件：{{ deleteTarget.fileName }}</p>
          <el-checkbox v-model="cascadeChecked" class="cascade-check">
            同时删除该报告已识别的指标和 AI 总结
          </el-checkbox>
        </div>
      </div>
      <template #footer>
        <el-button @click="deleteDialogVisible = false">取消</el-button>
        <el-button type="danger" :loading="reportDeletingId !== ''" @click="confirmDeleteReport">
          确认删除
        </el-button>
      </template>
    </el-dialog>

    <!-- 图片预览：el-image-viewer 全屏弹层 -->
    <el-image-viewer v-if="viewerVisible" :url-list="[previewUrl]" :initial-index="0" hide-on-click-modal teleported
      @close="viewerVisible = false" />

    <!-- PDF 预览：弹窗内嵌 iframe -->
    <el-dialog v-model="pdfVisible" :title="previewName" width="80%" top="6vh" append-to-body destroy-on-close
      class="pdf-dialog">
      <iframe v-if="pdfVisible" :src="previewUrl" class="pdf-frame" title="报告原件预览"></iframe>
    </el-dialog>
  </div>
</template>

<style scoped>
.check-report-panel {
  --cr-primary: #2563eb;
  --cr-primary-light: #eff6ff;
  --cr-success: #16a34a;
  --cr-warning: #d97706;
  --cr-danger: #dc2626;
  --cr-text: #1f2937;
  --cr-muted: #7b8494;
  --cr-border: #e5e9f0;
  --cr-bg: #f6f8fb;
  color: var(--cr-text);
}

.check-layout {
  display: flex;
  align-items: stretch;
  gap: 16px;
  min-height: 100%;
}

/* ---------------- 左侧分类侧边栏 ---------------- */
.category-sidebar {
  flex: 0 0 230px;
  display: flex;
  flex-direction: column;
  padding: 16px 14px;
  background: #fff;
  border: 1px solid #e8edf4;
  border-radius: 10px;
}

.sidebar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 12px;
  border-bottom: 1px solid #edf0f5;
}

.sidebar-head h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 14px;
  font-weight: normal;
  color: #111827;
}

.sidebar-head h3 .el-icon {
  color: var(--cr-primary);
}

.sidebar-empty {
  padding: 28px 0;
}

.category-list {
  flex: 1;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
}

.category-item {
  height: 40px;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  text-align: left;
  background: #fff;
  border: 1px solid var(--cr-border);
  border-radius: 7px;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}

.category-item:hover {
  border-color: #bfdbfe;
  background: #f8fbff;
}

.category-item.active {
  background: var(--cr-primary-light);
  border-color: #60a5fa;
  box-shadow: 0 6px 16px rgba(37, 99, 235, 0.1);
}

.category-item.disabled .category-name {
  color: var(--cr-muted);
}

.category-name {
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  font-weight: normal;
  color: #334155;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-footer {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #edf0f5;
}

/* ---------------- 右侧主内容 ---------------- */
.check-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.main-empty {
  padding: 60px 0;
  background: #fff;
  border: 1px solid #e8edf4;
  border-radius: 10px;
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
  flex-wrap: wrap;
}

.card-header h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 14px;
  font-weight: normal;
  color: #111827;
}

.card-header p {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--cr-muted);
}

.title-icon {
  color: var(--cr-primary);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.indicator-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.search-input {
  width: 210px;
}

.hidden-input {
  display: none;
}

/* ---------------- 报告卡片 ---------------- */
.report-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
}

.report-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  background: #fff;
  border: 1px solid var(--cr-border);
  border-radius: 10px;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.report-card:hover {
  border-color: #bfdbfe;
  box-shadow: 0 8px 20px rgba(37, 99, 235, 0.07);
}

.report-icon {
  flex: 0 0 44px;
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  font-size: 22px;
}

.report-icon.is-pdf {
  color: #dc2626;
  background: #fef2f2;
}

.report-icon.is-image {
  color: #7c3aed;
  background: #f5f3ff;
}

.report-info {
  flex: 1;
  min-width: 0;
}

.report-name {
  display: block;
  font-size: 14px;
  color: #1f2937;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.report-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  font-size: 12px;
  color: var(--cr-muted);
}

.report-error {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--cr-danger);
  word-break: break-all;
}

.report-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 2px;
}

/* ---------------- 指标表格 ---------------- */
.indicator-table {
  width: 100%;
}

.abnormal-text {
  color: var(--cr-danger);
  font-weight: 700;
}

.table-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.pager-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

/* ---------------- 趋势图 ---------------- */
.trend-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 14px;
}

.trend-card {
  padding: 14px;
  background: var(--cr-bg);
  border: 1px solid #e8edf4;
  border-radius: 10px;
  min-width: 0;
}

.trend-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.trend-card-head strong {
  font-size: 14px;
  color: #111827;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.trend-chart {
  width: 100%;
  height: 260px;
}

/* ---------------- AI 总结 ---------------- */
.ai-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ai-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.85;
  color: #475569;
  white-space: pre-wrap;
  word-break: break-word;
  background-color: #f9fbff;
  border-radius: 5px;
  padding: 10px 15px;
}

.modified-tip {
  color: var(--cr-warning);
}

.editor-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.ai-disclaimer {
  margin: 4px 0 0;
  font-size: 12px;
  color: #98a2b3;
}

/* ---------------- 弹窗 ---------------- */
.dialog-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}

.full-control,
.indicator-dialog :deep(.el-select),
.indicator-dialog :deep(.el-date-editor) {
  width: 100%;
}

.abnormal-switch {
  width: 100%;
}

.abnormal-switch :deep(.el-radio-button) {
  width: 50%;
}

.abnormal-switch :deep(.el-radio-button__inner) {
  width: 100%;
}

.stop-content,
.delete-content {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.stop-icon,
.delete-icon {
  flex: 0 0 42px;
  width: 42px;
  height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: 22px;
  color: var(--cr-warning);
  background: #fffbeb;
}

.delete-icon {
  color: var(--cr-danger);
  background: #fef2f2;
}

.stop-content p,
.delete-content p {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: #475569;
}

.delete-warning {
  font-weight: 700;
  color: #b91c1c;
}

.delete-file {
  margin-top: 6px !important;
  word-break: break-all;
}

.cascade-check {
  margin-top: 12px;
}

.pdf-frame {
  width: 100%;
  height: 72vh;
  border: 1px solid #e5e7eb;
  border-radius: 5px;
  background: #f9fafb;
}

/* ---------------- Element Plus 穿透样式 ---------------- */
.check-report-panel :deep(.el-card__body) {
  padding: 18px;
}

.check-report-panel :deep(.el-card__header) {
  padding: 16px 18px;
  border-bottom: 1px solid #edf0f5;
}

.check-report-panel :deep(.el-button) {
  border-radius: 5px;
}

.check-report-panel :deep(.el-tag) {
  border-radius: 999px;
}

.check-report-panel :deep(.el-table th.el-table__cell) {
  background: #f8fafc;
  color: #475569;
  font-weight: 700;
}

.check-report-panel :deep(.el-dialog) {
  border-radius: 10px;
  overflow: hidden;
}

.check-report-panel :deep(.el-input__wrapper),
.check-report-panel :deep(.el-select__wrapper),
.check-report-panel :deep(.el-textarea__inner) {
  border-radius: 5px;
}

.category-li {
  width: 100%;
}

.category-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
}

.category-action {
  display: none;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
}
.category-li:hover .category-action {
  display: flex;
}


.category-action .el-button {
  padding: 5px 8px;
}

.category-action .el-button+.el-button {

  margin-left: 0;
}

.category-tag {
  display: inline-flex;
}

.category-li:hover .category-tag {
  display: none;
}

.category-li:hover .category-action {
  display: inline-flex;
}


@media (max-width: 900px) {
  .check-layout {
    flex-direction: column;
  }

  .category-sidebar {
    flex: none;
  }

  .category-list {
    flex-direction: row;
    flex-wrap: wrap;
  }

  .category-item {
    width: auto;
  }
}

@media (max-width: 760px) {

  .card-header,
  .header-actions {
    align-items: stretch;
    flex-direction: column;
  }

  .search-input {
    width: 100%;
  }

  .report-grid,
  .trend-grid,
  .dialog-form-grid {
    grid-template-columns: 1fr;
  }

  .report-card {
    align-items: flex-start;
  }
}
</style>
