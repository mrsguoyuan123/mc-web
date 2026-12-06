<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ArrowLeft, ArrowRight, Refresh, Plus, Cellphone, PhoneFilled } from '@element-plus/icons-vue'
import {
  getEscortBookings,
  createEscortBooking,
  getStaffPage,
  getPatientPage,
  getDictHospitalPage,
  getDictDepartmentList
} from '../../../api/index.js'
import { MISSING_TEXT, isMissing, missingClass } from '../../../utils/index.js'

// 预约状态文案/标签
const STATUS_META = {
  WAIT_ACCEPT: { label: '待接单', type: 'warning' },
  CONFIRMED: { label: '待服务', type: 'primary' },
  IN_SERVICE: { label: '服务中', type: 'success' },
  COMPLETED: { label: '已服务', type: 'success' },
  CANCELLED: { label: '已取消', type: 'info' }
}
const PERIOD_TIME = { MORNING: '9-11', AFTERNOON: '14-16', FULLDAY: '9-16' }


// 协助新增弹窗：服务类型（仅 4 类陪诊，不含上门协助）
const SERVICE_TYPE_OPTIONS = [
  { value: 'HOSPITAL_ESCORT', label: '院内陪诊' },
  { value: 'FOLLOW_UP_ESCORT', label: '复诊陪诊' },
  { value: 'EXAM_ESCORT', label: '检查陪同' },
  { value: 'MEDICATION_PICKUP', label: '取药陪同' }
]

// 协助新增弹窗：预约状态
const BOOKING_STATUS_OPTIONS = [
  { value: 'WAIT_ACCEPT', label: '待确认' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'IN_SERVICE', label: '进行中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

// 协助新增上门：固定服务类型与可选状态
const HOME_SERVICE_TYPE = 'HOME_ASSIST'
const HOME_STATUS_OPTIONS = [
  { value: 'WAIT_ACCEPT', label: '待确认' },
  { value: 'CONFIRMED', label: '已确认' }
]

const loading = ref(false)
const bookings = ref([])

// 字典数据
const caregiverOptions = ref([])
const patientOptions = ref([])
const hospitalOptions = ref([])
const departmentOptions = ref([])
const caregiverMap = ref({})
const patientMap = ref({})
const hospitalMap = ref({})
const departmentMap = ref({})

// 周历锚点（本周一 00:00）
const weekAnchor = ref(getMonday(new Date()))
function getMonday(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const day = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - day)
  return d
}
const weekDays = computed(() =>
  Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekAnchor.value)
    d.setDate(d.getDate() + i)
    return d
  })
)
const fmtDate = (date) => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
const weekRangeText = computed(() => {
  const start = weekDays.value[0]
  const end = weekDays.value[6]
  return `${start.getMonth() + 1}月${start.getDate()}日—${end.getMonth() + 1}月${end.getDate()}日`
})
const goPrevWeek = () => { const d = new Date(weekAnchor.value); d.setDate(d.getDate() - 7); weekAnchor.value = d; fetchBookings() }
const goNextWeek = () => { const d = new Date(weekAnchor.value); d.setDate(d.getDate() + 7); weekAnchor.value = d; fetchBookings() }
const goThisWeek = () => { weekAnchor.value = getMonday(new Date()); fetchBookings() }

const bookingsByDate = computed(() => {
  const map = {}
  weekDays.value.forEach((d) => { map[fmtDate(d)] = [] })
  bookings.value.forEach((item) => {
    if (map[item.serviceDate]) map[item.serviceDate].push(item)
  })
  return map
})

// 接口字段展示约定：字段不存在→红色「接口未提供」；存在但 null/''→「-」；有效值→原值。
// 解析结果 { text, missing }：missing 仅当接口未返回该字段（hasOwnProperty=false）。
const resolveDisplayField = (apiValue, hasApiField, fallbackValue) => {
  if (hasApiField) return { text: isMissing(apiValue) ? '-' : String(apiValue), missing: false }
  if (!isMissing(fallbackValue)) return { text: String(fallbackValue), missing: false }
  return { text: MISSING_TEXT, missing: true }
}

