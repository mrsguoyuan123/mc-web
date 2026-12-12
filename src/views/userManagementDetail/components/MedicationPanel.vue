<script setup>
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Bell,
  Calendar,
  Check,
  CircleClose,
  Clock,
  Delete,
  Edit,
  Plus,
  Refresh,
  Warning
} from '@element-plus/icons-vue'
import {
  createMedicationReminderByPatientId,
  deleteMedicationReminderById,
  getMedicationRecordsByPatientId,
  getMedicationRemindersByPatientId,
  getMedicationTodaySummaryByPatientId,
  updateMedicationRecordByLogId,
  updateMedicationReminderById,
  updateMedicationReminderPushById
} from '../../../api/index.js'
import { displayText, formatTime, safeParseJson } from '../../../utils/index.js'

const props = defineProps({
  patientId: { type: [String, Number], default: '' }
})

const loading = ref(false)
const saving = ref(false)
const actionLoadingId = ref('')
const recordLoadingKey = ref('')
const stopLoading = ref(false)

const reminders = ref([])
const records = ref([])
const todaySummary = ref(null)
const summaryLoaded = ref(false)
const dialogVisible = ref(false)
const stopDialogVisible = ref(false)
const dialogIsCreate = ref(true)
const formRef = ref()
const stopTarget = ref(null)

const FREQUENCY_OPTIONS = ['每日一次', '每日两次', '每日三次', '隔日一次', '自定义频次']
const UNIT_OPTIONS = ['片', '粒', '袋', '毫升', '毫克', '支', '贴']
const DEFAULT_TIMES = ['08:00', '12:00', '18:00', '21:00']

const RECORD_STATUS_META = {
  PENDING: { label: '待用药', type: 'primary', className: 'status-pending' },
  TAKEN: { label: '已完成', type: 'success', className: 'status-taken' },
  SKIPPED: { label: '已跳过', type: 'warning', className: 'status-skipped' },
  OVERDUE: { label: '已逾期', type: 'danger', className: 'status-overdue' }
}

const formRules = {
  drugName: [{ required: true, message: '请输入药品名称', trigger: 'blur' }],
  frequency: [{ required: true, message: '请选择用药频次', trigger: 'change' }],
  startDate: [{ required: true, message: '请选择开始日期', trigger: 'change' }],
  endDate: [{ required: true, message: '请选择结束日期', trigger: 'change' }]
}
const cardStatusClass = (record) => {
  const st = effectiveStatus(record)
  return {
    'card-taken': st === 'TAKEN',
    'card-pending': st === 'PENDING',
    'card-skipped': st === 'SKIPPED',
    'card-overdue': st === 'OVERDUE'
  }
}
const form = reactive(createDefaultForm())

function getToday() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function createDefaultForm() {
  return {
    id: '',
    drugName: '',
    spec: '',
    dosage: '',
    unit: '片',
    frequency: '每日一次',
    timesPerDay: 1,
    scheduledTimes: ['08:00'],
    startDate: getToday(),
    endDate: '',
    instructions: '',
    pushEnabled: 1,
    statusEnabled: 1
  }
}

function asId(value) {
  return value === undefined || value === null || value === '' ? '' : String(value)
}

function toFlag(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value === 'boolean') return value ? 1 : 0
  return Number(value) ? 1 : 0
}

function toArray(response) {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.list)) return response.list
  if (Array.isArray(response?.records)) return response.records
  if (Array.isArray(response?.rows)) return response.rows
  if (Array.isArray(response?.data)) return response.data
  return []
}

