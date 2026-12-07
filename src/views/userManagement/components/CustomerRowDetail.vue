<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  WarningFilled,
  Bell,
  ChatRound,
  ChatDotRound,
  Connection,
  Folder,
  Edit,
  ArrowRight,
  UserFilled,
  Service,
  View,
  Phone,
  Location,
  Refresh
} from '@element-plus/icons-vue'
import {
  getRiskAlertPage,
  getPatientCommunicationsById,
  getPatientServiceRelationsById,
  getEscortQuotaRecordsById,
  getPatientsServiceRecordsById,
  updatePatientEscortQuotaById
} from '../../../api/index.js'
import {
  HEALTH_STATUS_TAG_TYPE,
  displayText,
  formatTime,
  toPage,
  healthStatusText,
  normalizeHealthStatus
} from '../../../utils/index.js'
import VisitServiceRecordDialog from './VisitServiceRecordDialog.vue'

const PREVIEW_PAGE_SIZE = 3
const DIALOG_PAGE_SIZE = 5
const QUOTA_LOG_PAGE_SIZE = 10

const CALL_STATUS_TEXT = {
  SUCCESS: '沟通成功',
  FAILED: '沟通失败'
}

const MEDICATION_STATUS_TEXT = {
  TAKEN: '今日已确认',
  PENDING: '今日未确认',
  NO_DATA: '今日无用药计划'
}

const EXERCISE_STATUS_TEXT = {
  COMPLETED: '已完成',
  PENDING: '待完成',
  PAUSED: '已暂停',
  NO_DATA: '暂无数据'
}

const TASK_STATUS_TEXT = {
  COMPLETED: '已完成',
  INCOMPLETE: '未完成'
}

const CALL_FAIL_TEXT = {
  NO_ANSWER: '无人接听',
  WRONG_NUMBER: '号码错误',
  REJECTED: '用户拒接',
  INTERRUPTED: '通话中断'
}

const SERVICE_TYPE_TEXT = {
  HOSPITAL_ESCORT: '院内陪诊',
  FOLLOW_UP_ESCORT: '复诊陪诊',
  EXAM_ESCORT: '检查陪同',
  MEDICATION_PICKUP: '取药陪同',
  HOME_ASSIST: '上门协助健康管理'
}

const PERIOD_TEXT = {
  MORNING: '上午',
  AFTERNOON: '下午',
  FULLDAY: '全天'
}

const props = defineProps({
  record: { type: Object, default: () => ({}) }
})

const emit = defineEmits([
  'view-detail',
  'edit-doctor',
  'group-manage',
  'service-relation',
  'view-communications',
  'attachment-manage',
  'edit-quota',
  'change-log',
  'openCallRecord',
  'openEscortServiceRecord'
])

const loading = ref({
  risk: false,
  metric: false,
  service: false,
  communication: false,
  callRecord: false,
  escortService: false
})
const callDialogLoading = ref(false)
const riskAlerts = ref([])
const communications = ref([])
const serviceRelations = ref({ current: null, logs: [] })
const quotaLogs = ref([])

const callRecordUnSupport = false
const escortServiceUnSupport = false

const createRecordPage = (pageSize = PREVIEW_PAGE_SIZE) => ({
  list: [],
  total: 0,
  page: 1,
  pageSize
})
const callRecordPage = ref(createRecordPage())
const visitRecordPage = ref(createRecordPage())
const callDialogPage = ref(createRecordPage(DIALOG_PAGE_SIZE))
const callDialogVisible = ref(false)
const visitDialogVisible = ref(false)
const quotaDialogVisible = ref(false)
const quotaLogDialogVisible = ref(false)
const quotaLogLoading = ref(false)
const quotaSubmitting = ref(false)
const quotaFormRef = ref(null)
const quotaOverride = ref('')
const quotaLogPage = ref(createRecordPage(QUOTA_LOG_PAGE_SIZE))
const quotaLogCount = ref(0)
const quotaForm = reactive({
  quota: '',
  reason: ''
})
const quotaRules = {
  quota: [
    { required: true, message: '请输入修改后剩余陪诊次数', trigger: 'change' },
    {
      validator: (_rule, value, callback) => {
        const quota = Number(value)
        if (!Number.isInteger(quota) || quota < 0 || quota > 999) {
          callback(new Error('陪诊次数需为 0-999 的整数'))
          return
        }
        callback()
      },
      trigger: 'change'
    }
  ],
  reason: [{ required: true, message: '请填写修改原因', trigger: 'blur' }]
}

const patient = computed(() => props.record || {})
const patientId = computed(() => (patient.value.id ? String(patient.value.id) : ''))
const patientName = computed(() =>
  pickText(patient.value.name, patient.value.patientName, patient.value.userName)
)

const isMissing = (value) => value === undefined || value === null || value === ''

const pickText = (...values) => {
  for (const value of values) {
    if (!isMissing(value)) return String(value)
  }
  return '-'
}

const firstValue = (...values) =>
  values.find((value) => !isMissing(value)) ?? ''

const getPathValue = (source, path) =>
  path.split('.').reduce((result, key) => {
    if (result === undefined || result === null) return undefined
    return result[key]
  }, source)

const latestRisk = computed(() => riskAlerts.value[0] || null)

const pickMetric = (...keys) => {
  const sources = [latestRisk.value, patient.value.healthSnapshot, patient.value].filter(Boolean)
  for (const key of keys) {
    for (const source of sources) {
      const value = key.includes('.') ? getPathValue(source, key) : source?.[key]
      if (!isMissing(value)) return value
    }
  }
  return '-'
}

const healthTagType = computed(
  () => HEALTH_STATUS_TAG_TYPE[normalizeHealthStatus(patient.value.healthStatus)] || 'info'
)

const baseInfo = computed(() => [
  { key: 'age', label: '年龄', value: displayText(patient.value.age) },
  { key: 'phone', label: '电话', value: displayText(patient.value.phone) },
  { key: 'region', label: '区域', value: displayText(patient.value.region) },
  { key: 'hospital', label: '医院', value: pickText(patient.value.hospitalName, patient.value.hospital) },
  { key: 'department', label: '科室', value: pickText(patient.value.departmentName, patient.value.dept) },
  { key: 'disease', label: '疾病诊断', value: displayText(patient.value.diseaseIntro) },
  { key: 'health', label: '健康状态' },
  { key: 'insurance', label: '保险ID', value: displayText(patient.value.insuranceId) }
])

const withUnit = (value, unit) => {
  if (value === '-') return '-'
  const text = String(value)
  return text.includes(unit) ? text : `${text} ${unit}`
}

const bloodPressureMetric = computed(() => {
  const value = pickMetric('bloodPressure', 'bp', 'healthSnapshot.bloodPressure')
  if (value !== '-' && typeof value === 'object') {
    const systolic = value.systolic ?? value.sys ?? value.high ?? value.sbp
    const diastolic = value.diastolic ?? value.dia ?? value.low ?? value.dbp
    if (isMissing(systolic) || isMissing(diastolic)) return '-'
    return `${systolic}/${diastolic} mmHg`
  }
  if (value !== '-') return withUnit(value, 'mmHg')
  const systolic = pickMetric('sbp', 'systolic', 'sys', 'high', 'healthSnapshot.sbp')
  const diastolic = pickMetric('dbp', 'diastolic', 'dia', 'low', 'healthSnapshot.dbp')
  if (systolic === '-' || diastolic === '-') return '-'
  return `${systolic}/${diastolic} mmHg`
})

const medicationMetric = computed(() => {
  const value = pickMetric(
    'medicationTodayStatusLabel',
    'medicationTodayStatus',
    'medication',
    'medicine',
    'healthSnapshot.medicationTodayStatusLabel',
    'healthSnapshot.medicationTodayStatus'
  )
  return value === '-' ? '-' : MEDICATION_STATUS_TEXT[value] || String(value)
})

const exerciseMetric = computed(() => {
  const value = pickMetric(
    'exerciseTodayStatusLabel',
    'exerciseTodayStatus',
    'exerciseStatus',
    'exercise',
    'sport',
    'healthSnapshot.exerciseTodayStatusLabel',
    'healthSnapshot.exerciseTodayStatus'
  )
  return value === '-' ? '-' : EXERCISE_STATUS_TEXT[value] || String(value)
})