const bookingPatientField = (item) => {
  const hasField = Object.prototype.hasOwnProperty.call(item, 'patientId')
  return resolveDisplayField(item.patientId, hasField, patientMap.value[String(item.patientId)]?.name)
}

const bookingPeriodField = (item) => {
  const hasField = Object.prototype.hasOwnProperty.call(item, 'period')
  const text = isMissing(item.period) ? '-' : (PERIOD_TIME[item.period] || String(item.period))
  return { text, missing: !hasField }
}

const serviceAreaNameField = (item) =>
  resolveDisplayField(
    item.serviceAreaName,
    Object.prototype.hasOwnProperty.call(item, 'serviceAreaName'),
    caregiverMap.value[String(item.caregiverId)]?.levelOrArea
  )

const departmentNameField = (item) =>
  resolveDisplayField(
    item.departmentName,
    Object.prototype.hasOwnProperty.call(item, 'departmentName'),
    departmentMap.value[String(item.departmentId)]?.name
  )

const hospitalNameField = (item) =>
  resolveDisplayField(
    item.hospitalName,
    Object.prototype.hasOwnProperty.call(item, 'hospitalName'),
    hospitalMap.value[String(item.hospitalId)]?.name
  )

// 内容说明：接口 remark 缺失时回退科室，再回退默认「陪诊服务」
const bookingContentField = (item) => {
  if (!isMissing(item.remark)) return { text: String(item.remark), missing: false }
  const dept = departmentNameField(item)
  if (dept.text !== '-' && dept.text !== MISSING_TEXT) return { text: dept.text, missing: false }
  return { text: '陪诊服务', missing: false }
}
 

// 筛选
const keyword = ref('')
const filterCaregiverId = ref('')
const filterStatus = ref('')
const filteredBookings = computed(() => {
  const word = keyword.value.trim()
  return bookings.value.filter((item) => {
    const patient = patientMap.value[String(item.patientId)]
    const caregiver = caregiverMap.value[String(item.caregiverId)]
    const matchWord =
      !word ||
      [
        patient?.name,
        caregiver?.name,
        serviceAreaNameField(item).text,
        hospitalNameField(item).text,
        departmentNameField(item).text
      ]
        .filter(Boolean)
        .some((value) => String(value).includes(word))
    const matchCaregiver = !filterCaregiverId.value || String(item.caregiverId) === String(filterCaregiverId.value)
    const matchStatus = !filterStatus.value || item.status === filterStatus.value
    return matchWord && matchCaregiver && matchStatus
  })
})
const visibleBookingsByDate = computed(() => {
  const map = {}
  weekDays.value.forEach((d) => { map[fmtDate(d)] = [] })
  filteredBookings.value.forEach((item) => {
    if (map[item.serviceDate]) map[item.serviceDate].push(item)
  })
  return map
})

// 顶部统计（基于本周数据）
const stats = computed(() => {
  const weekList = bookings.value.filter((item) => bookingsByDate.value[item.serviceDate])
  return [
    { label: '本周陪诊预约', value: weekList.length },
    { label: '待接单', value: weekList.filter((b) => b.status === 'WAIT_ACCEPT').length, warn: true },
    { label: '今日服务中 / 待服务', value: weekList.filter((b) => ['IN_SERVICE', 'CONFIRMED'].includes(b.status)).length, primary: true },
    { label: '管理员协助预约', value: weekList.filter((b) => b.source === 'ADMIN').length, purple: true }
  ]
})

const fetchDictionaries = async () => {
  const [caregiverRes, patientRes, hospitalRes] = await Promise.all([
    getStaffPage({ personType: 'CAREGIVER', page: 1, pageSize: 100 }).catch(() => ({ list: [] })),
    getPatientPage({ page: 1, pageSize: 100 }).catch(() => ({ list: [] })),
    getDictHospitalPage({ page: 1, pageSize: 100, status: 1 }).catch(() => ({ list: [] }))
  ])
  caregiverOptions.value = caregiverRes?.list || []
  patientOptions.value = patientRes?.list || []
  hospitalOptions.value = hospitalRes?.list || []
  caregiverMap.value = Object.fromEntries(caregiverOptions.value.map((item) => [String(item.id), item]))
  patientMap.value = Object.fromEntries(patientOptions.value.map((item) => [String(item.id), item]))
  hospitalMap.value = Object.fromEntries(hospitalOptions.value.map((item) => [String(item.id), item]))
}