function getCurrentMinutes() {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

function timeToMinutes(value) {
  if (!value || typeof value !== 'string') return null
  const match = value.match(/(\d{1,2}):(\d{2})/)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

function parseTimes(value) {
  let source = value
  if (typeof value === 'string') {
    source = safeParseJson(value, null)
    if (!source) source = value.split(/[,，;；\s]+/)
  }
  if (!Array.isArray(source)) return []
  return source
    .map((item) => {
      if (item && typeof item === 'object') {
        return item.time || item.scheduledTime || item.reminderTime || item.value || ''
      }
      return item
    })
    .map((item) => String(item || '').slice(0, 5))
    .filter((item) => /^\d{2}:\d{2}$/.test(item))
}

function normalizeReminder(item = {}, index = 0) {
  const scheduledTimes = parseTimes(item.scheduledTimesJson ?? item.scheduledTimes)
  return {
    ...item,
    localId: asId(item.id) || `reminder-${index}-${Date.now()}`,
    id: asId(item.id),
    patientId: asId(item.patientId || props.patientId),
    drugName: item.drugName || item.name || '未命名药品',
    spec: item.spec || '',
    dosage: item.dosage === undefined || item.dosage === null ? '' : String(item.dosage),
    unit: item.unit || '',
    frequency: item.frequency || item.frequencyText || '自定义',
    timesPerDay: Number(item.timesPerDay ?? scheduledTimes.length ?? 1) || scheduledTimes.length || 1,
    scheduledTimes,
    startDate: item.startDate ? String(item.startDate).slice(0, 10) : '',
    endDate: item.endDate ? String(item.endDate).slice(0, 10) : '',
    instructions: item.instructions || '',
    pushEnabled: toFlag(item.pushEnabled, 0),
    statusEnabled: toFlag(item.statusEnabled, 1),
    raw: item
  }
}

function normalizeStatus(status) {
  const value = String(status || 'PENDING').toUpperCase()
  if (['TAKEN', 'DONE', 'COMPLETED', 'FINISHED'].includes(value)) return 'TAKEN'
  if (['SKIPPED', 'SKIP', 'MISSED_SKIP'].includes(value)) return 'SKIPPED'
  if (['OVERDUE', 'MISSED', 'LATE'].includes(value)) return 'OVERDUE'
  return 'PENDING'
}

function pickFirst(source, keys) {
  for (const key of keys) {
    const value = source?.[key]
    if (value !== undefined && value !== null && value !== '') return value
  }
  return ''
}

function normalizeRecordSlot(row = {}, slot = {}, index = 0) {
  const source = { ...row, ...slot }
  const status = normalizeStatus(source.status || source.recordStatus || source.takeStatus)
  const scheduledTime = String(
    pickFirst(source, ['scheduledTime', 'plannedTime', 'planTime', 'remindTime', 'time', 'slotTime']) || ''
  ).slice(0, 5)
  const actualTime = pickFirst(source, ['actualTime', 'takenTime', 'recordTime', 'completeTime', 'updatedAt', 'createTime'])
  const logId = asId(pickFirst(source, ['logId', 'id', 'slotId', 'recordId', 'medicationLogId']))
  return {
    ...source,
    localKey: logId || `${asId(row.reminderId)}-${scheduledTime}-${index}`,
    logId,
    reminderId: asId(source.reminderId || row.reminderId),
    drugName: source.drugName || row.drugName || row.name || '未命名药品',
    dosage: source.dosage === undefined || source.dosage === null ? row.dosage || '' : String(source.dosage),
    unit: source.unit || row.unit || '',
    status,
    scheduledTime,
    actualTime: actualTime ? formatTime(actualTime) : '',
    note: source.note || source.remark || ''
  }
}

function normalizeRecords(response) {
  return toArray(response).flatMap((row, rowIndex) => {
    const slots = Array.isArray(row.slots) ? row.slots : Array.isArray(row.timeSlots) ? row.timeSlots : []
    if (!slots.length) return [normalizeRecordSlot(row, row, rowIndex)]
    return slots.map((slot, slotIndex) => normalizeRecordSlot(row, slot, `${rowIndex}-${slotIndex}`))
  })
}

function isOverdue(record) {
  if (record.status !== 'PENDING' || !record.scheduledTime) return false
  const planned = timeToMinutes(record.scheduledTime)
  return planned !== null && planned < getCurrentMinutes()
}

function effectiveStatus(record) {
  return isOverdue(record) ? 'OVERDUE' : record.status
}

function statusMeta(record) {
  return RECORD_STATUS_META[effectiveStatus(record)] || {
    label: record.status || '未知',
    type: 'info',
    className: 'status-unknown'
  }
}
// - `statusEnabled !== 0` → 启用状态的用药提醒 再按 `startDate` 升序排序
// const activeReminders = computed(() =>
//   reminders.value
//     .filter((item) => Number(item.statusEnabled) !== 0)
//     .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)))
// )
const activeReminders = computed(() => reminders.value)

const disabledReminders = computed(() =>
  reminders.value
    .filter((item) => Number(item.statusEnabled) === 0)
    .sort((a, b) => String(b.endDate).localeCompare(String(a.endDate)))
)

// const todayRecords = computed(() =>
//   [...records.value].sort((a, b) => String(a.scheduledTime).localeCompare(String(b.scheduledTime)))
// )
const todayRecords = computed(() => records.value)

const localTodayStats = computed(() => {
  const stats = { PENDING: 0, TAKEN: 0, SKIPPED: 0, OVERDUE: 0 }
  todayRecords.value.forEach((record) => {
    const key = effectiveStatus(record)
    stats[key] = (stats[key] || 0) + 1
  })
  return stats
})

const todayStats = computed(() => {
  const stats = summaryLoaded.value && todaySummary.value ? todaySummary.value : localTodayStats.value
  return [
    { key: 'PENDING', label: '今日待用药', value: stats.PENDING, icon: Clock, className: 'stat-pending' },
    { key: 'TAKEN', label: '今日已完成', value: stats.TAKEN, icon: Check, className: 'stat-taken' },
    { key: 'OVERDUE', label: '今日已逾期', value: stats.OVERDUE, icon: Warning, className: 'stat-overdue' },
    { key: 'SKIPPED', label: '今日已跳过', value: stats.SKIPPED, icon: CircleClose, className: 'stat-skipped' }
  ]
})

const todayText = computed(() => {
  const week = ['日', '一', '二', '三', '四', '五', '六'][new Date().getDay()]
  return `${getToday()} 星期${week}`
})

function showError(error, fallback) {
  ElMessage.error(error?.message || fallback)
}

async function fetchReminders() {
  if (!props.patientId) return
  const data = await getMedicationRemindersByPatientId(String(props.patientId))
  reminders.value = toArray(data).map((item, index) => normalizeReminder(item, index))
}

async function fetchRecords() {
  if (!props.patientId) return
  const data = await getMedicationRecordsByPatientId(String(props.patientId), { date: getToday() })
  records.value = normalizeRecords(data)
}

const SUMMARY_STATUS_ALIASES = {
  PENDING: ['pendingcount', 'pending', 'waitcount', 'waitingcount', 'todocount', 'todo', 'untakencount', 'nottakencount', 'unfinishedcount', 'uncompletedcount', 'notfinishedcount', 'pendingnum', 'waitnum'],
  TAKEN: ['takencount', 'taken', 'completedcount', 'completecount', 'finishcount', 'finishedcount', 'donecount', 'done', 'completed', 'finished', 'takennum', 'completednum'],
  OVERDUE: ['overduecount', 'overdue', 'expiredcount', 'latecount', 'timeoutcount', 'overduenum', 'expirednum'],
  SKIPPED: ['skippedcount', 'skipped', 'skipcount', 'missedcount', 'misscount', 'skippednum', 'missednum']
}

function toNonNegativeNumber(value) {
  if (value === undefined || value === null || value === '') return 0
  const number = Number(String(value).trim())
  if (!Number.isFinite(number) || number < 0) return 0
  return Math.trunc(number)
}

function collectSummaryObjects(data, depth = 0) {
  if (!data || typeof data !== 'object' || depth > 2) return []
  if (Array.isArray(data)) {
    return data.flatMap((item) => collectSummaryObjects(item, depth + 1))
  }
  const objects = [data]
  for (const key of ['summary', 'stats', 'today', 'data', 'result']) {
    const child = data[key]
    if (child && typeof child === 'object') {
      objects.push(...collectSummaryObjects(child, depth + 1))
    }
  }
  return objects
}

function findSummaryField(source, aliases) {
  const keys = Object.keys(source)
  for (const alias of aliases) {
    const hit = keys.find((key) => key.toLowerCase().replace(/[-_\s]/g, '') === alias)
    if (hit !== undefined) return source[hit]
  }
  return undefined
}

function normalizeSummary(data) {
  const result = { PENDING: 0, TAKEN: 0, OVERDUE: 0, SKIPPED: 0 }
  const objects = collectSummaryObjects(data)
  let matchedAny = false
  for (const source of objects) {
    for (const [status, aliases] of Object.entries(SUMMARY_STATUS_ALIASES)) {
      const raw = findSummaryField(source, aliases)
      if (raw === undefined || raw === null || raw === '') continue
      result[status] = toNonNegativeNumber(raw)
      matchedAny = true
    }
  }
  return matchedAny ? result : null
}

async function fetchTodaySummary() {
  if (!props.patientId) return
  try {
    const data = await getMedicationTodaySummaryByPatientId(String(props.patientId))
    console.debug("[MedicationPanel] today-summary raw response:", data)
    const summary = normalizeSummary(data)
    todaySummary.value = summary
    summaryLoaded.value = summary !== null
  } catch {
    todaySummary.value = null
    summaryLoaded.value = false
  }
}

async function refreshRecords() {
  await Promise.allSettled([fetchRecords(), fetchTodaySummary()])
}

async function loadAll() {
  if (!props.patientId) {
    ElMessage.warning('缺少患者 ID，无法加载用药提醒')
    return
  }
  loading.value = true
  try {
    const results = await Promise.allSettled([fetchReminders(), fetchRecords(), fetchTodaySummary()])
    if (results[0].status === 'rejected') showError(results[0].reason, '用药提醒列表加载失败')
    if (results[1].status === 'rejected') showError(results[1].reason, '今日用药记录加载失败')
  } finally {
    loading.value = false
  }
}

function resetForm() {
  Object.assign(form, createDefaultForm())
  formRef.value?.clearValidate?.()
}

function openCreateDialog() {
  dialogIsCreate.value = true
  resetForm()
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate?.())
}

function openEditDialog(row) {
  dialogIsCreate.value = false
  resetForm()
  Object.assign(form, {
    id: row.id,
    drugName: row.drugName,
    spec: row.spec,
    dosage: row.dosage,
    unit: row.unit || '片',
    frequency: row.frequency,
    timesPerDay: row.timesPerDay,
    scheduledTimes: row.scheduledTimes.length ? [...row.scheduledTimes] : ['08:00'],
    startDate: row.startDate,
    endDate: row.endDate,
    instructions: row.instructions,
    pushEnabled: row.pushEnabled,
    statusEnabled: row.statusEnabled
  })
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate?.())
}