const metricList = computed(() => [
  {
    label: '体重',
    value: withUnit(pickMetric('weightKg', 'weight', 'healthSnapshot.weightKg'), 'kg')
  },
  { label: '血压', value: bloodPressureMetric.value },
  {
    label: '血糖',
    value: withUnit(
      pickMetric(
        'bloodGlucoseMmolL',
        'bloodGlucose',
        'glucose',
        'healthSnapshot.bloodGlucoseMmolL'
      ),
      'mmol/L'
    )
  },
  { label: '用药', value: medicationMetric.value },
  {
    label: '睡眠 PSQI',
    value: withUnit(pickMetric('psqiScore', 'sleepPsqi', 'psqi', 'healthSnapshot.psqiScore'), '分')
  },
  { label: '运动状态', value: exerciseMetric.value }
])

const riskDescription = computed(() =>
  pickText(patient.value.riskDescription, latestRisk.value?.content, latestRisk.value?.title)
)

const currentRelation = computed(() => serviceRelations.value.current || {})
const doctorName = computed(() =>
  pickText(
    currentRelation.value.doctorName,
    currentRelation.value.attendingDoctorName,
    patient.value.attendingDoctorName,
    patient.value.doctorName
  )
)
const csName = computed(() =>
  pickText(currentRelation.value.csName, patient.value.csName, patient.value.serviceCsName)
)
const caregiverName = computed(() =>
  pickText(currentRelation.value.caregiverName, currentRelation.value.stationName, patient.value.caregiverName)
)
const remainingQuota = computed(() => {
  const quota = quotaOverride.value !== '' ? quotaOverride.value : patient.value.escortQuota ?? currentRelation.value.escortQuota
  return Number.isFinite(Number(quota)) ? Number(quota) : 0
})
const stationName = computed(() =>
  pickText(
    patient.value.stationName,
    patient.value.matchedStationName,
    patient.value.serviceStationName,
    currentRelation.value.stationName,
    currentRelation.value.caregiverStationName
  )
)
const latestQuotaSyncTime = computed(() =>
  formatTime(quotaLogPage.value.list[0]?.createTime, true)
)

const latestCommunication = computed(() => communications.value[0] || null)
const unreadCount = computed(() => {
  const count = latestCommunication.value?.unreadCount ?? patient.value.unreadCount ?? 0
  return Number(count) || 0
})

const callRecordList = computed(() => callRecordPage.value.list)
const callRecordTotal = computed(() => callRecordPage.value.total)
const escortServiceList = computed(() => visitRecordPage.value.list)
const escortServiceTotal = computed(() => visitRecordPage.value.total)
const callDialogList = computed(() => callDialogPage.value.list)
const callDialogTotal = computed(() => callDialogPage.value.total)
const quotaLogList = computed(() => quotaLogPage.value.list)
const quotaLogTotal = computed(() => quotaLogPage.value.total)

const latestCallRecord = computed(() => (callRecordUnSupport ? null : callRecordList.value[0] || null))
const latestEscortService = computed(() =>
  escortServiceUnSupport ? null : escortServiceList.value[0] || null
)

const applyRecordPage = (state, pageData) => {
  const page = toPage(pageData)
  state.value = {
    list: page.list,
    total: page.total,
    page: page.page,
    pageSize: Number(pageData?.pageSize) || state.value.pageSize
  }
}

const resetAll = () => {
  riskAlerts.value = []
  communications.value = []
  serviceRelations.value = { current: null, logs: [] }
  quotaLogs.value = []
  callRecordPage.value = createRecordPage()
  visitRecordPage.value = createRecordPage()
  callDialogPage.value = createRecordPage(DIALOG_PAGE_SIZE)
  callDialogVisible.value = false
  visitDialogVisible.value = false
  quotaDialogVisible.value = false
  quotaLogDialogVisible.value = false
  quotaLogLoading.value = false
  quotaLogPage.value = createRecordPage(QUOTA_LOG_PAGE_SIZE)
  quotaLogCount.value = 0
  quotaSubmitting.value = false
  quotaOverride.value = ''
  quotaForm.quota = ''
  quotaForm.reason = ''
  quotaFormRef.value?.clearValidate?.()
  callDialogLoading.value = false
  loading.value = {
    risk: false,
    metric: false,
    service: false,
    communication: false,
    callRecord: false,
    escortService: false
  }
}

const resetQuotaForm = () => {
  quotaForm.quota = remainingQuota.value
  quotaForm.reason = ''
  quotaFormRef.value?.clearValidate?.()
}

const closeQuotaDialog = () => {
  quotaDialogVisible.value = false
  nextTick(resetQuotaForm)
}

const loadServiceRecordPage = async (type, page) => {
  if (!patientId.value) return
  const currentId = patientId.value
  const isCall = type === 'CALL'
  const state = isCall ? callRecordPage : visitRecordPage
  const loadingKey = isCall ? 'callRecord' : 'escortService'
  loading.value[loadingKey] = true
  try {
    const res = await getPatientsServiceRecordsById(patientId.value, {
      type,
      page,
      pageSize: state.value.pageSize
    })
    if (currentId !== patientId.value) return
    applyRecordPage(state, isCall ? res?.callRecords ?? res : res?.visitRecords ?? res)
  } catch {
    if (currentId === patientId.value) applyRecordPage(state, createRecordPage(state.value.pageSize))
  } finally {
    if (currentId === patientId.value) loading.value[loadingKey] = false
  }
}

const loadDetail = async () => {
  if (!patientId.value) {
    resetAll()
    return
  }
  const currentId = patientId.value
  callDialogVisible.value = false
  visitDialogVisible.value = false
  quotaLogDialogVisible.value = false
  callDialogPage.value = createRecordPage(DIALOG_PAGE_SIZE)
  quotaLogPage.value = createRecordPage(QUOTA_LOG_PAGE_SIZE)
  loading.value = {
    risk: true,
    metric: true,
    service: true,
    communication: true,
    callRecord: true,
    escortService: true
  }
  const [riskRes, commRes, relationRes, quotaRes, serviceRecordRes] = await Promise.allSettled([
    getRiskAlertPage({ status: 'PENDING', page: 1, pageSize: 20 }),
    getPatientCommunicationsById(currentId, { page: 1, pageSize: 5 }),
    getPatientServiceRelationsById(currentId),
    getEscortQuotaRecordsById(currentId, { page: 1, pageSize: 20 }),
    getPatientsServiceRecordsById(currentId, { type: 'ALL', page: 1, pageSize: PREVIEW_PAGE_SIZE })
  ])
  if (currentId !== patientId.value) return
  riskAlerts.value =
    riskRes.status === 'fulfilled'
      ? toPage(riskRes.value).list.filter((item) => String(item.patientId) === currentId)
      : []
  communications.value = commRes.status === 'fulfilled' ? toPage(commRes.value).list : []
  serviceRelations.value =
    relationRes.status === 'fulfilled'
      ? { current: relationRes.value?.current ?? null, logs: relationRes.value?.logs ?? [] }
      : { current: null, logs: [] }
  if (quotaRes.status === 'fulfilled') {
    const quotaPage = toPage(quotaRes.value)
    quotaLogs.value = quotaPage.list
    quotaLogCount.value = quotaPage.total
  } else {
    quotaLogs.value = []
    quotaLogCount.value = 0
  }
  if (serviceRecordRes.status === 'fulfilled') {
    applyRecordPage(callRecordPage, serviceRecordRes.value?.callRecords)
    applyRecordPage(visitRecordPage, serviceRecordRes.value?.visitRecords)
  } else {
    applyRecordPage(callRecordPage, createRecordPage())
    applyRecordPage(visitRecordPage, createRecordPage())
  }
  loading.value = {
    risk: false,
    metric: false,
    service: false,
    communication: false,
    callRecord: false,
    escortService: false
  }
}

watch(patientId, loadDetail, { immediate: true })
watch(quotaDialogVisible, (visible) => {
  if (visible) resetQuotaForm()
})