const fetchDepartments = async (hospitalId) => {
  if (!hospitalId) { departmentOptions.value = []; return }
  try {
    departmentOptions.value = await getDictDepartmentList({ hospitalId: String(hospitalId) }) || []
  } catch {
    departmentOptions.value = []
  }
}

const fetchBookings = async () => {
  loading.value = true
  try {
    const res = await getEscortBookings()
    // 兼容后端返回数组或分页对象
    bookings.value = Array.isArray(res) ? res : (res?.list || [])
  } catch (err) {
    bookings.value = []
    ElMessage.error(err?.message || '陪诊预约加载失败')
  } finally {
    loading.value = false
  }
}

// 协助新增预约弹窗
const dialogVisible = ref(false)
// 协助新增上门（HOME_ASSIST）弹窗
const homeDialogVisible = ref(false)
const formRef = ref()
const submitting = ref(false)

const createForm = () => ({
  patientId: '',
  caregiverId: '',
  serviceDate: '',
  serviceType: 'HOSPITAL_ESCORT',
  startTime: '',
  endTime: '',
  status: 'WAIT_ACCEPT',
  hospitalId: '',
  departmentId: '',
  remark: ''
})
const form = reactive(createForm())

// 起止时间需成对填写，且结束时间晚于开始时间
const validateTimeRange = (_rule, _value, callback) => {
  const { startTime, endTime } = form
  if ((startTime && !endTime) || (!startTime && endTime)) {
    callback(new Error('开始时间和结束时间需成对填写'))
    return
  }
  if (startTime && endTime && endTime <= startTime) {
    callback(new Error('结束时间需晚于开始时间'))
    return
  }
  callback()
}

const rules = {
  patientId: [{ required: true, message: '请选择用户', trigger: 'change' }],
  caregiverId: [{ required: true, message: '请选择驻点人员', trigger: 'change' }],
  serviceDate: [{ required: true, message: '请选择陪诊日期', trigger: 'change' }],
  serviceType: [{ required: true, message: '请选择服务类型', trigger: 'change' }],
  startTime: [{ validator: validateTimeRange, trigger: 'change' }],
  endTime: [{ validator: validateTimeRange, trigger: 'change' }],
  departmentId: [{ required: true, message: '请选择科室', trigger: 'change' }]
}

const selectedPatient = computed(() => patientMap.value[String(form.patientId)])
const selectedCaregiver = computed(() => caregiverMap.value[String(form.caregiverId)])

const resetForm = () => Object.assign(form, createForm())

const openAdd = (serviceDate = '') => {
  resetForm()
  form.serviceDate = serviceDate
  departmentOptions.value = []
  dialogVisible.value = true
  formRef.value?.clearValidate()
}

const onHospitalChange = async (hospitalId) => {
  form.departmentId = ''
  await fetchDepartments(hospitalId)
}

const handleSubmit = async () => {
  await formRef.value.validate()
  submitting.value = true
  try {
    const hasTimeRange = Boolean(form.startTime && form.endTime)
    const payload = {
      patientId: String(form.patientId),
      caregiverId: String(form.caregiverId),
      serviceDate: form.serviceDate,
      serviceType: form.serviceType,
      status: form.status,
      hospitalId: form.hospitalId ? String(form.hospitalId) : undefined,
      departmentId: form.departmentId ? String(form.departmentId) : undefined,
      remark: form.remark || undefined
    }
    if (hasTimeRange) {
      payload.startTime = form.startTime
      payload.endTime = form.endTime
    } else {
      // 无起止时间时 period 必填，由服务端按默认时段处理
      payload.period = 'FULLDAY'
    }
    await createEscortBooking({
      ...payload
    })
    ElMessage.success('预约已保存（管理员协助）')
    dialogVisible.value = false
    fetchBookings()
  } catch (err) {
    ElMessage.error(err?.message || '保存预约失败')
  } finally {
    submitting.value = false
  }
}