function handleFrequencyChange(value) {
  if (value === '每日一次') form.scheduledTimes = ['08:00']
  if (value === '每日两次') form.scheduledTimes = ['08:00', '20:00']
  if (value === '每日三次') form.scheduledTimes = ['08:00', '13:00', '19:00']
  if (value === '每日四次') form.scheduledTimes = ['08:00', '12:00', '18:00', '21:00']
  form.timesPerDay = form.scheduledTimes.length
}

function addScheduledTime() {
  const next = DEFAULT_TIMES[form.scheduledTimes.length] || '21:00'
  if (form.scheduledTimes.includes(next)) {
    ElMessage.warning('该用药时间已存在')
    return
  }
  form.scheduledTimes.push(next)
  form.timesPerDay = form.scheduledTimes.length
}

function removeScheduledTime(index) {
  if (form.scheduledTimes.length <= 1) {
    ElMessage.warning('至少保留一个用药时间')
    return
  }
  form.scheduledTimes.splice(index, 1)
  form.timesPerDay = form.scheduledTimes.length
}

function validateDateRange() {
  if (form.startDate && form.endDate && form.endDate < form.startDate) {
    ElMessage.warning('结束日期不能早于开始日期')
    return false
  }
  return true
}

async function submitForm() {
  if (!props.patientId) {
    ElMessage.warning('缺少患者 ID，无法保存用药提醒')
    return
  }
  const valid = await formRef.value?.validate?.().catch(() => false)
  if (!valid) return
  if (!validateDateRange()) return

  const times = [...new Set(form.scheduledTimes.filter(Boolean))].sort()
  if (!times.length) {
    ElMessage.warning('请至少添加一个用药时间')
    return
  }

  const payload = {
    drugName: form.drugName.trim(),
    spec: form.spec?.trim() || '',
    dosage: form.dosage === '' ? '' : String(form.dosage).trim(),
    unit: form.unit,
    frequency: form.frequency,
    timesPerDay: times.length,
    scheduledTimesJson: JSON.stringify(times),
    startDate: form.startDate,
    endDate: form.endDate,
    instructions: form.instructions?.trim() || '',
    pushEnabled: toFlag(form.pushEnabled, 1),
    statusEnabled: toFlag(form.statusEnabled, 1)
  }

  saving.value = true
  try {
    if (dialogIsCreate.value) {
      await createMedicationReminderByPatientId(String(props.patientId), payload)
      ElMessage.success('用药提醒已新增')
    } else {
      await updateMedicationReminderById(String(props.patientId), form.id, { ...payload, id: form.id })
      ElMessage.success('用药提醒已更新')
    }
    dialogVisible.value = false
    await fetchReminders()
    await refreshRecords()
  } catch (error) {
    showError(error, dialogIsCreate.value ? '新增用药提醒失败' : '编辑用药提醒失败')
  } finally {
    saving.value = false
  }
}

