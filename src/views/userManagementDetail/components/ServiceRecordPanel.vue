<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Camera,
  ChatLineSquare,
  Clock,
  Location,
  Phone,
  Picture,
  User
} from '@element-plus/icons-vue'
import { getPatientsServiceRecordsById } from '../../../api/index.js'
import {
  MISSING_TEXT,
  formatDate,
  formatTime,
  isEmptyValue,
  isFieldMissing,
  normalizePhotoList,
  safeParseJson,
  toPage
} from '../../../utils/index.js'

const FILTER_OPTIONS = [
  { label: '全部', value: 'ALL' },
  { label: '电话回访', value: 'CALL' },
  { label: '上门服务', value: 'VISIT' }
]

const CALL_STATUS_TEXT = {
  SUCCESS: '已接通',
  SUCCEEDED: '已接通',
  FAILED: '未接通',
  FAIL: '未接通',
  NO_ANSWER: '未接通'
}

const TASK_STATUS_TEXT = {
  COMPLETED: '服务完成',
  INCOMPLETE: '服务未完成'
}

const CHECKIN_TYPE_TEXT = {
  ARRIVE: '到达打卡',
  CHECK_IN: '到达打卡',
  FINISH: '完成打卡',
  CHECK_OUT: '完成打卡'
}

const props = defineProps({
  patientId: {
    type: [String, Number],
    default: ''
  }
})

const activeType = ref('ALL')
const loading = ref(false)
const callList = ref([])
const visitList = ref([])
const callTotal = ref(0)
const visitTotal = ref(0)
const viewerVisible = ref(false)
const viewerUrls = ref([])
const viewerIndex = ref(0)
let requestSeq = 0

const showCallSection = computed(() => ['ALL', 'CALL'].includes(activeType.value))
const showVisitSection = computed(() => ['ALL', 'VISIT'].includes(activeType.value))
const unifiedEmpty = computed(() => {
  if (loading.value) return false
  if (activeType.value === 'CALL') return !callList.value.length
  if (activeType.value === 'VISIT') return !visitList.value.length
  return !callList.value.length && !visitList.value.length
})

const firstDefined = (...values) => values.find((value) => value !== undefined)
const firstPresent = (...values) =>
  values.find((value) => value !== undefined && value !== null && value !== '')
const missingClass = (value) => ({ missing: isFieldMissing(value) })

const fieldText = (value, formatter) => {
  if (isFieldMissing(value)) return MISSING_TEXT
  if (isEmptyValue(value)) return '暂无'
  return formatter ? formatter(value) : String(value)
}

const enumText = (map, value, fallback = '') => {
  if (isFieldMissing(value)) return MISSING_TEXT
  if (isEmptyValue(value)) return '暂无'
  return map[value] || fallback || String(value)
}

const recordId = (item) => {
  const id = item?.id
  return id === undefined || id === null || id === '' ? '' : String(id)
}

const callStatusType = (status) => {
  if (status === 'SUCCESS' || status === 'SUCCEEDED') return 'success'
  if (status === 'FAILED' || status === 'FAIL' || status === 'NO_ANSWER') return 'danger'
  return 'info'
}

const visitStatusType = (status) => {
  if (status === 'COMPLETED') return 'success'
  if (status === 'INCOMPLETE') return 'warning'
  return 'info'
}

const formatDuration = (value) => {
  if (isFieldMissing(value)) return MISSING_TEXT
  if (isEmptyValue(value)) return '暂无'
  const totalSeconds = Number(value)
  if (!Number.isFinite(totalSeconds)) return String(value)
  if (totalSeconds < 60) return `${totalSeconds}秒`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return seconds ? `${minutes}分${seconds}秒` : `${minutes}分钟`
}

const checkinTimeValue = (checkin) => {
  const raw = firstPresent(
    checkin?.capturedAt,
    checkin?.createTime,
    checkin?.checkinTime,
    checkin?.checkedAt,
    checkin?.checkOutAt
  )
  if (raw === undefined) return 0
  if (typeof raw === 'number') return raw
  const time = new Date(String(raw).replace(' ', 'T')).getTime()
  return Number.isFinite(time) ? time : 0
}

const checkinsOf = (item) => {
  if (!item) return []
  let checkins = item.checkins
  if (typeof checkins === 'string') checkins = safeParseJson(checkins, [])

  let list = Array.isArray(checkins)
    ? checkins
    : checkins && typeof checkins === 'object'
      ? [checkins]
      : []

  list = list.filter(Boolean)
  if (!list.length && item.locationCheck) {
    list.push({
      type: item.locationCheck.checkOutAt ? 'FINISH' : 'ARRIVE',
      address: item.locationCheck.address,
      latitude: item.locationCheck.latitude,
      longitude: item.locationCheck.longitude,
      capturedAt: item.locationCheck.checkedAt || item.locationCheck.checkOutAt,
      photos: item.locationCheck.photos
    })
  }
  return list
}