// ===== 协助新增上门（HOME_ASSIST）弹窗 =====
const homeFormRef = ref()
const homeSubmitting = ref(false)
const createHomeForm = () => ({
  patientId: '',
  caregiverId: '',
  serviceDate: '',
  serviceType: HOME_SERVICE_TYPE,
  startTime: '09:00',
  endTime: '11:00',
  status: 'WAIT_ACCEPT',
  remark: ''
})
const homeForm = reactive(createHomeForm())
const homeSelectedPatient = computed(() => patientMap.value[String(homeForm.patientId)])
const homeSelectedCaregiver = computed(() => caregiverMap.value[String(homeForm.caregiverId)])

// 上门起止时间需成对，且结束晚于开始
const validateHomeTimeRange = (_rule, _value, callback) => {
  if (!homeForm.startTime || !homeForm.endTime) {
    callback(new Error('请选择开始与结束时间'))
    return
  }
  if (homeForm.endTime <= homeForm.startTime) {
    callback(new Error('结束时间需晚于开始时间'))
    return
  }
  callback()
}
const homeRules = {
  patientId: [{ required: true, message: '请选择用户', trigger: 'change' }],
  caregiverId: [{ required: true, message: '请选择驻点人员', trigger: 'change' }],
  serviceDate: [{ required: true, message: '请选择服务日期', trigger: 'change' }],
  startTime: [{ required: true, validator: validateHomeTimeRange, trigger: 'change' }],
  endTime: [{ required: true, validator: validateHomeTimeRange, trigger: 'change' }]
}

// 上门服务日期仅能选明天起 10 天内
const disabledHomeDate = (date) => {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() + 1)
  const end = new Date(start)
  end.setDate(end.getDate() + 9)
  return date < start || date > end
}

const openHomeAdd = () => {
  Object.assign(homeForm, createHomeForm())
  homeDialogVisible.value = true
  homeFormRef.value?.clearValidate()
}