function openStopDialog(row) {
  stopTarget.value = row
  stopDialogVisible.value = true
}

async function confirmStop() {
  if (!stopTarget.value?.id) return
  stopLoading.value = true
  try {
    await updateMedicationReminderById(String(props.patientId), stopTarget.value.id, {
      ...stopTarget.value.raw,
      statusEnabled: 0
    })
    ElMessage.success('该用药提醒已停用')
    stopDialogVisible.value = false
    await fetchReminders()
  } catch (error) {
    showError(error, '停用用药提醒失败')
  } finally {
    stopLoading.value = false
  }
}

async function confirmDelete(row) {
  try {
    await ElMessageBox.confirm(`确认删除“${row.drugName}”的用药提醒吗？删除后不可恢复。`, '删除确认', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      appendToBody: true
    })
  } catch {
    return
  }
  actionLoadingId.value = row.localId
  try {
    await deleteMedicationReminderById(String(props.patientId), row.id)
    ElMessage.success('用药提醒已删除')
    await fetchReminders()
  } catch (error) {
    showError(error, '删除用药提醒失败')
  } finally {
    actionLoadingId.value = ''
  }
}

async function togglePush(row) {
  const nextValue = row.pushEnabled ? 0 : 1
  actionLoadingId.value = row.localId
  try {
    await updateMedicationReminderPushById(String(props.patientId), row.id, nextValue)
    row.pushEnabled = nextValue
    ElMessage.success(nextValue ? '推送已开启' : '推送已关闭')
  } catch (error) {
    showError(error, '推送开关更新失败')
  } finally {
    actionLoadingId.value = ''
  }
}