const latestCheckin = (item) => {
  const checkins = checkinsOf(item)
  if (!checkins.length) return null
  return [...checkins].sort((a, b) => checkinTimeValue(b) - checkinTimeValue(a))[0]
}

const checkinTypeText = (type) => enumText(CHECKIN_TYPE_TEXT, type, '现场打卡')

const checkinNeedText = (item) => {
  const checkin = latestCheckin(item)
  if (!checkin) return '无需现场打卡'
  return `需要现场打卡（${checkinTypeText(checkin.type)}）`
}

const latestCheckinText = (item) => {
  const checkin = latestCheckin(item)
  if (!checkin) return '暂无'
  const timeValue = firstPresent(
    checkin.capturedAt,
    checkin.createTime,
    checkin.checkinTime,
    checkin.checkedAt
  )
  return `${checkinTypeText(checkin.type)} · ${fieldText(timeValue, (value) => formatTime(value, true))}`
}

const visitPhotos = (item) => {
  const checkin = latestCheckin(item)
  return checkin ? normalizePhotoList(checkin.photos || []) : []
}

const visitLocationValue = (item) => {
  const checkin = latestCheckin(item)
  return firstDefined(checkin?.address, item.locationCheck?.address)
}

const visitCaregiverValue = (item) =>
  firstDefined(
    item.caregiverName,
    item.operatorName,
    item.caregiverInfo?.name,
    item.caregiver?.name,
    item.booking?.caregiverName
  )

const visitTimeValue = (item) => {
  const checkin = latestCheckin(item)
  return firstDefined(
    checkin?.capturedAt,
    checkin?.createTime,
    item.checkoutAt,
    item.createTime,
    item.booking?.serviceDate
  )
}

const serviceDurationValue = (item) => {
  const checkins = checkinsOf(item)
  const arrive = checkins
    .filter((checkin) => ['ARRIVE', 'CHECK_IN'].includes(checkin.type))
    .sort((a, b) => checkinTimeValue(a) - checkinTimeValue(b))[0]
  const finish = checkins
    .filter((checkin) => ['FINISH', 'CHECK_OUT'].includes(checkin.type))
    .sort((a, b) => checkinTimeValue(b) - checkinTimeValue(a))[0]

  if (arrive && finish) {
    return Math.max(0, Math.floor((checkinTimeValue(finish) - checkinTimeValue(arrive)) / 1000))
  }

  const checkedAt = firstPresent(item.locationCheck?.checkedAt)
  const checkOutAt = firstPresent(item.locationCheck?.checkOutAt)
  if (checkedAt && checkOutAt) {
    const start = new Date(String(checkedAt).replace(' ', 'T')).getTime()
    const end = new Date(String(checkOutAt).replace(' ', 'T')).getTime()
    if (Number.isFinite(start) && Number.isFinite(end)) {
      return Math.max(0, Math.floor((end - start) / 1000))
    }
  }

  return firstDefined(item.serviceDurationSec, item.durationSec, item.serviceDuration)
}

const callNameValue = (item) => firstDefined(item.csName, item.operatorName, item.staffName)
const callTimeValue = (item) => firstDefined(item.createTime, item.callTime, item.recoveryTime)
const callDurationValue = (item) =>
  firstDefined(item.durationSec, item.callDurationSec, item.duration)
const nextFollowValue = (item) => firstDefined(item.nextFollowDate, item.nextFollowTime)

async function loadRecords() {
  if (!props.patientId) {
    callList.value = []
    visitList.value = []
    callTotal.value = 0
    visitTotal.value = 0
    return
  }

  const id = String(props.patientId)
  const seq = ++requestSeq
  loading.value = true
  try {
    const res = await getPatientsServiceRecordsById(id, {
      type: activeType.value,
      page: 1,
      pageSize: 20
    })
    if (seq !== requestSeq || id !== String(props.patientId)) return

    const callPage = toPage(res?.callRecords)
    const visitPage = toPage(res?.visitRecords)
    callList.value = activeType.value === 'VISIT' ? [] : callPage.list
    visitList.value = activeType.value === 'CALL' ? [] : visitPage.list
    callTotal.value = activeType.value === 'VISIT' ? 0 : callPage.total
    visitTotal.value = activeType.value === 'CALL' ? 0 : visitPage.total
  } catch (err) {
    if (seq === requestSeq && id === String(props.patientId)) {
      callList.value = []
      visitList.value = []
      callTotal.value = 0
      visitTotal.value = 0
      ElMessage.error(err?.message || '服务记录加载失败')
    }
  } finally {
    if (seq === requestSeq && id === String(props.patientId)) {
      loading.value = false
    }
  }
}

function openPhotos(urls) {
  if (!urls.length) return
  viewerUrls.value = urls
  viewerIndex.value = 0
  viewerVisible.value = true
}

watch(() => props.patientId, () => loadRecords())
watch(activeType, () => loadRecords())
onMounted(loadRecords)
</script>