const handleHomeSubmit = async () => {
  try {
    await homeFormRef.value.validate()
  } catch {
    return
  }
  homeSubmitting.value = true
  try {
    // 上门协助：serviceType=HOME_ASSIST，省略医院与科室；来源/操作人由服务端写入
    await createEscortBooking({
      patientId: String(homeForm.patientId),
      caregiverId: String(homeForm.caregiverId),
      serviceDate: homeForm.serviceDate,
      serviceType: homeForm.serviceType,
      startTime: homeForm.startTime,
      endTime: homeForm.endTime,
      status: homeForm.status,
      remark: homeForm.remark || undefined
    })
    ElMessage.success('预约已保存（管理员协助）')
    homeDialogVisible.value = false
    fetchBookings()
  } catch (err) {
    ElMessage.error(err?.message || '保存预约失败')
  } finally {
    homeSubmitting.value = false
  }
}
onMounted(async () => {
  await fetchDictionaries()
  fetchBookings()
})
</script>
<template>
  <div v-loading="loading">
    <!-- 统计卡片 -->
    <div class="stats-grid">
      <div v-for="item in stats" :key="item.label" class="panel stat-card">
        <div class="stat-label">{{ item.label }}</div>
        <div class="stat-value" :class="{ warn: item.warn, primary: item.primary, purple: item.purple }">{{ item.value
          }}</div>
      </div>
    </div>

    <!-- 同步提示 -->
    <div class="rule-banner">

      <div class="flex-start blue-dark">
        <el-icon style="margin-right: 5px;">
          <Cellphone />
        </el-icon>
        <div>手机端预约与后台实时同步</div>
      </div>
      <div>
        驻点人员在小程序与用户确认陪诊或上门协助时间后，预约会显示在这里。管理员可协助新增、改期、调整状态或取消预约，保存后会标记为“管理员协助”。
      </div>

    </div>


    <!-- 周历工具栏 -->
    <div class="panel calendar-card">
      <div class="calendar-toolbar">
        <div class="week-nav">
          <el-button :icon="ArrowLeft" circle @click="goPrevWeek" />
          <div class="week-text">
            <div class="week-range">{{ weekRangeText }}</div>
            <div class="week-sub">驻点陪诊预约</div>
          </div>
          <el-button :icon="ArrowRight" circle @click="goNextWeek" />
          <el-button :icon="Refresh" @click="goThisWeek">本周</el-button>
        </div>
        <div>
          <el-button type="" :icon="Plus" @click="openHomeAdd">协助新增上门</el-button>
          <el-button type="primary" :icon="Plus" @click="openAdd">协助新增预约</el-button>
        </div>
      </div>

      <!-- 筛选 -->
      <div class="filter-row">
        <div>


          <el-input v-model="keyword" class="search-input" size="" clearable placeholder="搜索用户、驻点人员、医院或科室">
            <template #prefix><el-icon>
                <Search />
              </el-icon></template>
          </el-input>
          <el-select v-model="filterCaregiverId" class="filter-select" size="" clearable placeholder="全部驻点人员">
            <el-option v-for="caregiver in caregiverOptions" :key="caregiver.id" :label="caregiver.name"
              :value="caregiver.id" />
          </el-select>
          <el-select v-model="filterStatus" class="filter-select" size="" clearable placeholder="全部状态">
            <el-option v-for="(meta, key) in STATUS_META" :key="key" :label="meta.label" :value="key" />
          </el-select>
        </div>
        <div>
          <span class="current-count">当前显示 {{ filteredBookings.length }} 条</span>
        </div>
      </div>
      <!-- 周历 -->
      <div class="week-grid">
        <div v-for="(day, index) in weekDays" :key="fmtDate(day)" class="day-col">
          <div class="day-head">
            <div class="day-name">{{ ['周一', '周二', '周三', '周四', '周五', '周六', '周日'][index] }}</div>
            <div class="day-date">{{ day.getMonth() + 1 }}/{{ day.getDate() }}</div>
            <el-button link type="primary" class="day-add" @click="openAdd(fmtDate(day))">+ 协助添加</el-button>
          </div>
          <div class="day-body">
            <div v-for="booking in visibleBookingsByDate[fmtDate(day)] || []" :key="booking.id" class="booking-card"
              :class="`st-${booking.status}`">
              <div class="booking-top">
                <span class="booking-patient" :class="missingClass(bookingPatientField(booking).missing)">
                  {{ bookingPatientField(booking).text }}
                </span>
                <el-tag size="small" :type="STATUS_META[booking.status]?.type" round>
                  {{ STATUS_META[booking.status]?.label || booking.status }}
                </el-tag>
              </div>
              <div class="booking-line">
                <el-icon>
                  <Clock />
                </el-icon>
                <span class="book-time" :class="missingClass(bookingPeriodField(booking).missing)">
                  {{ bookingPeriodField(booking).text }}
                </span>
              </div>
              <div class="booking-line">
                <el-icon>
                  <Location />
                </el-icon>
                <span :class="missingClass(serviceAreaNameField(booking).missing)">
                  {{ serviceAreaNameField(booking).text }}
                </span>
              </div>
              <div class="booking-content" :class="missingClass(bookingContentField(booking).missing)">
                {{ bookingContentField(booking).text }}
              </div>
              <div class="booking-hospital">
                <span :class="missingClass(hospitalNameField(booking).missing)">{{ hospitalNameField(booking).text }}</span>
                <template v-if="!hospitalNameField(booking).missing && hospitalNameField(booking).text !== '-'"> · </template>
                <span :class="missingClass(departmentNameField(booking).missing)">{{ departmentNameField(booking).text }}</span>
              </div>
              <div class="booking-source">
                <el-icon>
                  <Cellphone v-if="booking.source !== 'ADMIN'" />
                  <Avatar v-else />
                </el-icon>
                {{ booking.source === 'ADMIN' ? '管理员协助' : '驻点手机端' }}
              </div>
            </div>
            <div v-if="!(visibleBookingsByDate[fmtDate(day)] || []).length" class="day-empty">暂无陪诊预约</div>
          </div>
        </div>
      </div>
    </div>
    <!-- 协助新增陪诊预约 -->
    <el-dialog v-model="dialogVisible" width="720px" class="booking-dialog">
      <template #header>
        <div class="dialog-heading">
          <h3>协助新增陪诊预约</h3>
          <p>该预约通常由驻点人员在手机端与用户确认；管理员保存后将标记为“管理员协助”。</p>
        </div>
      </template>

      <el-alert class="dialog-tip" type="primary" :closable="false" show-icon
        title="请核对用户、驻点人员与陪诊时间。同一驻点人员在同一时段不能存在重叠预约。" />

      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="booking-form">
        <el-form-item label="用户姓名" prop="patientId">
          <el-select v-model="form.patientId" class="full-control" filterable placeholder="请输入用户姓名">
            <el-option v-for="patient in patientOptions" :key="patient.id" :label="patient.name" :value="patient.id">
              <span>{{ patient.name }}</span>
              <span class="option-phone">{{ patient.phone }}</span>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="用户手机号">
          <el-input :model-value="selectedPatient?.phone || ''" size="" placeholder="11 位手机号" readonly />
        </el-form-item>
        <el-form-item label="驻点人员" prop="caregiverId">
          <el-select v-model="form.caregiverId" class="full-control" filterable placeholder="请选择驻点人员">
            <el-option v-for="caregiver in caregiverOptions" :key="caregiver.id"
              :label="`${caregiver.name} · ${caregiver.levelOrArea || '驻点'}`" :value="caregiver.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="所属驻点">
          <el-input :model-value="selectedCaregiver?.levelOrArea || ''" size="" placeholder="选择驻点人员后自动带出" readonly />
        </el-form-item>
        <el-form-item label="陪诊日期" prop="serviceDate">
          <el-date-picker v-model="form.serviceDate" class="full-control" type="date" value-format="YYYY-MM-DD"
            placeholder="选择陪诊日期" />
        </el-form-item>
        <el-form-item label="服务类型" prop="serviceType">
          <el-select v-model="form.serviceType" class="full-control" placeholder="请选择服务类型">
            <el-option v-for="item in SERVICE_TYPE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="陪诊医院">
          <el-select v-model="form.hospitalId" class="full-control" clearable filterable placeholder="请选择医院（用于筛选科室）"
            @change="onHospitalChange">
            <el-option v-for="hospital in hospitalOptions" :key="hospital.id" :label="hospital.name"
              :value="hospital.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="科室" prop="departmentId">
          <el-select v-model="form.departmentId" class="full-control" clearable filterable placeholder="请选择科室">
            <el-option v-for="dept in departmentOptions" :key="dept.id" :label="dept.name" :value="dept.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="开始时间" prop="startTime">
          <el-time-picker v-model="form.startTime" class="full-control" format="HH:mm" value-format="HH:mm"
            placeholder="选择开始时间" />
        </el-form-item>
        <el-form-item label="结束时间" prop="endTime">
          <el-time-picker v-model="form.endTime" class="full-control" format="HH:mm" value-format="HH:mm"
            placeholder="选择结束时间" />
        </el-form-item>
        <el-form-item label="预约状态" prop="status">
          <el-select v-model="form.status" class="full-control" placeholder="请选择预约状态">
            <el-option v-for="item in BOOKING_STATUS_OPTIONS" :key="item.value" :label="item.label"
              :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="预约来源">
          <el-input model-value="管理员协助（保存后标记）" size="" readonly />
        </el-form-item>
        <el-form-item label="备注" class="full">
          <el-input v-model="form.remark" type="textarea" :rows="3" placeholder="填写集合地点、资料准备或需要提醒用户的注意事项" />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button size="" @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" size="" :loading="submitting" @click="handleSubmit">保存预约</el-button>
      </template>
    </el-dialog>

    <!-- 协助新增上门（HOME_ASSIST） -->
    <el-dialog v-model="homeDialogVisible" width="760px" class="booking-dialog home-dialog">
      <template #header>
        <div class="dialog-heading">
          <h3>协助新增服务预约</h3>
          <p>上门协助健康管理仅需确认用户和预约时间，具体地址由驻点人员电话沟通。</p>
        </div>
      </template>

      <el-alert class="dialog-tip" type="primary" :closable="false" show-icon
        title="请核对用户、驻点人员与服务时间。同一驻点人员在同一时段不能存在重叠预约。" />

      <el-form ref="homeFormRef" :model="homeForm" :rules="homeRules" label-position="top" class="booking-form">
        <el-form-item label="用户姓名" prop="patientId">
          <el-select v-model="homeForm.patientId" class="full-control" filterable placeholder="请输入用户姓名">
            <el-option v-for="patient in patientOptions" :key="patient.id" :label="patient.name" :value="patient.id">
              <span>{{ patient.name }}</span>
              <span class="option-phone">{{ patient.phone }}</span>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="用户手机号">
          <el-input :model-value="homeSelectedPatient?.phone || ''" placeholder="11 位手机号" readonly />
        </el-form-item>
        <el-form-item label="驻点人员" prop="caregiverId">
          <el-select v-model="homeForm.caregiverId" class="full-control" filterable placeholder="请选择驻点人员">
            <el-option v-for="caregiver in caregiverOptions" :key="caregiver.id"
              :label="`${caregiver.name} · ${caregiver.levelOrArea || '驻点'}`" :value="caregiver.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="所属驻点">
          <el-input :model-value="homeSelectedCaregiver?.levelOrArea || ''" placeholder="选择驻点人员后自动带出" readonly />
        </el-form-item>
        <el-form-item label="服务日期" prop="serviceDate">
          <el-date-picker v-model="homeForm.serviceDate" class="full-control" type="date" value-format="YYYY-MM-DD"
            :disabled-date="disabledHomeDate" placeholder="选择服务日期" />
        </el-form-item>
        <el-form-item label="服务类型">
          <el-select :model-value="homeForm.serviceType" class="full-control" disabled>
            <el-option label="上门协助健康管理" :value="HOME_SERVICE_TYPE" />
          </el-select>
        </el-form-item>
        <el-form-item class="full">
          <el-alert type="success" :closable="false" show-icon
            title="上门协助健康管理无需填写医院和科室，只需选择预约日期、开始与结束时间。上门地址由驻点人员电话确认。" />
        </el-form-item>
        <el-form-item label="开始时间" prop="startTime">
          <el-time-picker v-model="homeForm.startTime" class="full-control" format="HH:mm" value-format="HH:mm"
            placeholder="选择开始时间" />
        </el-form-item>
        <el-form-item label="结束时间" prop="endTime">
          <el-time-picker v-model="homeForm.endTime" class="full-control" format="HH:mm" value-format="HH:mm"
            placeholder="选择结束时间" />
        </el-form-item>
        <el-form-item label="预约状态" prop="status">
          <el-select v-model="homeForm.status" class="full-control" placeholder="请选择预约状态">
            <el-option v-for="item in HOME_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="预约来源">
          <div class="source-box">
            <el-icon><Avatar /></el-icon>
            <span>管理员协助</span>
            <span class="source-tag">保存后标记管理员协助</span>
          </div>
        </el-form-item>
        <el-form-item label="上门说明" class="full">
          <el-input v-model="homeForm.remark" type="textarea" :rows="3"
            placeholder="可选填写上门地址、家属联系方式或居家服务提示" />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="homeDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="homeSubmitting" @click="handleHomeSubmit">保存预约</el-button>
      </template>
    </el-dialog>
  </div>