async function updateRecordStatus(record, status) {
  if (!record.logId) {
    ElMessage.warning('当前记录缺少记录 ID，暂不能代录状态')
    return
  }
  recordLoadingKey.value = record.localKey
  try {
    await updateMedicationRecordByLogId(String(props.patientId), record.logId, { status, note: record.note || '' })
    ElMessage.success(status === 'TAKEN' ? '已标记为完成' : '已标记为跳过')
    await refreshRecords()
  } catch (error) {
    showError(error, '服药状态更新失败')
  } finally {
    recordLoadingKey.value = ''
  }
}

function dosageText(row) {
  return [displayText(row.dosage), row.unit].filter(Boolean).join('')
}

function dateRangeText(row) {
  return [row.startDate || '-', row.endDate || '-'].join(' 至 ')
}

onMounted(loadAll)
</script>
<template>
  <div v-loading="loading" class="medication-panel">
    <!-- <div class="panel-header">
      <div>
        <h2>用药提醒</h2>
        <p>
          <el-icon>
            <Calendar />
          </el-icon>
          {{ todayText }}
        </p>
      </div>
      <div class="header-actions">
        <el-button :icon="Refresh" :loading="loading" @click="loadAll">刷新</el-button>
      </div>
    </div> -->

    <div class="stat-grid">
      <div v-for="stat in todayStats" :key="stat.key" class="stat-card" :class="stat.className">
        <div class="stat-icon">
          <el-icon>
            <component :is="stat.icon" />
          </el-icon>
        </div>
        <div class="stat-content">
          <strong>{{ stat.value }}</strong>
          <span>{{ stat.label }}</span>
        </div>
      </div>
    </div>

    <el-card class="section-card" shadow="never">
      <template #header>
        <div class="card-header">
          <div>
            <h3>今日用药完成情况</h3>
            <!-- <p>按计划时间展示今日服药记录，可由客服代录状态</p> -->
          </div>
          <el-tag type="info" effect="plain">共 {{ todayRecords.length }} 条</el-tag>
        </div>
      </template>


      <div class="medicine-record-list">
        <div v-for="(item, idx) in todayRecords" :key="idx" class="record-card" :class="cardStatusClass(item)">
          <div class="card-head">
            <div class="drug-cell">            
              <div>
                <strong>{{ item.drugName }}</strong>
                <span class="font-info" v-if="item.dosage || item.unit">单次 {{ dosageText(item) }}</span>
            
              </div>
              <el-tag size="small" effect="light" :type="statusMeta(item).type">
              {{ statusMeta(item).label }}
            </el-tag>
            </div>
            
            <!-- 右侧铃铛图标，和截图对齐 -->
            <el-icon class="card-bell-icon">
              <Bell />
            </el-icon>
          </div>

          <div class="card-row">
            <span class="label">计划：</span>
            <span>{{ displayText(item.scheduledTime) }}</span>
          </div>

          <div class="card-row" >
            <span class="label">实际：</span>
            <span>
              {{ displayText(item.actualTime  ) }}
              <span v-if="item.operatorName"> · {{ item.operatorName   }}</span>
            </span>
          </div>

          <div class="card-row skip-note" v-if="effectiveStatus(item) === 'SKIPPED' && item.note">
            {{ item.note }}
          </div>
        </div>


        <div v-if="todayRecords.length === 0" class="empty-tip">
          今日暂无用药计划
        </div>
      </div>
    </el-card>

    <el-card class="section-card" shadow="never">
      <template #header>
        <div class="card-header">
          <div class="flex-start">
            <h3>当前用药提醒</h3>
            <!-- <el-tag class="ml-10" type="primary" effect="light">启用 {{ activeReminders.length }} 条</el-tag> -->
          </div>
          <el-button type="primary" :icon="Plus" @click="openCreateDialog">新增提醒</el-button>
        </div>
      </template>

      <el-empty v-if="!activeReminders.length" description="暂无启用中的用药提醒" :image-size="88" />
      <div v-else class="reminder-list">
        <div v-for="row in activeReminders" :key="row.localId" class="reminder-item-card">
          <div class="reminder-item-left">
            <div class="drug-title-line">
              <strong class="drug-name">{{ row.drugName }}</strong>
              <span class="spec-text">{{ displayText(row.spec) }}</span>
              <el-tag size="small" effect="light" type="primary">{{ displayText(row.frequency) }}</el-tag>
              <el-tag size="small" effect="light" type="warning" v-if="row.pushEnabled == 0">推送已关闭</el-tag>

            </div>
            <div class="drug-info-line mb-10" v-show="row.scheduledTimes && row.scheduledTimes.length">
              <span>单次 {{ dosageText(row) }}</span>
              <span class="flex-start">
                <el-icon>
                  <Clock />
                </el-icon>
                <span>{{ row.scheduledTimes.join('、') }}</span>
              </span>
              <span v-show="dateRangeText(row)">{{ dateRangeText(row) }}</span>
            </div>

            <div v-if="row.instructions" class="tip-text">{{ displayText(row.instructions) }}</div>

          </div>
          <div class="reminder-item-right">
            <el-button link :icon="Edit" @click="openEditDialog(row)" />
            <el-switch size="small" :model-value="!!row.pushEnabled" :loading="actionLoadingId === row.localId"
              inline-prompt @change="togglePush(row)" />
            <el-button link type="danger" :icon="Delete" :loading="actionLoadingId === row.localId"
              @click="confirmDelete(row)" />
          </div>
        </div>
      </div>
    </el-card>

    <el-card class="section-card disabled-card" shadow="never">
      <template #header>
        <div class="card-header">
          <div>
            <h3>已停用用药提醒</h3>
            <!-- <p>停用不会删除历史服药记录，可在此查看历史配置</p> -->
          </div>
          <el-tag type="info" effect="plain">{{ disabledReminders.length }} 条</el-tag>
        </div>
      </template>

      <el-empty v-if="!disabledReminders.length" description="暂无已停用提醒" :image-size="76" />
      <div v-else class="disabled-list">
        <div v-for="row in disabledReminders" :key="row.localId" class="disabled-item">
          <div class="disabled-main">
            <strong>{{ row.drugName }}</strong>
            <el-tag v-if="row.spec" type="primary" size="small" effect="plain">
              {{ displayText(row.spec) }}
            </el-tag>
            <el-tag v-if="row.frequency" type="success" size="small" effect="plain">
              {{ displayText(row.frequency) }}
            </el-tag>
            <span v-if="dateRangeText(row)">
              {{ dateRangeText(row) }}
            </span>
          </div>

          <div class="disabled-side">
            <el-tag type="warning" size="small" effect="plain">已停用</el-tag>
            <!-- <el-button type="danger" link :icon="Delete" :loading="actionLoadingId === row.localId"
              @click="confirmDelete(row)">
              删除
            </el-button> -->
          </div>
        </div>
      </div>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="dialogIsCreate ? '新增用药提醒' : '编辑用药提醒'" width="720px" append-to-body
      destroy-on-close class="medication-dialog">
      <el-form ref="formRef" :model="form" :rules="formRules" label-position="top" class="medication-form">
        <div class="form-grid form-grid-2">
          <el-form-item label="药品名称" prop="drugName">
            <el-input v-model="form.drugName" maxlength="60" show-word-limit placeholder="请输入药品名称" />
          </el-form-item>
          <el-form-item label="药品规格">
            <el-input v-model="form.spec" maxlength="60" placeholder="如：0.25g*24片/盒" />
          </el-form-item>
        </div>

        <div class="form-grid form-grid-3">
          <el-form-item label="单次用量">
            <el-input v-model="form.dosage" placeholder="请输入剂量" />
          </el-form-item>
          <el-form-item label="用量单位">
            <el-select v-model="form.unit" placeholder="请选择单位">
              <el-option v-for="unit in UNIT_OPTIONS" :key="unit" :label="unit" :value="unit" />
            </el-select>
          </el-form-item>
          <el-form-item label="用药频次" prop="frequency">
            <el-select v-model="form.frequency" placeholder="请选择频次" @change="handleFrequencyChange">
              <el-option v-for="item in FREQUENCY_OPTIONS" :key="item" :label="item" :value="item" />
            </el-select>
          </el-form-item>
        </div>

        <div class="form-grid form-grid-2">
          <el-form-item label="开始日期" prop="startDate">
            <el-date-picker v-model="form.startDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择开始日期"
              class="full-control" />
          </el-form-item>
          <el-form-item label="结束日期" prop="endDate">
            <el-date-picker v-model="form.endDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择结束日期"
              class="full-control" />
          </el-form-item>
        </div>

        <el-form-item label="每日用药时间">
          <div class="time-editor">
            <div v-for="(time, index) in form.scheduledTimes" :key="`${time}-${index}`" class="time-editor-row">
              <el-time-picker v-model="form.scheduledTimes[index]" format="HH:mm" value-format="HH:mm"
                placeholder="选择时间" />
              <el-button circle type="danger" plain :icon="Delete" :disabled="form.scheduledTimes.length <= 1"
                @click="removeScheduledTime(index)" />
            </div>
            <el-button :icon="Plus" plain :disabled="form.scheduledTimes.length >= 6" @click="addScheduledTime">
              添加用药时间
            </el-button>
          </div>
        </el-form-item>

        <el-form-item label="用药说明">
          <el-input v-model="form.instructions" type="textarea" :rows="3" maxlength="300" show-word-limit resize="none"
            placeholder="请输入医嘱、注意事项等说明" />
        </el-form-item>

        <div class="form-switch-row">
          <el-checkbox v-model="form.statusEnabled" :true-value="1" :false-value="0">启用提醒</el-checkbox>
          <el-checkbox v-model="form.pushEnabled" :true-value="1" :false-value="0">开启推送</el-checkbox>
        </div>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitForm">确认{{ dialogIsCreate ? '新增' : '保存' }}</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="stopDialogVisible" title="确认停用" width="460px" append-to-body destroy-on-close
      class="stop-dialog">
      <div v-if="stopTarget" class="stop-content">
        <el-icon class="stop-icon">
          <Warning />
        </el-icon>
        <div>
          <h4>{{ stopTarget.drugName }}</h4>
          <p>规格：{{ displayText(stopTarget.spec) }}</p>
          <p>频次：{{ displayText(stopTarget.frequency) }}</p>
          <p class="stop-tip">停用后不再生成新的用药提醒，但历史服药记录会保留，可在已停用列表查看。</p>
        </div>
      </div>
      <template #footer>
        <el-button @click="stopDialogVisible = false">取消</el-button>
        <el-button type="warning" :loading="stopLoading" @click="confirmStop">确认停用</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.medication-panel {
  --med-primary: #2563eb;
  --med-primary-light: #eff6ff;
  --med-success: #16a34a;
  --med-warning: #d97706;
  --med-danger: #dc2626;
  --med-text: #1f2937;
  --med-muted: #7b8494;
  --med-border: #e5e9f0;
  --med-bg: #f6f8fb;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 100%;
  color: var(--med-text);
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 22px;
  background: #fff;
  border: 1px solid #edf0f5;
  border-radius: 14px;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.04);
}