const loadDialogRecordPage = async (isCall, page = 1) => {
  if (!patientId.value) return
  const currentId = patientId.value
  const state = isCall ? callDialogPage : visitDialogPage
  const loadingKey = isCall ? 'call' : 'visit'
  dialogLoading.value[loadingKey] = true
  try {
    const res = await getPatientsServiceRecordsById(currentId, {
      type: isCall ? 'CALL' : 'VISIT',
      page,
      pageSize: state.value.pageSize
    })
    if (currentId !== patientId.value) return
    const pageData = isCall ? res?.callRecords : res?.visitRecords
    applyRecordPage(state, pageData ?? res)
  } catch {
    if (currentId === patientId.value) applyRecordPage(state, createRecordPage(state.value.pageSize))
  } finally {
    if (currentId === patientId.value) dialogLoading.value[loadingKey] = false
  }
}

const loadQuotaLogs = async (page = 1) => {
  if (!patientId.value) return
  const currentId = patientId.value
  quotaLogLoading.value = true
  try {
    const res = await getEscortQuotaRecordsById(currentId, {
      page,
      pageSize: quotaLogPage.value.pageSize
    })
    if (currentId !== patientId.value) return
    applyRecordPage(quotaLogPage, res)
    quotaLogCount.value = quotaLogPage.value.total
  } catch {
    if (currentId === patientId.value) {
      applyRecordPage(quotaLogPage, createRecordPage(quotaLogPage.value.pageSize))
      quotaLogCount.value = 0
    }
  } finally {
    if (currentId === patientId.value) quotaLogLoading.value = false
  }
}

const refreshQuotaLogSummary = async () => {
  if (!patientId.value) return
  const currentId = patientId.value
  try {
    const res = await getEscortQuotaRecordsById(currentId, { page: 1, pageSize: 20 })
    if (currentId !== patientId.value) return
    const page = toPage(res)
    quotaLogs.value = page.list
    quotaLogCount.value = page.total
  } catch {
    if (currentId === patientId.value) {
      quotaLogs.value = []
      quotaLogCount.value = 0
    }
  }
  if (currentId === patientId.value && quotaLogDialogVisible.value) {
    loadQuotaLogs(quotaLogPage.value.page || 1)
  }
}

const onEditQuota = async () => {
  emit('edit-quota', patient.value)
  if (!patientId.value) {
    ElMessage.warning('未获取到用户 id，无法修改陪诊次数')
    return
  }
  quotaDialogVisible.value = true
}