</template>
<style scoped>
/* 统计卡片 */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
}

.stat-card {
  padding: 15px;
  border: 1px solid #eef0f4;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0
}

.stat-label {
  font-size: 14px;
  color: #6b7280;
}

.stat-value {
  margin-top: 10px;
  font-size: 30px;
  font-weight: 700;
  color: #111827;
}

.stat-value.warn {
  color: #f59e0b;
}

.stat-value.primary {
  color: #2563eb;
}

.stat-value.purple {
  color: #7c3aed;
}

/* 同步提示 */
.sync-tip {
  margin-top: 18px;
}

.sync-title {
  font-weight: 600;
}

/* 周历卡片 */
.calendar-card {
  margin-top: 20px;
  padding: 20px;
}

.calendar-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.week-nav {
  display: flex;
  align-items: center;
  gap: 12px;
}

.week-range {
  font-size: 14px;
  font-weight: 700;
  text-align: center;
}

.week-sub {
  margin-top: 2px;
  font-size: 12px;
  color: #9ca3af;
  text-align: center;

}

/* 筛选 */
.filter-row {
  margin-top: 18px;
  display: flex;
  align-items: center;
  gap: 14px;
}

.search-input {
  width: 250px;
  max-width: 100%;
}

.filter-select {
  width: 170px;
}