.panel-header h2,
.card-header h3,
.reminder-title h4,
.stop-content h4 {
  margin: 0;
  color: #111827;
}

.panel-header h2 {
  font-size: 15px;
  font-weight: normal;
}

.panel-header p {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 8px 0 0;
  color: var(--med-muted);
  font-size: 13px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  padding: 18px;
  background: #fff;
  border: 1px solid #e8edf4;
  border-radius: 14px;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.035);
}

.stat-icon {
  flex: 0 0 46px;
  width: 46px;
  height: 46px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 13px;
  font-size: 22px;
}

.stat-content {
  min-width: 0;
}

.stat-content strong {
  display: block;
  font-size: 30px;
  line-height: 1;
  font-weight: 800;
  color: #111827;
}

.stat-content span {
  display: block;
  margin-top: 8px;
  font-size: 13px;
  color: var(--med-muted);
  white-space: nowrap;
}

.stat-pending .stat-icon {
  color: var(--med-primary);
  background: #eff6ff;
}

.stat-taken .stat-icon {
  color: var(--med-success);
  background: #f0fdf4;
}

.stat-overdue .stat-icon {
  color: var(--med-danger);
  background: #fef2f2;
}

.stat-skipped .stat-icon {
  color: var(--med-warning);
  background: #fffbeb;
}