const submitQuota = async () => {
  await quotaFormRef.value.validate()
  const nextQuota = Number(quotaForm.quota)
  if (nextQuota === remainingQuota.value) {
    ElMessage.warning('修改后次数与当前次数一致，无需提交')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认将「${patientName.value}」的剩余陪诊次数修改为 ${nextQuota} 次吗？提交后将同步给所属驻点角色。`,
      '二次确认',
      {
        confirmButtonText: '确认修改',
        cancelButtonText: '取消',
        type: 'warning',
        closeOnClickModal: false
      }
    )
  } catch {
    return
  }
  quotaSubmitting.value = true
  try {
    await updatePatientEscortQuotaById(patientId.value, nextQuota)
    quotaOverride.value = nextQuota
    ElMessage.success('剩余陪诊次数修改成功')
    closeQuotaDialog()
    await refreshQuotaLogSummary()
  } catch (error) {
    ElMessage.error(error?.message || '剩余陪诊次数修改失败')
  } finally {
    quotaSubmitting.value = false
  }
}
const onChangeLog = () => {
  emit('change-log', { record: patient.value, logs: serviceRelations.value.logs, quotaLogs: quotaLogs.value })
  quotaLogDialogVisible.value = true
  quotaLogPage.value = createRecordPage(QUOTA_LOG_PAGE_SIZE)
  loadQuotaLogs(1)
}
const onQuotaLogPageChange = (page) => loadQuotaLogs(page)
const onQuotaLogDialogClose = () => {
  quotaLogDialogVisible.value = false
  quotaLogPage.value = createRecordPage(QUOTA_LOG_PAGE_SIZE)
}
const quotaText = (value) => (isMissing(value) ? '-' : `${value}次`)
const onOpenCallRecord = () => {
  emit('openCallRecord', patient.value)
  if (callRecordUnSupport) return
  callDialogVisible.value = true
  callDialogPage.value = createRecordPage(DIALOG_PAGE_SIZE)
  loadDialogRecordPage(true, 1)
}
const onOpenEscortServiceRecord = () => {
  emit('openEscortServiceRecord', patient.value)
  if (escortServiceUnSupport) return
  visitDialogVisible.value = true
  visitDialogPage.value = createRecordPage(DIALOG_PAGE_SIZE)
  loadDialogRecordPage(false, 1)
}
const onCallDialogClose = () => {
  callDialogVisible.value = false
  callDialogPage.value = createRecordPage(DIALOG_PAGE_SIZE)
}
const onVisitDialogClose = () => {
  visitDialogVisible.value = false
  visitDialogPage.value = createRecordPage(DIALOG_PAGE_SIZE)
}
const onCallPageChange = (page) => loadServiceRecordPage('CALL', page)
const onVisitPageChange = (page) => loadServiceRecordPage('VISIT', page)
const onCallDialogPageChange = (page) => loadDialogRecordPage(true, page)
const onVisitDialogPageChange = (page) => loadDialogRecordPage(false, page)

const callStatusText = (status) => CALL_STATUS_TEXT[status] || displayText(status)
const callStatusType = (status) => {
  if (status === 'SUCCESS') return 'success'
  if (status === 'FAILED') return 'danger'
  return 'info'
}

const enumText = (map, value, fallbackText = '') => {
  if (isMissing(value)) return '-'
  return map[value] || fallbackText || displayText(value)
}

const callFailText = (value) => enumText(CALL_FAIL_TEXT, value)

const listText = (value) => {
  if (Array.isArray(value)) return value.length ? value.map((item) => displayText(item)).join('、') : '-'
  return displayText(value)
}

const formatDuration = (durationSec) => {
  if (durationSec === undefined || durationSec === null || durationSec === '') return '-'
  const totalSeconds = Number(durationSec)
  if (!Number.isFinite(totalSeconds)) return displayText(durationSec)
  if (totalSeconds < 60) return `${totalSeconds} 秒`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return seconds ? `${minutes} 分 ${seconds} 秒` : `${minutes} 分`
}

const callContent = (item) => pickText(item.recordRemark, item.followUpDemand)

const callRecordNo = (item) =>
  pickText(item.recordNo, item.serviceRecordNo, item.recordCode, item.callId, item.id)

const callDialogRows = (item) => [
  { label: '通话状态', value: callStatusText(item.callStatus), wide: true },
  { label: '通话时间', value: formatTime(item.createTime, true) },
  { label: '客服人员', value: displayText(item.csName) },
  { label: '通话时长', value: formatDuration(item.durationSec) },
  { label: '虚拟号码', value: displayText(item.virtualNumber) },
  { label: '下次回访', value: formatTime(item.nextFollowDate) },
  { label: '沟通内容', value: displayText(item.recordRemark), wide: true },
  { label: '回访需求', value: displayText(item.followUpDemand), wide: true },
  { label: '用药情况', value: displayText(item.medicationStatus), wide: true },
  { label: '康复情况', value: displayText(item.recoveryStatus), wide: true },
  { label: '依从性', value: displayText(item.complianceStatus), wide: true },
  { label: '核心要素', value: listText(item.coreElements), wide: true },
  { label: '注意事项', value: listText(item.precautions), wide: true },
  { label: '存在问题', value: listText(item.problems), wide: true },
  { label: '服务包反馈', value: displayText(item.servicePackageFeedback), wide: true },
  { label: '复购意向', value: displayText(item.repurchaseIntent), wide: true },
  { label: 'IVR 满意度', value: displayText(item.ivrSatisfaction), wide: true },
  { label: '改进建议', value: displayText(item.improvementSuggestion), wide: true },
  { label: '其他需求', value: displayText(item.otherDemand), wide: true },
  { label: '失败原因', value: callFailText(item.failReason), wide: true },
  { label: '客服备注', value: displayText(item.csRemark), wide: true },
  { label: '现场打卡', value: '无需现场打卡', wide: true },
  { label: '现场照片', value: '无', wide: true },
  { label: '记录编号', value: callRecordNo(item), wide: true }
]

const visitStatusText = (status) => TASK_STATUS_TEXT[status] || displayText(status)
const visitStatusType = (status) => {
  if (status === 'COMPLETED') return 'success'
  if (status === 'INCOMPLETE') return 'warning'
  return 'info'
}

const serviceTypeText = (item) => {
  const value = firstValue(
    item.serviceTypeText,
    item.serviceTypeLabel,
    item.booking?.serviceTypeLabel,
    item.booking?.serviceTypeText,
    item.serviceType,
    item.booking?.serviceType
  )
  return value === '' ? '-' : SERVICE_TYPE_TEXT[value] || String(value)
}

const visitTime = (item) => {
  const date = firstValue(item.checkoutAt, item.createTime, item.booking?.serviceDate)
  if (!date) return '-'
  const period = PERIOD_TEXT[item.booking?.period]
  return period ? `${formatTime(date)} ${period}` : formatTime(date)
}

const visitCaregiver = (item) =>
  pickText(
    item.caregiverName,
    item.operatorName,
    item.caregiverInfo?.name,
    item.caregiver?.name,
    item.booking?.caregiverName
  )

const visitLocation = (item) =>
  pickText(
    item.hospitalName,
    item.serviceAreaName,
    item.departmentName,
    item.booking?.hospitalName,
    item.booking?.serviceAreaName,
    item.booking?.departmentName,
    item.locationCheck?.address,
    item.checkins?.[0]?.address
  )

const visitSummary = (item) =>
  pickText(
    item.content,
    item.recoveryDescription,
    item.specialFeedback,
    item.booking?.remark
  )

const visitCheckinCount = (item) =>
  Array.isArray(item.checkins) ? item.checkins.length : item.locationCheck ? 1 : 0

const bookingStatusText = (item) =>
  enumText(BOOKING_STATUS_TEXT, firstValue(item.booking?.status, item.status))

const otherSituationText = (item) =>
  enumText(OTHER_SITUATION_TEXT, item.otherSituation)

const sourceText = (item) =>
  enumText(SOURCE_TEXT, firstValue(item.source, item.booking?.source))

const checkinTypeText = (type) => enumText(CHECKIN_TYPE_TEXT, type)

const normalizePhoto = (photo) => {
  if (isMissing(photo)) return ''
  const url = typeof photo === 'string' ? photo : photo?.url || photo?.path || photo?.fileUrl
  return url ? resolveFileUrl(url) : ''
}

const toPhotoArray = (value) => {
  if (isMissing(value)) return []
  return (Array.isArray(value) ? value : [value]).map(normalizePhoto).filter(Boolean)
}

const visitPhotos = (item) => {
  const photos = [
    ...toPhotoArray(item.photoCheck?.photos),
    ...toPhotoArray(item.photos),
    ...(Array.isArray(item.checkins) ? item.checkins.flatMap((checkin) => toPhotoArray(checkin.photos)) : [])
  ]
  return Array.from(new Set(photos))
}

const visitCheckins = (item) => {
  const checkins = Array.isArray(item.checkins) ? [...item.checkins] : []
  if (!checkins.length && item.locationCheck) {
    checkins.push({
      type: item.locationCheck.checkOutAt ? 'FINISH' : 'ARRIVE',
      address: item.locationCheck.address,
      latitude: item.locationCheck.latitude,
      longitude: item.locationCheck.longitude,
      createTime: item.locationCheck.checkedAt || item.locationCheck.checkOutAt,
      capturedAt: item.locationCheck.capturedAt
    })
  }
  return checkins
}

const checkinLocation = (checkin) =>
  pickText(checkin.address, checkin.latitude !== undefined && checkin.longitude !== undefined
    ? `${checkin.latitude}, ${checkin.longitude}`
    : '')

const visitServiceTime = (item) => {
  const booking = item.booking || {}
  const date = firstValue(booking.serviceDate, item.checkoutAt, item.createTime)
  if (isMissing(date)) return '-'
  const period = PERIOD_TEXT[booking.period]
  const startTime = firstValue(booking.startTime)
  const endTime = firstValue(booking.endTime)
  const range = startTime && endTime ? `${startTime}-${endTime}` : ''
  return [formatTime(date), period, range].filter(Boolean).join(' ')
}

const visitServiceContent = (item) =>
  pickText(
    item.serviceContent,
    item.content,
    item.recoveryDescription,
    item.specialFeedback,
    item.booking?.remark
  )

const visitRecordNo = (item) =>
  pickText(item.recordNo, item.serviceRecordNo, item.recordCode, item.id)

const visitNoticeText = computed(() =>
  pickText(patient.value.precautions, patient.value.specialNotes, patient.value.attentionNotes)
)

const footerActions = [
  { key: 'view-detail', label: '查看详情', icon: View },
  { key: 'edit-doctor', label: '修改绑定主治医生', icon: Edit },
  { key: 'group-manage', label: '健康管理群管理', icon: ChatDotRound },
  { key: 'service-relation', label: '服务关系', icon: Connection },
  { key: 'view-communications', label: '查看沟通记录', icon: ChatRound },
  { key: 'attachment-manage', label: '附件管理', icon: Folder }
]
const onFooter = (action) => emit(action.key, patient.value)
</script>

<template>
  <div class="customer-row-detail">
    <section class="detail-card">
      <h3 class="section-title">
        <el-icon>
          <UserFilled />
        </el-icon>
        基础信息
      </h3>
      <el-row :gutter="10" class="base-grid">
        <el-col v-for="item in baseInfo" :key="item.key" :span="6">
          <div class="info-item">
            <span class="info-label">{{ item.label }}</span>
            <template v-if="item.key === 'health'">
              <el-tag :type="healthTagType" effect="light" size="small">
                {{ healthStatusText(patient.healthStatus) }}
              </el-tag>
            </template>
            <span v-else class="info-value">{{ item.value }}</span>
          </div>
        </el-col>
      </el-row>
    </section>

    <section class="detail-card risk-card" v-loading="loading.risk">
      <div class="risk-head">
        <el-icon class="risk-heart">
          <WarningFilled />
        </el-icon>
        <span class="risk-desc">{{ riskDescription }}</span>
      </div>
      <div class="metric-grid" v-loading="loading.metric">
        <div v-for="metric in metricList" :key="metric.label" class="metric-tag">
          <span class="metric-label">{{ metric.label }}</span>
          <span class="metric-value" :class="{ 'metric-empty': metric.value === '-' }">{{ metric.value }}</span>
        </div>
      </div>
    </section>

    <section class="detail-card service-card" v-loading="loading.service || loading.communication">
      <el-row :gutter="16">
        <el-col :span="12">
          <div class="chat-panel">
            <h3 class="section-title">
              <el-icon>
                <Service />
              </el-icon>
              服务与沟通概况
            </h3>
            <ul class="service-list">
              <li>
                <span class="info-label">主治医生</span>
                <span class="info-value">{{ doctorName }}</span>
              </li>
              <li>
                <span class="info-label">服务客服</span>
                <span class="info-value">{{ csName }}</span>
              </li>
              <li>
                <span class="info-label">服务陪诊师</span>
                <span class="info-value">{{ caregiverName }}</span>
              </li>
              <li>
                <span class="info-label">剩余陪诊次数</span>
                <span class="info-value quota-value">{{ remainingQuota }} 次</span>
                <el-button link type="primary" size="small" @click="onEditQuota">修改</el-button>
              </li>
              <li>
                <span class="info-label">变更记录</span>
                <el-button link type="primary" size="small" @click="onChangeLog">
                  查看变更记录（{{ quotaLogCount }}）
                  <el-icon class="link-icon">
                    <ArrowRight />
                  </el-icon>
                </el-button>
              </li>
            </ul>
          </div>

        </el-col>
        <el-col :span="12">
          <div class="chat-panel">
            <div class="chat-head">
              <span class="chat-title">
                <el-icon>
                  <Bell />
                </el-icon>
                最近沟通
              </span>
              <el-badge v-if="unreadCount > 0" :value="'未读消息' + unreadCount + '条'" class="unread-badge" />
            </div>
            <template v-if="latestCommunication">
              <div class="chat-time">{{ formatTime(latestCommunication.time) }}</div>
              <div class="chat-operator">客服：{{ displayText(latestCommunication.operator) }}</div>
              <div class="chat-message">{{ displayText(latestCommunication.content || latestCommunication.title) }}
              </div>
            </template>
            <el-empty v-else description="暂无沟通记录" :image-size="56" />
          </div>
        </el-col>
      </el-row>
    </section>

    <section class="detail-card service-records-card" v-loading="loading.callRecord || loading.escortService">
      <el-row :gutter="16">
        <el-col :xs="24" :sm="12">
          <div class="record-panel call-panel">
            <div class="card-head-row">
              <h3 class="section-title">
                <el-icon>
                  <Phone />
                </el-icon>
                电话回访记录
              </h3>
              <el-tooltip v-if="callRecordUnSupport" content="当前模块暂无后端接口" placement="top">
                <span>
                  <el-button size="small" link disabled>查看全部</el-button>
                </span>
              </el-tooltip>
              <el-button v-else size="small" link @click="onOpenCallRecord">查看全部</el-button>
            </div>
            <div v-if="callRecordUnSupport" class="unsupport-tip">【接口未提供】</div>
            <template v-else-if="callRecordList.length">
              <div v-for="item in callRecordList" :key="String(item.id)" class="record-item">
                <div class="record-topline">
                  <el-tag size="small" :type="callStatusType(item.callStatus)" effect="light">
                    {{ callStatusText(item.callStatus) }}
                  </el-tag>
                  <span class="record-time">{{ formatTime(item.createTime, true) }}</span>
                </div>
                <div class="record-content">{{ callContent(item) }}</div>
                <div class="record-meta">
                  <span>客服：{{ displayText(item.csName) }}</span>
                  <span>时长：{{ formatDuration(item.durationSec) }}</span>
                  <span>下次回访：{{ displayText(item.nextFollowDate) }}</span>
                </div>
                <div v-if="item.failReason" class="record-subline">失败原因：{{ displayText(item.failReason) }}</div>
              </div>
              <el-pagination v-if="callRecordTotal > callRecordPage.pageSize" small background
                layout="total, prev, pager, next" :total="callRecordTotal" :current-page="callRecordPage.page"
                :page-size="callRecordPage.pageSize" :pager-count="5" @current-change="onCallPageChange" />
            </template>
            <div v-else class="empty-tip">暂无电话回访记录</div>
          </div>
        </el-col>

        <el-col :xs="24" :sm="12">
          <div class="record-panel visit-panel">
            <div class="card-head-row">
              <h3 class="section-title">
                <el-icon>
                  <Location />
                </el-icon>
                驻点陪诊 / 上门服务
              </h3>
              <el-tooltip v-if="escortServiceUnSupport" content="当前模块暂无后端接口" placement="top">
                <span>
                  <el-button size="small" link disabled>查看全部</el-button>
                </span>
              </el-tooltip>
              <el-button v-else size="small" link @click="onOpenEscortServiceRecord">查看全部</el-button>
            </div>
            <div v-if="escortServiceUnSupport" class="unsupport-tip">【接口未提供】</div>
            <template v-else-if="escortServiceList.length">
              <div v-for="item in escortServiceList" :key="String(item.id)" class="record-item">
                <div class="record-topline">
                  <span class="record-prefix">最近一次</span>
                  <span class="record-time">{{ visitTime(item) }}</span>
                  <span class="record-dot">·</span>
                  <span class="record-type">{{ serviceTypeText(item) }}</span>
                  <el-tag size="small" :type="visitStatusType(item.taskCompleted)" effect="light">
                    {{ visitStatusText(item.taskCompleted) }}
                  </el-tag>
                </div>
                <div class="record-content">{{ visitSummary(item) }}</div>
                <div class="record-meta">
                  <span>陪诊师：{{ visitCaregiver(item) }}</span>
                  <span>地点：{{ visitLocation(item) }}</span>
                  <span>打卡：{{ visitCheckinCount(item) }} 次</span>
                </div>
              </div>
              <el-pagination v-if="escortServiceTotal > visitRecordPage.pageSize" small background
                layout="total, prev, pager, next" :total="escortServiceTotal" :current-page="visitRecordPage.page"
                :page-size="visitRecordPage.pageSize" :pager-count="5" @current-change="onVisitPageChange" />
            </template>
            <div v-else class="empty-tip">暂无驻点陪诊 / 上门服务记录</div>
          </div>
        </el-col>
      </el-row>
    </section>

    <footer class="detail-footer">
      <el-button v-for="action in footerActions" :key="action.key"
        :type="action.key === 'view-detail' ? 'primary' : 'default'" plain @click="onFooter(action)">
        <el-icon>
          <component :is="action.icon" />
        </el-icon>
        {{ action.label }}
      </el-button>
    </footer>

    <el-dialog v-model="callDialogVisible" class="service-record-dialog call-record-dialog"
      :title="`电话回访记录 · ${patientName}`" width="720px" append-to-body @close="onCallDialogClose">
      <div v-loading="dialogLoading.call" class="dialog-body">
        <template v-if="callDialogList.length">
          <article v-for="item in callDialogList" :key="String(item.id)" class="dialog-record-card call-dialog-card">
            <div class="dialog-card-head">
              <div class="dialog-title-wrap">
                <el-icon class="dialog-title-icon">
                  <Phone />
                </el-icon>
                <div>
                  <h4>电话回访记录</h4>
                  <p>{{ formatTime(item.createTime, true) }}</p>
                </div>
              </div>
              <el-tag :type="callStatusType(item.callStatus)" effect="light" size="small">
                {{ callStatusText(item.callStatus) }}
              </el-tag>
            </div>
            <el-descriptions :column="2" border size="small" class="record-descriptions">
              <el-descriptions-item v-for="row in callDialogRows(item)" :key="row.label" :label="row.label"
                :span="row.wide ? 2 : 1">
                {{ row.value }}
              </el-descriptions-item>
            </el-descriptions>
          </article>
        </template>
        <el-empty v-else description="暂无电话回访记录" :image-size="80" />
      </div>
      <template #footer>
        <div class="dialog-footer-bar">
          <el-pagination v-if="callDialogTotal > DIALOG_PAGE_SIZE" small background layout="total, prev, pager, next"
            :total="callDialogTotal" :current-page="callDialogPage.page" :page-size="callDialogPage.pageSize"
            :pager-count="5" @current-change="onCallDialogPageChange" />
          <el-button type="primary" plain @click="callDialogVisible = false">关闭</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="visitDialogVisible" class="service-record-dialog visit-record-dialog"
      :title="`陪诊 / 上门服务记录 · ${patientName}`" width="500px" append-to-body @close="onVisitDialogClose">
        <p class="dialog-intro">与小程序驻点端同步的打卡、拍照和自定义服务字段，管理员、客服、驻点均可查看。</p>
      <div class="visit-dialog-content" v-loading="dialogLoading.visit">
        <div class="visit-notice">
          <div class="visit-notice-main">
            <el-icon class="notice-icon">
              <WarningFilled />
            </el-icon>
            <div>
              <h4>注意事项</h4>
              <div>修改后会同步到小程序驻点服务页，驻点在陪诊或上门前可直接查看。</div>
              <p>{{ visitNoticeText }}</p>
            </div>
          </div>
          <el-tooltip content="注意事项修改接口未提供，暂不可编辑" placement="top">
            <span>
              <el-button size="small" disabled>修改</el-button>
            </span>
          </el-tooltip>
        </div>

        <div class="visit-scroll">
          <template v-if="visitDialogList.length">
            <article v-for="item in visitDialogList" :key="String(item.id)"
              class="dialog-record-card visit-dialog-card">
              <div class="dialog-card-head">
                <div class="dialog-title-wrap">
                  <el-icon class="dialog-title-icon visit-icon">
                    <Location />
                  </el-icon>
                  <div>
                    <h4>{{ serviceTypeText(item) }}</h4>
                    <p>{{ visitServiceTime(item) }}</p>
                  </div>
                </div>
                <el-tag :type="visitStatusType(item.taskCompleted)" effect="light" size="small">
                  {{ visitStatusText(item.taskCompleted) }}
                </el-tag>
              </div>

              <div class="visit-info-grid">
                <div><span>服务人员</span><strong>{{ visitCaregiver(item) }}</strong></div>
                <div><span>服务地点</span><strong>{{ visitLocation(item) }}</strong></div>
                <div><span>服务时间</span><strong>{{ visitServiceTime(item) }}</strong></div>
                <div><span>订单状态</span><strong>{{ bookingStatusText(item) }}</strong></div>
              </div>

              <div class="visit-section">
                <h5>服务内容</h5>
                <p>{{ visitServiceContent(item) }}</p>
              </div>

              <div class="visit-section">
                <h5>打卡记录</h5>
                <div v-if="visitCheckins(item).length" class="checkin-list">
                  <div v-for="(checkin, index) in visitCheckins(item)" :key="String(checkin.id || index)"
                    class="checkin-row">
                    <el-icon class="checkin-icon">
                      <CircleCheckFilled />
                    </el-icon>
                    <div>
                      <strong>{{ checkinTypeText(checkin.type) }}</strong>
                      <span>{{ formatTime(checkin.capturedAt || checkin.createTime, true) }}</span>
                      <p>{{ checkinLocation(checkin) }}</p>
                    </div>
                  </div>
                </div>
                <p v-else class="sub-empty">暂无打卡记录</p>
              </div>

              <div class="visit-section">
                <h5>
                  <el-icon class="section-mini-icon">
                    <Camera />
                  </el-icon>
                  现场照片（{{ visitPhotos(item).length }} 张）
                </h5>
                <div v-if="visitPhotos(item).length" class="visit-photo-grid">
                  <el-image v-for="(photo, index) in visitPhotos(item)" :key="`${String(item.id)}-${index}`"
                    :src="photo" fit="cover" class="visit-photo" :preview-src-list="visitPhotos(item)"
                    :initial-index="index" preview-teleported />
                </div>
                <p v-else class="sub-empty">无</p>
              </div>

              <div class="visit-section">
                <h5>反馈信息</h5>
                <div class="visit-feedback-grid">
                  <div><span>身体恢复情况</span><strong>{{ displayText(item.recoveryDescription) }}</strong></div>
                  <div><span>其他情况</span><strong>{{ otherSituationText(item) }}</strong></div>
                  <div><span>特殊情况反馈</span><strong>{{ displayText(item.specialFeedback) }}</strong></div>
                  <div><span>来源</span><strong>{{ sourceText(item) }}</strong></div>
                </div>
              </div>

              <div class="visit-tags">
                <el-tag size="small" effect="plain" :type="item.traceComplete ? 'success' : 'info'">
                  {{ item.traceComplete ? '留痕完整' : '留痕不完整' }}
                </el-tag>
                <el-tag size="small" effect="plain" type="warning">
                  打卡 {{ visitCheckinCount(item) }} 次
                </el-tag>
                <el-tag size="small" effect="plain" type="primary">
                  照片 {{ visitPhotos(item).length }} 张
                </el-tag>
              </div>

              <div class="visit-record-no">记录编号：{{ visitRecordNo(item) }}</div>
            </article>
          </template>
          <el-empty v-else description="暂无驻点陪诊 / 上门服务记录" :image-size="80" />
        </div>
      </div>
      <template #footer>
        <div class="dialog-footer-bar">
          <el-pagination v-if="visitDialogTotal > DIALOG_PAGE_SIZE" small background layout="total, prev, pager, next"
            :total="visitDialogTotal" :current-page="visitDialogPage.page" :page-size="visitDialogPage.pageSize"
            :pager-count="5" @current-change="onVisitDialogPageChange" />
          <el-button class="black-close" @click="visitDialogVisible = false">关闭</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="quotaDialogVisible" class="quota-edit-dialog" title="修改剩余陪诊次数" width="400px" append-to-body
      :close-on-click-modal="false" @close="closeQuotaDialog">
      <p class="quota-subtitle">仅电脑端管理员可以修改，提交前需要进行二次确认。</p>
      <el-form ref="quotaFormRef" :model="quotaForm" :rules="quotaRules" label-position="top" class="quota-form">
        <el-row :gutter="18">
          <el-col :xs="24" :sm="12">
            <el-form-item label="用户姓名">
              <el-input :model-value="patientName" disabled />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="当前剩余陪诊次数">
              <el-input :model-value="`${remainingQuota}次`" disabled />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="修改后剩余陪诊次数" prop="quota">
              <el-input-number v-model="quotaForm.quota" :min="0" :max="999" :step="1" :step-strictly="true"
                controls-position="right" class="quota-number" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="所属驻点">
              <el-input :model-value="stationName" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="修改原因" prop="reason">
              <el-input v-model="quotaForm.reason" type="textarea" :rows="4" maxlength="200" show-word-limit
                placeholder="请填写修改原因" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <div class="quota-sync-tip">
        <el-icon class="quota-sync-icon">
          <Refresh />
        </el-icon>
        <div>
          <strong>同步对象：{{ stationName }}</strong>
          <p>修改后将同步给该用户所属驻点角色，驻点角色仅可查看同步后的剩余陪诊次数。</p>
        </div>
      </div>

      <template #footer>
        <div class="quota-dialog-footer">
          <el-button @click="closeQuotaDialog">取消</el-button>
          <el-button type="primary" :loading="quotaSubmitting" @click="submitQuota">下一步</el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog v-model="quotaLogDialogVisible" class="quota-log-dialog" title="剩余陪诊次数变更记录" width="800px"
      append-to-body @close="onQuotaLogDialogClose">
      <p class="quota-log-subtitle">查看{{ patientName }}的陪诊次数修改及驻点同步记录。</p>
      <div v-loading="quotaLogLoading" class="quota-log-body">
        <div class="quota-log-summary">
          <div class="quota-log-summary-item">
            <span class="summary-label">用户姓名</span>
            <strong class="summary-value">{{ patientName }}</strong>
          </div>
          <div class="quota-log-summary-item">
            <span class="summary-label">所属驻点</span>
            <strong class="summary-value">{{ stationName }}</strong>
          </div>
          <div class="quota-log-summary-item">
            <span class="summary-label">当前剩余陪诊次数</span>
            <strong class="summary-value">{{ remainingQuota }}次</strong>
          </div>
          <div class="quota-log-summary-item">
            <span class="summary-label">最近同步时间</span>
            <strong class="summary-value">{{ latestQuotaSyncTime }}</strong>
          </div>
          <div class="quota-log-summary-item">
            <span class="summary-label">驻点同步状态</span>
            <strong class="summary-value">
              <el-tag v-if="quotaLogList.length" type="success" effect="light" size="small">
                <el-icon class="sync-tag-icon">
                  <Refresh />
                </el-icon>
                已同步
              </el-tag>
              <span v-else>-</span>
            </strong>
          </div>
        </div>

        <div class="quota-log-table-wrap">
          <el-table :data="quotaLogList" class="quota-log-table" empty-text="暂无陪诊次数变更记录">
            <el-table-column label="修改前" width="70">
              <template #default="{ row }">{{ quotaText(row.beforeQuota) }}</template>
            </el-table-column>
            <el-table-column label="修改后" width="70">
              <template #default="{ row }">{{ quotaText(row.afterQuota) }}</template>
            </el-table-column>
            <el-table-column label="修改原因" min-width="200" show-overflow-tooltip>
              <template #default="{ row }">{{ displayText(row.reason) }}</template>
            </el-table-column>
            <el-table-column label="操作人" min-width="120" show-overflow-tooltip>
              <template #default="{ row }">{{ displayText(row.operatorName) }}</template>
            </el-table-column>
            <el-table-column label="修改时间" min-width="160">
              <template #default="{ row }">{{ formatTime(row.createTime, true) }}</template>
            </el-table-column>
            <el-table-column label="同步对象" min-width="120" show-overflow-tooltip>
              <template #default>{{ stationName }}</template>
            </el-table-column>
            <el-table-column label="同步状态" width="110" align="center">
              <template #default>
                <el-tag type="success" effect="light" size="small">已同步</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="同步时间" min-width="160">
              <template #default="{ row }">{{ formatTime(row.createTime, true) }}</template>
            </el-table-column>
          </el-table>
        </div>

        <p class="quota-log-note">
          驻点角色查看此用户时仅展示当前剩余陪诊次数、最近同步时间和同步状态，不提供修改入口。
        </p>
      </div>
      <template #footer>
        <div class="dialog-footer-bar quota-log-footer-bar">
          <el-pagination v-if="quotaLogTotal > quotaLogPage.pageSize" small background
            layout="total, prev, pager, next" :total="quotaLogTotal" :current-page="quotaLogPage.page"
            :page-size="quotaLogPage.pageSize" :pager-count="5" @current-change="onQuotaLogPageChange" />
          <el-button @click="quotaLogDialogVisible = false">关闭</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.customer-row-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.detail-card {
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;
  padding: 14px 16px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 700;
  color: #111827;
}

.section-title .el-icon {
  color: #4f7cff;
}

.base-grid {
  row-gap: 10px;
}

.info-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 13px;
  line-height: 1.6;
}

.info-label {
  width:80px;
  color: #6b7280;
}

.info-value {
  color: #1f2937;
  word-break: break-all;
}

.risk-card {
  background: #fef2f2;
  border-color: #fecaca;
}

.risk-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.risk-heart {
  color: #ef4444;
  font-size: 18px;
}

.risk-desc {
  font-size: 13px;
  color: #b91c1c;
  line-height: 1.5;
}

.metric-grid {
  margin-top: 12px;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}

.metric-tag {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-height: 64px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid #fecaca;
  font-size: 12px;
}

.metric-label {
  color: #6b7280;
  white-space: nowrap;
}

.metric-value {
  color: #111827;
  font-weight: 600;
  line-height: 1.35;
  word-break: break-word;
}

.metric-empty {
  color: #9ca3af;
  font-weight: 400;
}

.service-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
    grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.service-list li {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.quota-value {
  font-weight: 700;
  color: #b45309;
}

.link-icon {
  margin-left: 2px;
}

.chat-panel {
  height: 100%;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #f9fafb;
  padding: 12px;
}

.chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.chat-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: #111827;
}

.unread-badge :deep(.el-badge__content) {
  background: #ef4444;
}

.chat-time {
  margin-top: 8px;
  font-size: 12px;
  color: #9ca3af;
}

.chat-operator {
  margin-top: 4px;
  font-size: 12px;
  color: #6b7280;
}

.chat-message {
  margin-top: 4px;
  font-size: 13px;
  color: #1f2937;
  line-height: 1.5;
  word-break: break-all;
}

.service-records-card :deep(.el-col) {
  margin-bottom: 0;
}

.record-panel {
  height: 100%;
  min-height: 150px;
  border: 1px solid #dbeafe;
  border-radius: 10px;
  background: #f8fbff;
  padding: 12px;
}

.visit-panel {
  border-color: #ede9fe;
  background: #faf7ff;
}

.card-head-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.card-head-row .section-title {
  margin-bottom: 0;
}

.record-item+.record-item {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid #e5e7eb;
}

.record-topline {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: #6b7280;
}

.record-prefix {
  color: #7c3aed;
  font-weight: 600;
}

.record-dot {
  color: #9ca3af;
}

.record-type {
  color: #4f46e5;
  font-weight: 600;
}

.record-time {
  color: #6b7280;
}

.record-content {
  margin-top: 6px;
  color: #1f2937;
  font-size: 13px;
  line-height: 1.5;
  word-break: break-all;
}

.record-meta {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  color: #6b7280;
  font-size: 12px;
}

.record-subline {
  margin-top: 6px;
  color: #b91c1c;
  font-size: 12px;
}

.unsupport-tip {
  color: #ef4444;
  font-size: 13px;
}

.empty-tip {
  color: #9ca3af;
  font-size: 13px;
  padding: 18px 0;
}

.record-panel :deep(.el-pagination) {
  margin-top: 12px;
  justify-content: flex-end;
}

.detail-footer {
  display: flex;
  flex-wrap: wrap;
  /* gap: 8px; */
  padding: 4px 2px;
}

.detail-footer .el-button .el-icon {
  margin-right: 4px;
}

@media (max-width: 900px) {
  .metric-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>

<style>
.el-dialog.service-record-dialog {
  border-radius: 12px;
  overflow: hidden;
}

.el-dialog.service-record-dialog .el-dialog__header {
  margin-right: 0;

  border-bottom: 1px solid #e5e7eb;
  background: #fff;
}

.el-dialog.service-record-dialog .el-dialog__title {
  font-size: 14px;
  font-weight: 700;
  color: #111827;
}

.el-dialog.service-record-dialog .el-dialog__body {
  padding: 16px 20px;
  color: #1f2937;
}

.el-dialog.service-record-dialog .el-dialog__footer {
  padding: 12px 20px 18px;
  border-top: 1px solid #f3f4f6;
  background: #fff;
}

.service-record-dialog .dialog-body {
  max-height: 58vh;
  overflow-y: auto;
  padding-right: 4px;
}

.service-record-dialog .dialog-record-card {
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
  padding: 14px;
}

.service-record-dialog .dialog-record-card+.dialog-record-card {
  margin-top: 14px;
}

.service-record-dialog .dialog-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.service-record-dialog .dialog-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.service-record-dialog .dialog-title-icon {
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: #eff6ff;
  color: #2563eb;
  font-size: 18px;
}

.service-record-dialog .visit-icon {
  background: #f5f3ff;
  color: #7c3aed;
}

.service-record-dialog .dialog-title-wrap h4 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}

.service-record-dialog .dialog-title-wrap p {
  margin: 3px 0 0;
  font-size: 12px;
  color: #6b7280;
}

.service-record-dialog .record-descriptions {
  margin-top: 4px;
}

.service-record-dialog .record-descriptions .el-descriptions__label {
  width: 110px;
  color: #6b7280;
  background: #f9fafb;
}

.service-record-dialog .record-descriptions .el-descriptions__content {
  color: #1f2937;
  line-height: 1.5;
  word-break: break-all;
}

.service-record-dialog .dialog-footer-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}

.service-record-dialog .dialog-footer-bar .el-pagination {
  justify-content: flex-start;
}

.service-record-dialog .visit-dialog-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.service-record-dialog .dialog-intro {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: #6b7280;
}

.service-record-dialog .visit-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border: 1px solid #fde68a;
  border-radius: 10px;
  background: #fffbeb;
  padding: 12px 14px;
}

.service-record-dialog .visit-notice-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.service-record-dialog .visit-notice-main h4 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 700;
  color: #92400e;
}
.service-record-dialog .visit-notice-main div{
  font-size: 12px;
  color: #92400e;

}
.service-record-dialog .visit-notice-main p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #78350f;
  word-break: break-all;
}

.service-record-dialog .notice-icon {
  flex: 0 0 auto;
  margin-top: 2px;
  color: #d97706;
  font-size: 18px;
}

.service-record-dialog .visit-scroll {
  max-height: 58vh;
  overflow-y: auto;
  padding-right: 4px;
}

.service-record-dialog .visit-dialog-card+.visit-dialog-card {
  margin-top: 14px;
}

.service-record-dialog .visit-info-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 14px;
}

.service-record-dialog .visit-info-grid>div {
  min-width: 0;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #f9fafb;
  padding: 10px;
}

.service-record-dialog .visit-info-grid span,
.service-record-dialog .visit-feedback-grid span {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  color: #6b7280;
}

.service-record-dialog .visit-info-grid strong,
.service-record-dialog .visit-feedback-grid strong {
  display: block;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.5;
  color: #111827;
  word-break: break-all;
}

.service-record-dialog .visit-section {
  margin-top: 14px;
}

.service-record-dialog .visit-section h5 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 700;
  color: #111827;
}

.service-record-dialog .section-mini-icon {
  color: #2563eb;
}

.service-record-dialog .visit-section p {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: #374151;
  word-break: break-all;
}

.service-record-dialog .checkin-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.service-record-dialog .checkin-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #f9fafb;
  padding: 10px;
}

.service-record-dialog .checkin-icon {
  flex: 0 0 auto;
  margin-top: 2px;
  color: #16a34a;
  font-size: 18px;
}

.service-record-dialog .checkin-row strong,
.service-record-dialog .checkin-row span,
.service-record-dialog .checkin-row p {
  display: block;
}

.service-record-dialog .checkin-row strong {
  font-size: 13px;
  color: #111827;
}

.service-record-dialog .checkin-row span {
  margin: 3px 0;
  font-size: 12px;
  color: #6b7280;
}

.service-record-dialog .checkin-row p {
  margin: 0;
  font-size: 12px;
  color: #9ca3af;
  word-break: break-all;
}

.service-record-dialog .visit-photo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 10px;
}

.service-record-dialog .visit-photo {
  width: 96px;
  height: 72px;
  border-radius: 6px;
  border: 1px solid #e5e7eb;
  background: #f9fafb;
}

.service-record-dialog .visit-feedback-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.service-record-dialog .visit-feedback-grid>div {
  min-width: 0;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fff;
  padding: 10px;
}

.service-record-dialog .visit-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.service-record-dialog .visit-record-no {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #f3f4f6;
  font-size: 12px;
  color: #6b7280;
  word-break: break-all;
}

.service-record-dialog .black-close {
  border-color: #111827;
  background: #111827;
  color: #fff;
}

.service-record-dialog .black-close:hover,
.service-record-dialog .black-close:focus {
  border-color: #374151;
  background: #374151;
  color: #fff;
}

.service-record-dialog .sub-empty {
  color: #9ca3af !important;
}

.el-dialog.quota-edit-dialog {
  border-radius: 14px;
  overflow: hidden;
}

.el-dialog.quota-edit-dialog .el-dialog__header {
  margin-right: 0;
  padding: 28px 32px 8px;
}

.el-dialog.quota-edit-dialog .el-dialog__title {
  font-size: 24px;
  font-weight: 800;
  color: #111111;
}

.el-dialog.quota-edit-dialog .el-dialog__body {
  padding: 8px 32px 20px;
}

.el-dialog.quota-edit-dialog .el-dialog__footer {
  padding: 0 32px 30px;
}

.quota-edit-dialog .quota-subtitle {
  margin: 0 0 26px;
  font-size: 18px;
  color: #8b8f99;
}

.quota-edit-dialog .quota-form :deep(.el-form-item__label) {
  margin-bottom: 10px;
  font-size: 18px;
  font-weight: 700;
  color: #1f2937;
}

.quota-edit-dialog .quota-form :deep(.el-input__wrapper),
.quota-edit-dialog .quota-form :deep(.el-textarea__inner) {
  border-radius: 10px;
  background: #f5f5f7;
  box-shadow: 0 0 0 1px #f0f0f3 inset;
}

.quota-edit-dialog .quota-form :deep(.el-input.is-disabled .el-input__inner) {
  color: #9ca3af;
  -webkit-text-fill-color: #9ca3af;
  font-size: 18px;
}

.quota-edit-dialog .quota-form :deep(.el-input-number) {
  width: 100%;
}

.quota-edit-dialog .quota-form :deep(.el-input-number .el-input__inner) {
  font-size: 18px;
  font-weight: 700;
}

.quota-edit-dialog .quota-form :deep(.el-textarea__inner) {
  min-height: 104px !important;
  padding: 14px 16px;
  font-size: 16px;
}

.quota-edit-dialog .quota-sync-tip {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  margin-top: 4px;
  border: 1px solid #bfdbfe;
  border-radius: 12px;
  background: #eff6ff;
  padding: 18px 20px;
  color: #1d4ed8;
}

.quota-edit-dialog .quota-sync-icon {
  flex: 0 0 auto;
  margin-top: 3px;
  font-size: 22px;
}

.quota-edit-dialog .quota-sync-tip strong {
  display: block;
  margin-bottom: 8px;
  font-size: 18px;
  font-weight: 700;
}

.quota-edit-dialog .quota-sync-tip p {
  margin: 0;
  font-size: 16px;
  line-height: 1.6;
}

.quota-edit-dialog .quota-dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 14px;
}

.quota-edit-dialog .quota-dialog-footer .el-button {
  min-width: 96px;
  height: 46px;
  border-radius: 10px;
  font-size: 18px;
}

.quota-edit-dialog .quota-dialog-footer .el-button--primary {
  border-color: #030712;
  background: #030712;
}

.quota-edit-dialog .quota-dialog-footer .el-button--primary:hover,
.quota-edit-dialog .quota-dialog-footer .el-button--primary:focus {
  border-color: #1f2937;
  background: #1f2937;
}

.el-dialog.quota-log-dialog {
  border-radius: 14px;
  overflow: hidden;
}

.el-dialog.quota-log-dialog .el-dialog__header {
  margin-right: 0;
  padding: 24px 28px 10px;
}

.el-dialog.quota-log-dialog .el-dialog__title {
  font-size: 15px;
  font-weight: 800;
  color: #111827;
}

.el-dialog.quota-log-dialog .el-dialog__body {
  padding: 8px 28px 18px;
  color: #1f2937;
}

.el-dialog.quota-log-dialog .el-dialog__footer {
  padding: 12px 28px 22px;
  border-top: 1px solid #f3f4f6;
  background: #fff;
}

.quota-log-dialog .quota-log-subtitle {
  margin: 0 0 18px;
  font-size: 14px;
  color: #6b7280;
}

.quota-log-dialog .quota-log-summary {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 18px;
  border: 1px solid #a7f3d0;
  border-radius: 12px;
  background: #ecfdf5;
  padding: 18px 20px;
}

.quota-log-dialog .quota-log-summary-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.quota-log-dialog .summary-label {
  font-size: 13px;
  color: #6b7280;
}

.quota-log-dialog .summary-value {
  font-size: 13px;
  font-weight: 700;
  color: #111827;
  word-break: break-all;
}

.quota-log-dialog .summary-value .el-tag {
  display: inline-flex;
  align-items: center;
}

.quota-log-dialog .sync-tag-icon {
  margin-right: 4px;
}

.quota-log-dialog .quota-log-table-wrap {
  overflow-x: auto;
}

.quota-log-dialog .quota-log-table {
  width: 100%;
  border-radius: 10px;
}

.quota-log-dialog .quota-log-table :deep(.el-table__header-wrapper th) {
  background: #f9fafb;
  color: #374151;
  font-weight: 700;
}

.quota-log-dialog .quota-log-table :deep(.cell) {
  word-break: break-word;
}

.quota-log-dialog .quota-log-note {
  margin: 14px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: #9ca3af;
}

.quota-log-dialog .quota-log-footer-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}

.quota-log-dialog .quota-log-footer-bar .el-pagination {
  justify-content: flex-start;
}

.quota-log-dialog .quota-log-footer-bar .el-button {
  min-width: 88px;
  border-radius: 10px;
}

@media (max-width: 768px) {
  .el-dialog.service-record-dialog {
    width: calc(100vw - 24px) !important;
  }

  .el-dialog.quota-edit-dialog {
    width: calc(100vw - 24px) !important;
  }

  .el-dialog.quota-log-dialog {
    width: calc(100vw - 24px) !important;
  }

  .service-record-dialog .visit-info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .quota-log-dialog .quota-log-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {

  .el-dialog.quota-edit-dialog .el-dialog__header,
  .el-dialog.quota-edit-dialog .el-dialog__body,
  .el-dialog.quota-edit-dialog .el-dialog__footer {
    padding-left: 18px;
    padding-right: 18px;
  }

  .el-dialog.quota-edit-dialog .el-dialog__title {
    font-size: 20px;
  }

  .quota-edit-dialog .quota-subtitle,
  .quota-edit-dialog .quota-form :deep(.el-form-item__label),
  .quota-edit-dialog .quota-sync-tip strong {
    font-size: 15px;
  }

  .service-record-dialog .dialog-card-head,
  .service-record-dialog .visit-notice,
  .service-record-dialog .dialog-footer-bar {
    align-items: stretch;
    flex-direction: column;
  }

  .service-record-dialog .visit-info-grid,
  .service-record-dialog .visit-feedback-grid {
    grid-template-columns: 1fr;
  }

  .service-record-dialog .visit-photo {
    width: 100%;
    height: 150px;
  }
}
</style>