.current-count {
  margin-left: auto;
  font-size: 13px;
  color: #9ca3af;
}

/* 周历网格 */
.week-grid {
  margin-top: 18px;
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  border: 1px solid #eef0f4;
  border-radius: 12px;
  overflow: hidden;
}

.day-col {
  min-height: 420px;
  border-right: 1px solid #eef0f4;
  display: flex;
  flex-direction: column;
}

.day-col:last-child {
  border-right: none;
}

.day-head {
  padding: 12px 10px;
  text-align: center;
  background: #f8fafc;
  border-bottom: 1px solid #eef0f4;
}

.day-name {
  font-size: 14px;
  font-weight: 600;
}

.day-date {
  margin-top: 4px;
  font-size: 13px;
  color: #6b7280;
}

.day-add {
  margin-top: 6px;
  height: auto;
  font-size: 12px;
}

.day-body {
  flex: 1;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.day-empty {
  margin-top: 30px;
  text-align: center;
  font-size: 12px;
  color: #cbd5e1;
}

/* 预约卡片 */
.booking-card {
  padding: 5px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: #f8fafc;
}

.booking-card.st-WAIT_ACCEPT {
  background: #fffbeb;
  border-color: #fde68a;
}

.booking-card.st-CONFIRMED {
  background: #eff6ff;
  border-color: #bfdbfe;
}

.booking-card.st-IN_SERVICE {
  background: #f5f3ff;
  border-color: #ddd6fe;
}

.booking-card.st-COMPLETED {
  background: #ecfdf5;
  border-color: #a7f3d0;
}

.booking-card.st-CANCELLED {
  background: #f3f4f6;
  border-color: #e5e7eb;
  opacity: 0.8;
}

.booking-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.booking-patient {
  font-size: 12px;
  font-weight: 700;
}

.booking-line {
  margin-top: 6px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #4b5563;
}

.book-time {
  font-size: 12px;
  /* transform: scale(0.7); */
}

.booking-content {
  margin-top: 6px;
  font-size: 12px;
  /* font-weight: 600; */
  color: #1f2937;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.booking-hospital {
  margin-top: 4px;
  font-size: 12px;
  color: #6b7280;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.booking-source {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #9ca3af;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 弹窗 */
.dialog-heading h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.dialog-heading p {
  margin: 6px 0 0;
  font-size: 13px;
  color: #9ca3af;
}

.dialog-tip {
  margin-bottom: 16px;
}

.booking-form {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 18px;
}

.booking-form .full {
  grid-column: 1 / -1;
}

.full-control {
  width: 100%;
}

.option-phone {
  float: right;
  color: #9ca3af;
  font-size: 12px;
}

.source-box {
  width: 100%;
  min-height: 32px;
  padding: 0 11px;
  display: flex;
  align-items: center;
  gap: 6px;
  color: #374151;
  background: #f5f7fa;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
}

.source-tag {
  margin-left: auto;
  color: #2563eb;
  font-size: 12px;
}

.missing {
  color: #f56c6c;
}

:deep(.booking-dialog) {
  --el-color-primary: #2563eb;
}

@media (max-width: 1000px) {
  .week-grid {
    grid-template-columns: repeat(4, 1fr);
  }

  .day-col {
    border-right: 1px solid #eef0f4;
    border-bottom: 1px solid #eef0f4;
  }
}

@media (max-width: 768px) {
  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .calendar-toolbar,
  .filter-row {
    flex-direction: column;
    align-items: stretch;
  }

  .search-input,
  .filter-select {
    width: 100%;
  }

  .week-grid {
    grid-template-columns: 1fr;
  }

  .booking-form {
    grid-template-columns: 1fr;
  }

  .booking-form .full {
    grid-column: 1;
  }
}

.el-tag {
  transform: scale(0.7);
}
</style>