.section-card {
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
  font-size: 15px;
  font-weight: normal;
}

.card-header p {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--med-muted);
}

.record-table {
  width: 100%;
}

.drug-cell {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}
.drug-cell .el-tag{
  background-color: #fff;
}
.drug-icon {
  flex: 0 0 34px;
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  color: var(--med-primary);
  background: var(--med-primary-light);
}

.drug-cell strong {
  display: block;
  font-size: 14px;
  color: #1f2937;
}

.drug-cell .font-info {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  color: var(--med-muted);
}

.time-text {
  font-weight: 650;
  color: #334155;
}

.muted,
.muted+* {
  color: #98a2b3;
}

.table-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.done-text {
  font-size: 13px;
  color: var(--med-muted);
}

.status-taken {
  color: #15803d;
}

.status-pending {
  color: #1d4ed8;
}

.status-overdue {
  color: #b91c1c;
}

.status-skipped {
  color: #b45309;
}

.reminder-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 14px;
}

.reminder-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  background: #fff;
  border: 1px solid var(--med-border);
  border-radius: 13px;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.reminder-card:hover {
  border-color: #bfdbfe;
  box-shadow: 0 10px 24px rgba(37, 99, 235, 0.08);
}

.reminder-top,
.reminder-title,
.reminder-actions,
.disabled-item,
.disabled-main,
.disabled-side {
  display: flex;
  align-items: center;
}

.reminder-top {
  justify-content: space-between;
  gap: 12px;
}

.reminder-title {
  min-width: 0;
  gap: 8px;
}

.reminder-title h4 {
  overflow: hidden;
  font-size: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reminder-meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}

.reminder-meta div {
  min-width: 0;
  padding: 10px;
  background: var(--med-bg);
  border-radius: 10px;
}

.reminder-meta span,
.field-label {
  display: block;
  margin-bottom: 5px;
  font-size: 12px;
  color: var(--med-muted);
}

.reminder-meta strong {
  display: block;
  font-size: 13px;
  font-weight: 650;
  color: #334155;
  word-break: break-all;
}

.time-row,
.instruction-row {
  padding: 12px;
  border: 1px solid #edf0f5;
  border-radius: 11px;
}

.time-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.instruction-row p {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: #475569;
  word-break: break-all;
}

.reminder-actions {
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
}

.disabled-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.disabled-item {
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  background: #f8fafc;
  border: 1px solid #e8edf4;
  border-radius: 11px;
}

.disabled-main {
  min-width: 0;
  gap: 10px;
  flex-wrap: wrap;
}

.disabled-main strong {
  color: #334155;
}

/* .disabled-main span,
.disabled-side span {
  font-size: 13px;
  color: var(--med-muted);
} */

.disabled-side {
  flex: 0 0 auto;
  gap: 12px;
}

.form-grid {
  display: grid;
  gap: 0 14px;
}

.form-grid-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.form-grid-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.full-control,
.medication-form :global(.el-select),
.medication-form :global(.el-date-editor) {
  width: 100%;
}

.time-editor {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}

.time-editor-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.time-editor-row :global(.el-date-editor) {
  width: 170px;
}

.form-switch-row {
  display: flex;
  align-items: center;
  gap: 24px;
  padding-top: 4px;
}

.stop-content {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.stop-icon {
  flex: 0 0 42px;
  width: 42px;
  height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: var(--med-warning);
  background: #fffbeb;
  font-size: 22px;
}

.stop-content p {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: #64748b;
}

.stop-content .stop-tip {
  color: #92400e;
}

.reminder-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.reminder-item-card {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  background: #fff;
  border: 1px solid var(--med-border);
  border-radius: 12px;
}

.reminder-item-left {
  min-width: 0;
  flex: 1;
}

.drug-title-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.drug-name {
  font-size: 16px;
  font-weight: 600;
  color: #111827;
}

.spec-text {
  color: var(--med-muted);
  font-size: 13px;
}

.drug-info-line {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  font-size: 13px;
  color: #475569;
}

.tip-text {
  color: var(--med-muted);
}

.reminder-item-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.drug-info-line .flex-start {
  gap: 5px
}

:global(.medication-panel .el-card__body) {
  padding: 18px;
}

:global(.medication-panel .el-card__header) {
  padding: 16px 18px;
  border-bottom: 1px solid #edf0f5;
}

:global(.medication-panel .el-button) {
  border-radius: 9px;
}

:global(.medication-panel .el-tag) {
  border-radius: 999px;
}

:global(.medication-panel .el-table th.el-table__cell) {
  background: #f8fafc;
  color: #475569;
  font-weight: 700;
}

:global(.medication-panel .medication-dialog .el-dialog),
:global(.medication-panel .stop-dialog .el-dialog) {
  border-radius: 16px;
  overflow: hidden;
}

:global(.medication-panel .medication-dialog .el-dialog__body),
:global(.medication-panel .stop-dialog .el-dialog__body) {
  padding-top: 12px;
}

:global(.medication-panel .medication-dialog .el-input__wrapper),
:global(.medication-panel .medication-dialog .el-select__wrapper),
:global(.medication-panel .medication-dialog .el-textarea__inner) {
  border-radius: 9px;
  box-shadow: 0 0 0 1px #dce2ec inset;
}

@media (max-width: 900px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 760px) {

  .panel-header,
  .card-header,
  .reminder-top,
  .disabled-item {
    align-items: stretch;
    flex-direction: column;
  }

  .header-actions,
  .reminder-actions,
  .disabled-side {
    align-items: stretch;
  }

  .stat-grid,
  .reminder-grid,
  .reminder-meta,
  .form-grid-2,
  .form-grid-3 {
    grid-template-columns: 1fr;
  }

  .form-grid {
    gap: 0;
  }

  .time-editor-row {
    width: 100%;
  }

  .time-editor-row :global(.el-date-editor) {
    flex: 1;
    width: auto;
  }
}

.medicine-record-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.record-card {
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid;
}

.card-taken {
  background-color: #f0fdf4;
  border-color: #bbf7d0;
}

.card-pending {
  background-color: #f0f7ff;
  border-color: #bfdbfe;
}

.card-skipped {
  background-color: #fffbeb;
  border-color: #fde68a;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.drug-name {
  font-size: 16px;
  font-weight: 500;
}

.card-row {
  font-size: 14px;
  color: #444;
  line-height: 1.5;
}

.label {
  color: #666;
}

.skip-note {
  color: #d97706;
  margin-top: 4px;
}

.empty-tip {
  padding: 20px;
  text-align: center;
  color: #999;
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.card-bell-icon {
  color: #3b82f6;
  flex-shrink: 0;
}

.card-overdue {
  background-color: #fef2f2;
  border-color: #fecaca;
}
</style>
