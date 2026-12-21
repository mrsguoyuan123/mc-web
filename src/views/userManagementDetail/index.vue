<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowLeft,
  UploadFilled,
  EditPen,
  User,
  FirstAidKit,
  Document,
  Calendar,
  Tickets,
  DataAnalysis,
  ChatLineSquare,
  Refresh,
  View,
  Download
} from '@element-plus/icons-vue'
import {
  getPatientProfileById,
  updatePatientProfileById,
  recognizePatientAttachment,
  getPatientsHealthGroupStaffOptionsById,
  getStaffPage,
  updatePatientMatchById,
} from '../../api/index.js'
import { BASE_URL } from '../../api/frontApikit.js'
import {
  displayText,
  getServiceAssignmentPolicy,
  normalizeServiceStaffOptions
} from '../../utils/index.js'
import { useAuthStore } from '../../stores/auth.js'
import EditPatientDoctorDialog from '../userManagement/components/EditPatientDoctorDialog.vue'
import AttachmentPanel from './components/AttachmentPanel.vue'
import DietAnalysisPanel from './components/DietAnalysisPanel.vue'
import ExercisePanel from './components/ExercisePanel.vue'
import SleepPanel from './components/SleepPanel.vue'
import WeightPanel from './components/WeightPanel.vue'
import ServiceRecordPanel from './components/ServiceRecordPanel.vue'
import BloodPanel from './components/BloodPanel.vue'
import MedicationPanel from './components/MedicationPanel.vue'
import CheckReportPanel from './components/CheckReportPanel.vue'


const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const assignmentPolicy = getServiceAssignmentPolicy(auth)

// URL 通过 query.id 携带患者 id（雪花 ID 字符串）
const patientId = computed(() => (route.query.id ? String(route.query.id) : ''))
// 接口未提供的字段统一红色展示该文案
const NOT_PROVIDED = '接口未提供'

const TABS = [
  { key: 'base', label: '基本信息' },
  { key: 'service', label: '服务记录' },
  { key: 'attachment', label: '附件管理' },
  { key: 'diet', label: '饮食分析' },
  { key: 'exercise', label: '运动分析' },
  { key: 'weight', label: '体重动态' },
  { key: 'blood', label: '血糖血压' },
  { key: 'medication', label: '用药提醒' },
  { key: 'sleep', label: '睡眠管理' },
  { key: 'report', label: '检查报告' }
]

const EDUCATION_OPTIONS = ['小学', '初中', '高中/中专', '大专', '本科', '硕士及以上', '其他']
const MARITAL_OPTIONS = ['已婚', '未婚', '离异', '丧偶']
const GENDER_OPTIONS = ['男', '女']
const CHEMO_OPTIONS = [
  { label: '有化疗', value: '有化疗' },
  { label: '无化疗', value: '无化疗' }
]

// 既往病史 12 项（以后端 pastHistory 枚举为准，前端只做是/否渲染）
const HISTORY_ITEMS = [
  { key: 'hypertension', label: '高血压' },
  { key: 'heartDisease', label: '心脏病' },
  { key: 'diabetes', label: '糖尿病' },
  { key: 'cerebrovascular', label: '脑血管疾病' },
  { key: 'respiratory', label: '呼吸系统疾病' },
  { key: 'kidneyDisease', label: '肾脏疾病' },
  { key: 'liverDisease', label: '肝脏疾病' },
  { key: 'surgeryHistory', label: '手术外伤史' },
  { key: 'bloodTransfusion', label: '输血史' },
  { key: 'poisoningHistory', label: '药物/食物中毒史' },
  { key: 'infectiousHistory', label: '传染病史' },
  { key: 'viralHepatitis', label: '病毒性肝炎' }
]


// 化疗监测标准说明（固定说明文案，非业务数据）
const MONITOR_TIPS = [
  '固定监测中性粒细胞、血小板、血红蛋白，锁定化疗前、化疗后 7/14 天空腹抽血标准时点',
  '所有化疗副作用采用肿瘤通用 CTCAE 分级量化',
  '区分奥沙利铂神经毒性、卡培他滨手足综合征等特有不良反应'
]

const BASE_FIELDS = [
  { key: 'name', label: '姓名', type: 'input', required: true, span: 6 },
  { key: 'medicalRecordNo', label: '病案号', type: 'input', required: true, span: 6 },
  { key: 'gender', label: '性别', type: 'select', options: GENDER_OPTIONS, required: true, span: 6 },
  { key: 'birthDate', label: '出生日期', type: 'date', required: true, span: 6 },
  { key: 'age', label: '年龄', type: 'number', readonly: true, span: 6 },
  { key: 'nativePlace', label: '籍贯', type: 'input', span: 6 },
  { key: 'occupation', label: '职业', type: 'input', span: 6 },
  { key: 'phone', label: '联系方式', type: 'input', span: 6 },
  { key: 'education', label: '文化程度', type: 'select', options: EDUCATION_OPTIONS, span: 6 },
  { key: 'heightCm', label: '身高(cm)', type: 'number', span: 6 },
  { key: 'weightKg', label: '体重(kg)', type: 'number', span: 6 },
  { key: 'maritalStatus', label: '婚姻状况', type: 'select', options: MARITAL_OPTIONS, span: 6 },
  { key: 'childHealth', label: '子女健康情况', type: 'textarea', span: 6 },
  { key: 'spouseHealth', label: '配偶健康情况', type: 'textarea', span: 6 },
  { key: 'idCard', label: '身份证号', type: 'input', readonly: true, span: 6 },
  { key: 'address', label: '住址', type: 'input', span: 6 },
  { key: 'followupTime', label: '复查时间', type: 'date', required: true, span: 12 },
  { key: 'precautions', label: '注意事项（陪诊 / 上门服务快速查看）', type: 'textarea', span: 12 }
]


const loading = ref(false)
const queryActive = Array.isArray(route.query.active) ? route.query.active[0] : route.query.active
const activeTab = ref(
  queryActive && TABS.some((tab) => tab.key === queryActive) ? String(queryActive) : 'base'
)
const editing = ref(false)
const saving = ref(false)
const formRef = ref(null)

// 原始档案：基础 Patient 与病历样表分开留存，保存时按端点拆分
const rawBase = ref({})
const rawRecord = ref({})
const rawProfile = ref({})

const createDefaultForm = () => ({
  name: '',
  medicalRecordNo: '',
  gender: '',
  birthDate: '',
  age: '',
  region: '',
  nativePlace: '',
  occupation: '',
  phone: '',
  education: '',
  heightCm: '',
  weightKg: '',
  maritalStatus: '',
  childHealth: '',
  spouseHealth: '',
  idCard: '',
  address: '',
  followupTime: '',
  precautions: '',
  bloodPressure: '',
  painScore: '',
  nutrition: '',
  bmi: '',
  smokingDrinking: '',
  allergyHistory: '',
  longTermMedication: '',
  externalMedication: '',
  recentAntibiotic: '',
  admissionDiagnosis: '',
  admissionCondition: '',
  treatmentProcess: '',
  chemoPlan: '',
  mdtRecord: '',
  dischargeDiagnosis: '',
  dischargeStatus: '',
  dischargeDate: '',
  dischargeSummaryFile: '',
  pathologyReport: '',
  dischargeMedication: '',
  tumorStaging: '',
  rehabDiet: '',
  rehabExercise: '',
  rehabSleep: '',
  reviewItems: '',
  weightTarget: '',
  chemoStatus: '',
  neutrophilTarget: '',
  hbTarget: '',
  pltTarget: '',
  liverFunctionTarget: '',
  kidneyFunctionTarget: '',
  electrolytesTarget: '',
  followupDigestive: '',
  followupImaging: '',
  followupTumorMarkers: '',
  followupAdverseReactions: '',
  followupLongTerm: '',
  followupComplications: '',
  history: Object.fromEntries(HISTORY_ITEMS.map((item) => [item.key, false]))
})
const stageOptions = [
  '0期',
  'Ⅰ期',
  'Ⅱ期A',
  'Ⅱ期B',
  'Ⅲ期A',
  'Ⅲ期B',
  'Ⅲ期C',
  'Ⅳ期'
]
const form = reactive(createDefaultForm())

const isEmpty = (value) => value === undefined || value === null || value === ''
// 原逻辑删掉，换成下面
const hasKey = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)


const isEmptyValue = (v) => v === undefined || v === null || v === ''

const pick = (source, keys) => {
  for (const key of keys) {
    const value = source?.[key]
    if (!isEmpty(value)) return value
  }
  return ''
}

const calcAge = (birthDate) => {
  if (!birthDate) return ''
  const birth = new Date(String(birthDate).slice(0, 10))
  if (Number.isNaN(birth.getTime())) return ''
  const now = new Date()
  let age = now.getFullYear() - birth.getFullYear()
  const monthDiff = now.getMonth() - birth.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) age -= 1
  return age >= 0 ? age : ''
}

const calcBmi = (heightCm, weightKg) => {
  const height = Number(heightCm)
  const weight = Number(weightKg)
  if (!height || !weight) return ''
  return (weight / Math.pow(height / 100, 2)).toFixed(1)
}

const normalizeChemoStatus = (value) => {
  if (value === true || value === 1 || value === '有化疗' || value === 'CHEMO' || value === 'YES') {
    return '有化疗'
  }
  if (value === false || value === 0 || value === '无化疗' || value === 'NONE' || value === 'NO') {
    return '无化疗'
  }
  return ''
}

// 集中字段映射：后端命名差异只允许在此处兜底，模板内不散落映射逻辑
const normalizeDetail = (raw = {}) => {
  const next = createDefaultForm()
  const set = (key, candidates) => {
    const value = pick(raw, candidates)
    next[key] = isEmptyValue(value) ? null : value
  }

  set('name', ['name'])
  set('medicalRecordNo', ['medicalRecordNo'])
  set('gender', ['gender'])
  set('birthDate', ['birthDate'])
  set('age', ['age'])
  set('nativePlace', ['nativePlace'])
  set('occupation', ['occupation', 'job'])
  set('phone', ['phone'])
  set('education', ['education', 'educationLevel'])
  set('heightCm', ['heightCm', 'height'])
  set('weightKg', ['weightKg', 'weight'])
  set('maritalStatus', ['maritalStatus', 'marriage'])
  set('childHealth', ['childHealth', 'childHealth'])
  set('spouseHealth', ['spouseHealth'])
  set('idCard', ['idCard'])
  set('address', ['address', 'homeAddress'])
  set('bloodPressure', ['bloodPressure', 'bp'])
  set('painScore', ['painScore'])
  set('nutrition', ['nutrition'])
  set('bmi', ['bmi'])
  set('smokingDrinking', ['smokingDrinking', 'smokingHistory'])
  set('allergyHistory', ['allergyHistory'])
  set('longTermMedication', ['longTermMedication', 'chronicMedication'])
  set('externalMedication', ['externalMedication'])
  set('recentAntibiotic', ['anticoagulantWeek', 'recentAntibiotic'])
  set('admissionDiagnosis', ['admissionDiagnosis'])
  set('admissionCondition', ['admissionCondition'])
  set('treatmentProcess', ['treatmentCourse', 'treatmentProcess'])
  set('chemoPlan', ['chemoPlan', 'chemoRegimen'])
  set('mdtRecord', ['mdtRecord'])
  set('dischargeDiagnosis', ['dischargeDiagnosis'])
  set('dischargeStatus', ['dischargeStatus'])
  set('dischargeDate', ['dischargeDate'])
  set('dischargeSummaryFile', ['dischargeSummaryFile'])
  set('pathologyReport', ['pathologyReport'])
  set('dischargeMedication', ['dischargeMedication'])
  set('tumorStaging', ['tumorStaging'])
  set('rehabDiet', ['rehabDiet', 'rehabDiet'])
  set('rehabExercise', ['rehabExercise', 'rehabExercise'])
  set('rehabSleep', ['rehabSleep', 'rehabSleep'])
  set('reviewItems', ['followupIndicators', 'reviewItems'])
  set('weightTarget', ['weightTarget'])
  next.chemoStatus = normalizeChemoStatus(raw.chemoStatus)
  set('neutrophilTarget', ['neutrophilTarget'])
  set('hbTarget', ['hbTarget'])
  set('pltTarget', ['pltTarget'])
  set('liverFunctionTarget', ['liverFunctionTarget'])
  set('kidneyFunctionTarget', ['kidneyFunctionTarget'])
  set('electrolytesTarget', ['electrolytesTarget'])
  set('followupDigestive', ['followupDigestive', 'followupNutrition'])
  set('followupImaging', ['followupImaging', 'followupImaging'])
  set('followupTumorMarkers', ['followupTumorMarkers', 'followupfollowupTumorMarkers'])
  set('followupAdverseReactions', ['followupAdverseReactions', 'followupAdverse'])
  set('followupLongTerm', ['followupLongTerm'])
  set('followupComplications', ['followupComplications'])
  set('followupTime', ['recheckTime', 'followupTime'])
  set('precautions', ['precautions'])

  // 既往史：后端病历为平铺 0/1 开关位（兼容布尔、字符串与嵌套 pastHistory 兜底）
  const toHistoryFlag = (value) => value === true || value === 1 || value === '1'
  const nestedHistory =
    raw.pastHistory && typeof raw.pastHistory === 'object' ? raw.pastHistory : {}
  HISTORY_ITEMS.forEach((item) => {
    const value = hasKey(raw, item.key) ? raw[item.key] : nestedHistory[item.key]
    next.history[item.key] = toHistoryFlag(value)
  })

  // 年龄：为空则计算
  if (isEmptyValue(next.age)) next.age = calcAge(next.birthDate)
  // BMI：为空则计算
  if (isEmptyValue(next.bmi)) next.bmi = calcBmi(next.heightCm, next.weightKg)

  return next
}


const ageDisplay = computed(() => {
  // 有 age 字段且非空 → 展示；否则计算
  return hasKey(form, 'age') && !isEmptyValue(form.age)
    ? form.age
    : calcAge(form.birthDate)
})
const bmiDisplay = computed(() => {
  return hasKey(form, 'bmi') && !isEmptyValue(form.bmi)
    ? form.bmi
    : calcBmi(form.heightCm, form.weightKg)
})

const subtitleName = computed(() => displayText(rawBase.value.name))
const insuranceText = computed(() => rawBase.value.insuranceId || '')
const serviceRelations = computed(() => rawProfile.value.serviceRelations || {})
const currentRelation = computed(() => serviceRelations.value.current || serviceRelations.value || {})

const resolvePersonName = (value) => {
  if (isEmptyValue(value)) return ''
  if (Array.isArray(value)) {
    return value.map((item) => resolvePersonName(item)).filter(Boolean).join('、')
  }
  if (typeof value === 'object') {
    return value.name || value.userName || value.staffName || value.nickName || ''
  }
  return String(value)
}

const pickRelationName = (keys, fallbackKeys = []) => {
  for (const key of keys) {
    const name = resolvePersonName(currentRelation.value[key])
    if (name) return name
  }
  return pick(rawBase.value, fallbackKeys)
}

const roleCards = computed(() => [
  {
    key: 'doctor',
    label: '主治医生',
    icon: User,
    cardClass: 'role-card--blue',
    name:
      pickRelationName(
        ['doctor', 'boundDoctor', 'doctorName', 'boundDoctorName', 'attendingDoctorName'],
        ['attendingDoctorName', 'doctorName']
      ) || '未指定',
    action: '指定',
    onClick: openDoctorEdit
  },
  {
    key: 'cs',
    label: '服务客服',
    icon: User,
    cardClass: 'role-card--green',
    name:
      pickRelationName(
        ['customerService', 'cs', 'csName', 'serviceCsName', 'csStaffName'],
        ['matchedCsName', 'csName', 'serviceCsName']
      ) || '未指定',
    action: '指定',
    canAssign: assignmentPolicy.canAssign('CS'),
    onClick: () => openAssign('CS')
  },
  {
    key: 'caregiver',
    label: '服务陪诊师',
    icon: User,
    cardClass: 'role-card--purple',
    name:
      pickRelationName(
        ['caregiver', 'caregiverInfo', 'station', 'caregiverName', 'escortName', 'stationName'],
        ['matchedCaregiverName', 'caregiverName', 'stationName']
      ) || '未指定',
    action: '指定',
    canAssign: assignmentPolicy.canAssign('CAREGIVER'),
    onClick: () => openAssign('CAREGIVER')
  }
])

const fetchDetail = async () => {
  if (!patientId.value) return
  loading.value = true
  try {
    const profile = await getPatientProfileById(patientId.value)
    const patient = profile?.patient || {}
    const medicalRecord = profile?.medicalRecord || {}
    const mergedDetail = {
      ...patient,
      ...medicalRecord,
      // 复查时间和注意事项固定取 Patient；两个医疗字段固定取 MedicalRecord
      recheckTime: patient.recheckTime ?? patient.followupTime,
      precautions: patient.precautions
    }
    rawProfile.value = profile || {}
    rawBase.value = { ...patient }
    rawRecord.value = { ...medicalRecord }
    Object.assign(form, normalizeDetail(mergedDetail))
  } catch (err) {
    ElMessage.error(err?.message || '用户详情加载失败')
  } finally {
    loading.value = false
  }
}
const rules = {
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  gender: [{ required: true, message: '请选择性别', trigger: 'change' }],
  birthDate: [{ required: true, message: '请选择出生日期', trigger: 'change' }],
  phone: [{ pattern: /^1\d{10}$/, message: '请输入 11 位手机号', trigger: 'blur' }]
}

let snapshot = null

const enterEdit = () => {
  snapshot = JSON.parse(JSON.stringify(form))
  editing.value = true
}

const cancelEdit = () => {
  if (snapshot) Object.assign(form, JSON.parse(JSON.stringify(snapshot)))
  editing.value = false
  snapshot = null
  formRef.value?.clearValidate?.()
}

const BASE_KEYS = ['name', 'gender', 'age', 'phone', 'idCard', 'heightCm', 'weightKg']
// region 为患者基础档案的“区域”字段，本页籍贯走病历 nativePlace，不参与病历保存
const RECORD_EXCLUDE_KEYS = [
  ...BASE_KEYS,
  'region',
  'recheckTime',
  'followupTime',
  'precautions',
  'recentAntibiotic',
  'reviewItems'
]

const saveDetail = async () => {
  // await formRef.value.validate()
  const base = { ...rawBase.value }
  BASE_KEYS.forEach((key) => {
    base[key] = form[key]
  })
  base.recheckTime = form.followupTime
  base.precautions = form.precautions
  const { history, ...rest } = form
  // 后端病历既往史为平铺 0/1 开关位，不接收嵌套 pastHistory 对象
  const flatHistory = Object.fromEntries(
    HISTORY_ITEMS.map((item) => [item.key, history[item.key] ? 1 : 0])
  )
  const record = { ...rawRecord.value, ...rest, ...flatHistory }
  record.anticoagulantWeek = form.recentAntibiotic
  record.followupIndicators = form.reviewItems
  RECORD_EXCLUDE_KEYS.forEach((key) => delete record[key])
  delete record.pastHistory
  saving.value = true
  try {
    await updatePatientProfileById(patientId.value, {
      patient: base,
      medicalRecord: record
    })
    ElMessage.success('保存成功')
    editing.value = false
    snapshot = null
    fetchDetail()
  } catch (err) {
    ElMessage.error(err?.message || '保存失败，请稍后重试')
  } finally {
    saving.value = false
  }
}

const beforeTabLeave = (newTab) => {
  if (activeTab.value === 'base') {
    if (!editing.value || newTab === activeTab.value) return true
    return ElMessageBox.confirm('有未保存修改，确认离开当前 Tab？', '提示', {
      type: 'warning',
      confirmButtonText: '离开',
      cancelButtonText: '留存'
    })
      .then(() => true)
      .catch(() => false)
  }

}

const goBack = () => {
  if (window.history.length > 1) router.back()
  else router.push({ path: '/userManagement' })
}

/* ---------------- 主治医生修改（复用用户管理仓弹窗） ---------------- */

const doctorDialogVisible = ref(false)

function openDoctorEdit() {
  doctorDialogVisible.value = true
}

const doctorDialogRecord = computed(() => ({
  ...rawBase.value,
  id: patientId.value,
  name: rawBase.value.name,
  attendingDoctorId: rawBase.value.attendingDoctorId || rawBase.value.doctorId,
  doctorId:
    rawBase.value.attendingDoctorId ||
    rawBase.value.doctorId ||
    currentRelation.value.attendingDoctorId ||
    currentRelation.value.boundDoctorId ||
    currentRelation.value.doctorId ||
    currentRelation.value.doctor?.id ||
    currentRelation.value.boundDoctor?.id ||
    ''
}))

const onDoctorSaved = () => {
  doctorDialogVisible.value = false
  fetchDetail()
}

/* ---------------- 客服 / 陪诊师指定 ---------------- */

const assignVisible = ref(false)
const assignType = ref('CS')
const assignLoading = ref(false)
const assignSubmitting = ref(false)
const assignOptions = ref([])
const assignForm = reactive({ staffId: '' })

const assignTitle = computed(() => (assignType.value === 'CS' ? '指定服务客服' : '指定服务陪诊师'))
const assignLockedToSelf = computed(() => assignmentPolicy.isSelfLocked(assignType.value))

function currentAssignedStaffId(type) {
  const keys = type === 'CS'
    ? ['csId', 'serviceCsId', 'customerServiceId']
    : ['caregiverId', 'stationId', 'matchedCaregiverId']
  const nestedKeys = type === 'CS' ? ['customerService', 'cs'] : ['caregiver', 'caregiverInfo', 'station']
  for (const key of keys) {
    const value = currentRelation.value?.[key] ?? rawBase.value?.[type === 'CS' ? 'matchedCsId' : 'matchedStationId']
    if (value !== undefined && value !== null && value !== '') return String(value)
  }
  for (const key of nestedKeys) {
    const value = currentRelation.value?.[key]?.id ?? currentRelation.value?.[key]?.userId
    if (value !== undefined && value !== null && value !== '') return String(value)
  }
  const fallbackKey = type === 'CS' ? 'matchedCsId' : 'matchedStationId'
  return rawBase.value?.[fallbackKey] ? String(rawBase.value[fallbackKey]) : ''
}

async function openAssign(type) {
  if (!assignmentPolicy.canAssign(type)) return
  const forcedId = assignmentPolicy.forcedStaffId(type)
  const selectedId = forcedId || currentAssignedStaffId(type)
  assignType.value = type
  assignForm.staffId = selectedId
  assignVisible.value = true
  assignLoading.value = true
  try {
    let list = []
    if (forcedId) {
      list = assignmentPolicy.selfStaff ? [assignmentPolicy.selfStaff] : []
    } else {
      try {
        const res = assignmentPolicy.isCs || assignmentPolicy.isStation
          ? await getPatientsHealthGroupStaffOptionsById(patientId.value, {
              role: type,
              page: 1,
              pageSize: 100
            })
          : await getStaffPage({ personType: type, status: 1, page: 1, pageSize: 100 })
        list = normalizeServiceStaffOptions(res)
      } catch {
        const fallback = await getStaffPage({ personType: type, status: 1, page: 1, pageSize: 100 })
        list = normalizeServiceStaffOptions(fallback)
      }
    }
    if (selectedId && !list.some((item) => item.id === selectedId)) {
      list.unshift({ id: selectedId, name: `当前绑定人员 ${selectedId}` })
    }
    assignOptions.value = list
  } catch {
    assignOptions.value = []
  } finally {
    assignLoading.value = false
  }
}

const submitAssign = async () => {
  if (!assignForm.staffId) {
    ElMessage.warning('请选择人员')
    return
  }
  assignSubmitting.value = true
  try {
    const forcedId = assignmentPolicy.forcedStaffId(assignType.value)
    const targetStaffId = forcedId || String(assignForm.staffId)
    const params =
      assignType.value === 'CS'
        ? { csId: targetStaffId }
        : { stationId: targetStaffId }
    await updatePatientMatchById(patientId.value, params)
    ElMessage.success('指定成功')
    assignVisible.value = false
    fetchDetail()
  } catch (err) {
    ElMessage.error(err?.message || '指定失败，请稍后重试')
  } finally {
    assignSubmitting.value = false
  }
}

/* ---------------- 上传附件并识别 ---------------- */

const ACCEPT_TYPES = ['pdf', 'jpg', 'jpeg', 'png', 'docx']
const MAX_SIZE = 20 * 1024 * 1024

const uploadVisible = ref(false)
const uploadLoading = ref(false)
const fileList = ref([])
const uploadInput = ref(null)
const dragOver = ref(false)

const formatSize = (size) => {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(size / 1024))} KB`
}

const validateFile = (file) => {
  const ext = String(file.name || '').split('.').pop().toLowerCase()
  if (!ACCEPT_TYPES.includes(ext)) {
    ElMessage.error('仅支持 PDF、JPG、PNG、DOCX')
    return false
  }
  if (file.size > MAX_SIZE) {
    ElMessage.error('文件不能超过 20MB')
    return false
  }
  return true
}

const pickFile = (file) => {
  if (!file || !validateFile(file)) return
  // 先单选占位：新文件替换已选文件
  fileList.value = [file]
}

const onInputChange = (event) => {
  pickFile(event.target.files?.[0])
  event.target.value = ''
}

const onDrop = (event) => {
  dragOver.value = false
  pickFile(event.dataTransfer?.files?.[0])
}

const openUpload = () => {
  fileList.value = []
  uploadVisible.value = true
}

const applyRecognizedFields = (result) => {
  const fields = result?.result?.fields
  if (!fields || typeof fields !== 'object') return
  const recognized = normalizeDetail(fields)
  Object.keys(recognized).forEach((key) => {
    if (key === 'history') return
    if (!isEmptyValue(recognized[key])) {
      form[key] = recognized[key]
    }
  })
}

const startRecognize = async () => {
  const file = fileList.value[0]
  if (!file) return
  uploadLoading.value = true
  try {
    const formData = new FormData()
    formData.append('file', file)
    const result = await recognizePatientAttachment(patientId.value, formData)
    applyRecognizedFields(result)
    ElMessage.success('识别完成，已回填可识别字段，请核对后保存')
    uploadVisible.value = false
    fileList.value = []
  } catch (err) {
    // 识别失败保留已选文件，便于重试
    ElMessage.error(err?.message || '识别失败，请稍后重试')
  } finally {
    uploadLoading.value = false
  }
}

/* ---------------- 出院小结扫描件 ---------------- */

const DISCHARGE_ALLOWED = ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx']
const dischargeUploading = ref(false)
const dischargeFileInput = ref(null)
const setDischargeFileInput = (el) => {
  dischargeFileInput.value = el
}

// 相对路径拼接 BASE_URL，已是 http(s) 的原样返回
const resolveFileUrl = (url) => {
  if (!url) return ''
  if (/^https?:\/\//.test(url)) return url
  return `${BASE_URL}${url.startsWith('/') ? url : `/${url}`}`
}

// 扫描件文件名：优先取 URL 末段并解码，兜底统一文案
const dischargeFileName = computed(() => {
  const url = form.dischargeSummaryFile
  if (isEmptyValue(url)) return ''
  const segment = String(url).split('?')[0].split('/').filter(Boolean).pop() || ''
  try {
    return segment ? decodeURIComponent(segment) : '出院小结扫描件'
  } catch {
    return segment || '出院小结扫描件'
  }
})

const dischargeFileUrl = computed(() => resolveFileUrl(form.dischargeSummaryFile))

const triggerDischargeSelect = () => {
  const input = dischargeFileInput.value
  if (input instanceof HTMLInputElement) {
    input.click()
  }
}

const onDischargeFileChange = (event) => {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  const ext = String(file.name || '').split('.').pop().toLowerCase()
  if (!DISCHARGE_ALLOWED.includes(ext)) {
    ElMessage.error('仅支持 PDF、Word、JPG、PNG')
    return
  }
  if (file.size > MAX_SIZE) {
    ElMessage.error('文件不能超过 20MB')
    return
  }
  uploadDischargeFile(file)
}

const uploadDischargeFile = async (file) => {
  if (dischargeUploading.value) return
  dischargeUploading.value = true
  try {
    const formData = new FormData()
    formData.append('file', file)
    const result = await recognizePatientAttachment(patientId.value, formData)
    form.dischargeSummaryFile = result.fileUrl || ''
    applyRecognizedFields(result)
    ElMessage.success('出院小结上传并识别完成，已回填可识别字段，请保存修改')
  } catch (err) {
    ElMessage.error(err?.message || '上传识别失败，请稍后重试')
  } finally {
    dischargeUploading.value = false
  }
}

const previewDischargeFile = () => {
  if (!dischargeFileUrl.value) {
    ElMessage.warning('文件地址缺失，无法预览')
    return
  }
  window.open(dischargeFileUrl.value, '_blank')
}

const downloadDischargeFile = () => {
  if (!dischargeFileUrl.value) {
    ElMessage.warning('文件地址缺失，无法下载')
    return
  }
  const link = document.createElement('a')
  link.href = dischargeFileUrl.value
  link.download = dischargeFileName.value
  link.target = '_blank'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}


onMounted(() => {
  fetchDetail()
})
</script>

<template>
  <div v-loading="loading" class="user-detail-page">
    <div class="detail-header">
      <el-button :icon="ArrowLeft" plain @click="goBack">返回列表</el-button>
      <div class="header-title">
        <h1>用户详情</h1>
        <p>
          {{ subtitleName }} · 保险ID
          <span :class="{ missing: !insuranceText }">{{ insuranceText || NOT_PROVIDED }}</span>
        </p>
      </div>
    </div>

    <el-empty v-if="!loading && !patientId" description="缺少用户 id，请从用户管理仓列表进入" :image-size="110">
      <el-button type="primary" @click="goBack">返回用户管理仓</el-button>
    </el-empty>

    <template v-else>
      <section class="role-card-grid">
        <div v-for="card in roleCards" :key="card.key" class="role-card" :class="card.cardClass">
          <div class="role-main">
            <el-icon class="role-icon">
              <component :is="card.icon" />
            </el-icon>
            <div class="role-meta">
              <span class="role-label">{{ card.label }}</span>
              <span class="role-name">{{ card.name }}</span>
            </div>
          </div>
          <el-button v-if="card.canAssign !== false" link type="primary" @click="card.onClick">{{ card.action }}</el-button>
        </div>
      </section>
      <div class="flex-start card-yellow">
        <div>
          <div class="title">复查时间</div>
          <div class="value">{{ displayText(form.followupTime, NOT_PROVIDED) }}</div>
        </div>
        <div>
          <div class="title">注意事项（陪诊 / 上门服务快速查看）</div>
          <div class="value">{{ displayText(form.precautions, NOT_PROVIDED) }}</div>
        </div>
      </div>



      <el-tabs v-model="activeTab" :before-leave="beforeTabLeave" class="detail-tabs">
        <el-tab-pane v-for="tab in TABS" :key="tab.key" :label="tab.label" :name="tab.key">
          <ServiceRecordPanel v-if="tab.key === 'service'" :patient-id="patientId"
            :patient-name="rawBase.name" :patient-no="rawBase.medicalRecordNo" />

          <AttachmentPanel v-else-if="tab.key === 'attachment'" :patient-id="patientId" />
          <DietAnalysisPanel v-else-if="tab.key === 'diet'" :patient-id="patientId" />

          <ExercisePanel v-else-if="tab.key === 'exercise'" :patient-id="patientId" />
          <WeightPanel v-else-if="tab.key === 'weight'" :patient-id="patientId" />

          <BloodPanel v-else-if="tab.key === 'blood'" :patient-id="patientId" />

          <MedicationPanel v-else-if="tab.key === 'medication'" :patient-id="patientId" />
          <SleepPanel v-else-if="tab.key === 'sleep'" :patient-id="patientId" />

          <CheckReportPanel v-else-if="tab.key === 'report'" :patient-id="patientId" />

          <el-empty v-else-if="tab.key !== 'base'" description="内容待补充" :image-size="90" />

          <div v-else class="tab-body">
            <div class="tab-actions">
              <template v-if="!editing">
                <el-button :icon="EditPen" @click="enterEdit">编辑信息</el-button>
              </template>
              <template v-else>
                <el-button type="primary" :icon="UploadFilled" @click="openUpload">上传附件并识别</el-button>
                <el-button @click="cancelEdit">取消</el-button>
                <el-button type="primary" :loading="saving" @click="saveDetail">保存修改</el-button>
              </template>
            </div>

            <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
              <!-- 5.1 基本信息 -->
              <section class="info-card">
                <h2 class="card-title"><el-icon>
                    <User />
                  </el-icon>基本信息</h2>
                <el-row :gutter="16">
                  <el-col v-for="field in BASE_FIELDS" :key="field.key" :span="field.span">
                    <el-form-item :label="field.label"
                      :prop="['name', 'gender', 'birthDate', 'phone'].includes(field.key) ? field.key : ''">
                      <template v-if="!editing">
                        <span v-if="field.key === 'age'">
                          {{ displayText(ageDisplay) }}
                        </span>
                        <span v-else-if="!hasKey(form, field.key)" class="missing">
                          {{ NOT_PROVIDED }}
                        </span>
                        <span class="text-empty" v-else-if="isEmptyValue(form[field.key])">
                          暂无
                        </span>
                        <span v-else class="readonly-text">
                          {{ form[field.key] }}
                        </span>
                      </template>
                      <template v-else>
                        <el-input v-if="field.type === 'input'" v-model="form[field.key]" :readonly="field.readonly"
                          :placeholder="field.readonly ? '' : `请输入${field.label}`" />
                        <el-select v-else-if="field.type === 'select'" v-model="form[field.key]" clearable
                          class="full-width" :placeholder="`请选择${field.label}`">
                          <el-option v-for="option in field.options" :key="option" :label="option" :value="option" />
                        </el-select>
                        <el-date-picker v-else-if="field.type === 'date'" v-model="form[field.key]" type="date"
                          value-format="YYYY-MM-DD" class="full-width" placeholder="请选择日期" />
                        <el-input-number v-else-if="field.type === 'number'" v-model="form[field.key]" :min="0"
                          :disabled="field.readonly" :placeholder="field.readonly ? '由出生日期推算' : ''"
                          controls-position="right" class="full-width" />
                        <el-input v-else v-model="form[field.key]" type="textarea"
                          :autosize="{ minRows: 1, maxRows: 3 }" :placeholder="`请输入${field.label}`" />
                      </template>
                    </el-form-item>
                  </el-col>
                </el-row>
              </section>
              <!-- 5.2 医疗信息 -->
              <section class="info-card">
                <h2 class="card-title"><el-icon>
                    <FirstAidKit />
                  </el-icon>医疗信息</h2>
                <h3 class="sub-title">既往病史</h3>
                <el-row :gutter="12">
                  <el-col v-for="item in HISTORY_ITEMS" :key="item.key" :xs="12" :sm="8" :md="6">
                    <div class="history-item" :class="{ 'is-on': form.history[item.key], 'is-editable': editing }"
                      @click="editing && (form.history[item.key] = !form.history[item.key])">
                      <span class="history-label">{{ item.label }}</span>
                      <span class="history-badge" :class="form.history[item.key] ? 'badge-on' : 'badge-off'">
                        {{ form.history[item.key] ? '是' : '否' }}
                      </span>
                    </div>
                  </el-col>
                </el-row>

                <h3 class="sub-title">体征与评分</h3>
                <el-row :gutter="16">
                  <el-col :xs="12" :sm="12" :md="6">
                    <el-form-item label="血压(mmHg)">
                      <el-input v-if="editing" v-model="form.bloodPressure" placeholder="如 138/86" />
                      <span v-else-if="!hasKey(form, 'bloodPressure')" class="missing ">{{ NOT_PROVIDED }}</span>
                      <span class="text-empty" v-else-if="isEmptyValue(form.bloodPressure)">暂无</span>
                      <span v-else>{{ form.bloodPressure }}</span>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="12" :sm="12" :md="6">
                    <el-form-item label="疼痛分">
                      <el-input-number v-if="editing" v-model="form.painScore" :min="0" controls-position="right"
                        class="full-width" />
                      <span v-else-if="!hasKey(form, 'painScore')" class="missing">{{ NOT_PROVIDED }}</span>
                      <span class="text-empty" v-else-if="isEmptyValue(form.painScore)">暂无</span>
                      <span v-else>{{ form.painScore }}</span>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="12" :sm="12" :md="6">
                    <el-form-item label="营养状态">
                      <el-input v-if="editing" v-model="form.nutrition" placeholder="请输入营养状态" />
                      <span v-else-if="!hasKey(form, 'nutrition')" class="missing">{{ NOT_PROVIDED }}</span>
                      <span class="text-empty" v-else-if="isEmptyValue(form.nutrition)">暂无</span>
                      <span v-else>{{ form.nutrition }}</span>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="12" :sm="12" :md="6">
                    <el-form-item label="BMI">
                      <span v-if="isEmptyValue(bmiDisplay)" class="missing">{{ NOT_PROVIDED }}</span>
                      <span v-else>{{ bmiDisplay }}</span>
                    </el-form-item>
                  </el-col>
                </el-row>

                <h3 class="sub-title">用药与过敏</h3>
                <el-row :gutter="16">
                  <el-col :xs="24" :sm="12" :md="6">
                    <el-form-item label="烟酒史">
                      <el-input v-if="editing" v-model="form.smokingDrinking" type="textarea"
                        :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, 'smokingDrinking')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.smokingDrinking)">暂无</p>
                      <p v-else class="multiline">{{ form.smokingDrinking }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :sm="12" :md="6">
                    <el-form-item label="过敏史">
                      <el-input v-if="editing" v-model="form.allergyHistory" type="textarea"
                        :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, 'allergyHistory')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.allergyHistory)">暂无</p>
                      <p v-else class="multiline">{{ form.allergyHistory }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :sm="12" :md="6">
                    <el-form-item label="长期用药情况">
                      <el-input v-if="editing" v-model="form.longTermMedication" type="textarea"
                        :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, 'longTermMedication')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.longTermMedication)">暂无</p>
                      <p v-else class="multiline">{{ form.longTermMedication }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :sm="12" :md="6">
                    <el-form-item label="外院用药">
                      <el-input v-if="editing" v-model="form.externalMedication" type="textarea"
                        :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, 'externalMedication')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.externalMedication)">暂无</p>
                      <p v-else class="multiline">{{ form.externalMedication }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :span="24">
                    <el-form-item label="近一周使用抗凝药情况">
                      <el-input v-if="editing" v-model="form.recentAntibiotic" type="textarea"
                        :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, 'recentAntibiotic')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.recentAntibiotic)">暂无</p>
                      <p v-else class="multiline">{{ form.recentAntibiotic }}</p>
                    </el-form-item>
                  </el-col>
                </el-row>
              </section>

              <!-- 5.3 入院情况 -->
              <section class="info-card">
                <h2 class="card-title"><el-icon>
                    <Calendar />
                  </el-icon>入院情况</h2>
                <el-row :gutter="16">
                  <el-col :span="24">
                    <el-form-item label="入院诊断">
                      <el-input v-if="editing" v-model="form.admissionDiagnosis" />
                      <span v-else-if="!hasKey(form, 'admissionDiagnosis')" class="missing">{{ NOT_PROVIDED }}</span>
                      <span class="text-empty" v-else-if="isEmptyValue(form.admissionDiagnosis)">暂无</span>
                      <span v-else>{{ form.admissionDiagnosis }}</span>
                    </el-form-item>
                  </el-col>
                  <el-col :span="24">
                    <el-form-item label="入院情况">
                      <el-input v-if="editing" v-model="form.admissionCondition" type="textarea"
                        :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, 'admissionCondition')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.admissionCondition)">暂无</p>
                      <p v-else class="multiline">{{ form.admissionCondition }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :span="24">
                    <el-form-item label="诊疗经过">
                      <el-input v-if="editing" v-model="form.treatmentProcess" type="textarea"
                        :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, 'treatmentProcess')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.treatmentProcess)">暂无</p>
                      <p v-else class="multiline">{{ form.treatmentProcess }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :md="12">
                    <el-form-item label="化疗方案">
                      <el-input v-if="editing" v-model="form.chemoPlan" type="textarea" :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, 'chemoPlan')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.chemoPlan)">暂无</p>
                      <p v-else class="multiline">{{ form.chemoPlan }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :md="12">
                    <el-form-item label="多学科会诊记录">
                      <el-input v-if="editing" v-model="form.mdtRecord" type="textarea" :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, 'mdtRecord')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.mdtRecord)">暂无</p>
                      <p v-else class="multiline">{{ form.mdtRecord }}</p>
                    </el-form-item>
                  </el-col>
                </el-row>
              </section>

              <!-- 5.4 出院情况 -->
              <section class="info-card">
                <h2 class="card-title"><el-icon>
                    <Document />
                  </el-icon>出院情况</h2>
                <el-row :gutter="16">
                  <el-col :xs="24" :md="12">
                    <el-form-item label="出院情况">
                      <el-input v-if="editing" v-model="form.dischargeStatus" type="textarea" :autosize="{ minRows: 2 }"
                        placeholder="请输入出院情况" />
                      <p v-else-if="!hasKey(form, 'dischargeStatus')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.dischargeStatus)">暂无</p>
                      <p v-else class="multiline">{{ form.dischargeStatus }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :md="12">
                    <el-form-item label="出院时间">
                      <el-date-picker v-if="editing" v-model="form.dischargeDate" type="date" value-format="YYYY-MM-DD"
                        class="full-width" placeholder="请选择出院时间" />
                      <span v-else-if="!hasKey(form, 'dischargeDate')" class="missing">{{ NOT_PROVIDED }}</span>
                      <span class="text-empty" v-else-if="isEmptyValue(form.dischargeDate)">暂无</span>
                      <span v-else>{{ form.dischargeDate }}</span>
                    </el-form-item>
                  </el-col>
                  <el-col :span="24">
                    <el-form-item label="出院小结扫描件" class="discharge-file-item">
                      <div v-if="editing" class="discharge-file-card">
                        <div class="discharge-file-info">
                          <p class="discharge-file-source">数据来源：出院小结扫描件</p>
                          <p class="discharge-file-name">
                            <el-icon>
                              <Document />
                            </el-icon>
                            <span>{{ dischargeFileName || '暂未上传出院小结' }}</span>
                          </p>
                        </div>
                        <div class="discharge-file-actions">
                          <el-button type="primary" plain :icon="Refresh" :loading="dischargeUploading"
                            @click="triggerDischargeSelect">
                            {{ form.dischargeSummaryFile ? '重新上传并识别' : '上传并识别' }}
                          </el-button>
                          <template v-if="form.dischargeSummaryFile">
                            <el-button link type="primary" :icon="View" @click="previewDischargeFile">预览</el-button>
                            <el-button link type="primary" :icon="Download"
                              @click="downloadDischargeFile">下载</el-button>
                          </template>
                        </div>
                        <input :ref="setDischargeFileInput" type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                          class="hidden-input" @change="onDischargeFileChange">
                      </div>
                      <p v-else-if="!hasKey(form, 'dischargeSummaryFile')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.dischargeSummaryFile)">暂无</p>
                      <div v-else class="discharge-file-card is-readonly">
                        <div class="discharge-file-info">
                          <p class="discharge-file-source">数据来源：出院小结扫描件</p>
                          <p class="discharge-file-name">
                            <el-icon>
                              <Document />
                            </el-icon>
                            <span>{{ dischargeFileName }}</span>
                          </p>
                        </div>
                        <div class="discharge-file-actions">
                          <el-button link type="primary" :icon="View" @click="previewDischargeFile">查看</el-button>
                          <el-button link type="primary" :icon="Download" @click="downloadDischargeFile">下载</el-button>
                        </div>
                      </div>
                    </el-form-item>
                  </el-col>
                  <el-col :span="24">
                    <el-form-item label="出院诊断">
                      <el-input v-if="editing" v-model="form.dischargeDiagnosis" />
                      <span v-else-if="!hasKey(form, 'dischargeDiagnosis')" class="missing">{{ NOT_PROVIDED }}</span>
                      <span class="text-empty" v-else-if="isEmptyValue(form.dischargeDiagnosis)">暂无</span>
                      <span v-else>{{ form.dischargeDiagnosis }}</span>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :md="12">
                    <el-form-item label="病理报告">
                      <el-input v-if="editing" v-model="form.pathologyReport" type="textarea"
                        :autosize="{ minRows: 3 }" />
                      <p v-else-if="!hasKey(form, 'pathologyReport')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.pathologyReport)">暂无</p>
                      <p v-else class="multiline">{{ form.pathologyReport }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :md="12">
                    <el-form-item label="出院带药">
                      <el-input v-if="editing" v-model="form.dischargeMedication" type="textarea"
                        :autosize="{ minRows: 3 }" />
                      <p v-else-if="!hasKey(form, 'dischargeMedication')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.dischargeMedication)">暂无</p>
                      <p v-else class="multiline">{{ form.dischargeMedication }}</p>
                    </el-form-item>
                  </el-col>
                </el-row>
              </section>

              <!-- 5.5 康复管理方案 -->
              <section class="info-card">
                <h2 class="card-title"><el-icon>
                    <Tickets />
                  </el-icon>康复管理方案（各类针对性处方）</h2>
                <el-row :gutter="16">
                  <el-col :xs="24" :md="8">
                    <el-form-item label="肿瘤分期">
                      <el-select v-if="editing" v-model="form.tumorStaging" filterable allow-create clearable
                        class="full-width" placeholder="请选择肿瘤分期">
                        <el-option v-for="item in stageOptions" :key="item" :label="item" :value="item" />
                        <!-- 保留这条：当输入了不在列表里的值时，也能正常显示 -->
                        <el-option v-if="form.tumorStaging && !stageOptions.includes(form.tumorStaging)"
                          :label="form.tumorStaging" :value="form.tumorStaging" />
                      </el-select>
                      <span v-else-if="!hasKey(form, 'tumorStaging')" class="missing">{{ NOT_PROVIDED }}</span>
                      <span class="text-empty" v-else-if="isEmptyValue(form.tumorStaging)">暂无</span>
                      <span v-else>{{ form.tumorStaging }}</span>
                    </el-form-item>
                  </el-col>
                </el-row>
                <el-row :gutter="16">
                  <el-col :xs="24" :md="8">
                    <el-form-item label="饮食处方">
                      <el-input v-if="editing" v-model="form.rehabDiet" type="textarea" :autosize="{ minRows: 3 }" />
                      <p v-else-if="!hasKey(form, 'rehabDiet')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.rehabDiet)">暂无</p>
                      <p v-else class="multiline">{{ form.rehabDiet }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :md="8">
                    <el-form-item label="运动处方">
                      <el-input v-if="editing" v-model="form.rehabExercise" type="textarea"
                        :autosize="{ minRows: 3 }" />
                      <p v-else-if="!hasKey(form, 'rehabExercise')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.rehabExercise)">暂无</p>
                      <p v-else class="multiline">{{ form.rehabExercise }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :md="8">
                    <el-form-item label="睡眠处方">
                      <el-input v-if="editing" v-model="form.rehabSleep" type="textarea" :autosize="{ minRows: 3 }" />
                      <p v-else-if="!hasKey(form, 'rehabSleep')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.rehabSleep)">暂无</p>
                      <p v-else class="multiline">{{ form.rehabSleep }}</p>
                    </el-form-item>
                  </el-col>
                  <el-col :span="24">
                    <el-form-item label="复查指标">
                      <el-input v-if="editing" v-model="form.reviewItems" type="textarea" :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, 'reviewItems')" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form.reviewItems)">暂无</p>
                      <p v-else class="multiline">{{ form.reviewItems }}</p>
                    </el-form-item>
                  </el-col>
                </el-row>
              </section>

              <!-- 5.6 康复监测数据及恢复目标 -->
              <section class="info-card">
                <h2 class="card-title"><el-icon>
                    <DataAnalysis />
                  </el-icon>康复管理监测数据以及恢复目标</h2>
                <el-row :gutter="16" class="target-head">
                  <el-col :xs="24" :md="12">
                    <el-form-item label="体重目标">
                      <el-input v-if="editing" v-model="form.weightTarget" />
                      <span v-else-if="!hasKey(form, 'weightTarget')" class="missing">{{ NOT_PROVIDED }}</span>
                      <span class="text-empty" v-else-if="isEmptyValue(form.weightTarget)">暂无</span>
                      <span v-else>{{ form.weightTarget }}</span>
                    </el-form-item>
                  </el-col>
                  <el-col :xs="24" :md="12">
                    <el-form-item label="化疗状态">
                      <el-segmented v-if="editing" v-model="form.chemoStatus" :options="CHEMO_OPTIONS" />
                      <el-tag v-else-if="form.chemoStatus === '有化疗'" type="primary" effect="dark"
                        size="small">有化疗</el-tag>
                      <el-tag v-else-if="form.chemoStatus === '无化疗'" size="small">无化疗</el-tag>
                      <span v-else-if="!hasKey(form, 'chemoStatus')" class="missing">{{ NOT_PROVIDED }}</span>
                      <span class="text-empty" v-else-if="isEmptyValue(form.chemoStatus)">暂无</span>
                      <span v-else>{{ form.chemoStatus }}</span>
                    </el-form-item>
                  </el-col>
                </el-row>
                <el-row :gutter="16">
                  <el-col v-for="target in [
                    { key: 'neutrophilTarget', label: '白细胞/中性粒细胞' },
                    { key: 'hbTarget', label: '血红蛋白(HB)' },
                    { key: 'pltTarget', label: '血小板(PLT)' }
                  ]" :key="target.key" :xs="24" :md="8">
                    <el-form-item :label="`血常规目标 · ${target.label}`">
                      <el-input v-if="editing" v-model="form[target.key]" type="textarea" :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, target.key)" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form[target.key])">暂无</p>
                      <p v-else class="multiline">{{ form[target.key] }}</p>
                    </el-form-item>
                  </el-col>
                </el-row>
                <el-row :gutter="16">
                  <el-col v-for="target in [
                    { key: 'liverFunctionTarget', label: '肝功能' },
                    { key: 'kidneyFunctionTarget', label: '肾功能' },
                    { key: 'electrolytesTarget', label: '电解质' }
                  ]" :key="target.key" :xs="24" :md="8">
                    <el-form-item :label="`其他指标目标 · ${target.label}`">
                      <el-input v-if="editing" v-model="form[target.key]" type="textarea" :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, target.key)" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form[target.key])">暂无</p>
                      <p v-else class="multiline">{{ form[target.key] }}</p>
                    </el-form-item>
                  </el-col>
                </el-row>
                <div class="monitor-tips">
                  <p class="tips-title">化疗监测标准说明：</p>
                  <ul>
                    <li v-for="tip in MONITOR_TIPS" :key="tip">{{ tip }}</li>
                  </ul>
                </div>
              </section>

              <!-- 5.7 随访记录汇总（只读） -->
              <section class="info-card">
                <h2 class="card-title"><el-icon>
                    <ChatLineSquare />
                  </el-icon>复查指标（查看各项指标汇总）</h2>
                <el-row :gutter="16">
                  <el-col v-for="item in [
                    { key: 'followupDigestive', label: '消化道与营养评估' },
                    { key: 'followupImaging', label: '影像学检查' },
                    { key: 'followupTumorMarkers', label: '肿瘤标志物' },
                    { key: 'followupAdverseReactions', label: '不良反应记录' },
                    { key: 'followupComplications', label: '并发症' },
                    { key: 'followupLongTerm', label: '长期随访' }
                  ]" :key="item.key" :xs="24" :md="12">
                    <el-form-item :label="item.label">
                      <el-input v-if="editing" v-model="form[item.key]" type="textarea" :autosize="{ minRows: 2 }" />
                      <p v-else-if="!hasKey(form, item.key)" class="missing">{{ NOT_PROVIDED }}</p>
                      <p class="text-empty" v-else-if="isEmptyValue(form[item.key])">暂无</p>
                      <p v-else class="multiline">{{ form[item.key] }}</p>
                    </el-form-item>
                  </el-col>
                </el-row>
              </section>

            </el-form>
          </div>
        </el-tab-pane>
      </el-tabs>
    </template>

    <!-- 上传附件并识别弹窗 -->
    <el-dialog v-model="uploadVisible" title="上传附件并识别" width="520px" :close-on-click-modal="false" append-to-body>
      <p class="upload-subtitle">上传用户档案、病历或表格，系统将自动识别并填充基本信息字段。</p>
      <div class="upload-dragger" :class="{ 'is-dragover': dragOver }" @click="uploadInput?.click()"
        @dragover.prevent="dragOver = true" @dragleave.prevent="dragOver = false" @drop.prevent="onDrop">
        <el-icon class="upload-icon">
          <UploadFilled />
        </el-icon>
        <p class="upload-text">点击选择文件，或拖拽至此处</p>
        <p class="upload-hint">支持 PDF、JPG、PNG、DOCX，最大 20MB</p>
        <input ref="uploadInput" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx" class="hidden-input"
          @change="onInputChange">
      </div>
      <div v-if="fileList.length" class="file-list">
        <div v-for="file in fileList" :key="file.name" class="file-item">
          <span class="file-name">{{ file.name }}</span>
          <span class="file-size">{{ formatSize(file.size) }}</span>
          <el-button link type="danger" @click="fileList = []">移除</el-button>
        </div>
      </div>
      <template #footer>
        <el-button @click="uploadVisible = false">取消</el-button>
        <el-button type="primary" :disabled="!fileList.length" :loading="uploadLoading" @click="startRecognize">
        </el-button>
      </template>
    </el-dialog>

    <!-- 客服 / 陪诊师指定弹窗 -->
    <el-dialog v-model="assignVisible" :title="assignTitle" width="440px" :close-on-click-modal="false" append-to-body>
      <el-form label-position="top">
        <el-form-item :label="assignType === 'CS' ? '服务客服' : '服务陪诊师'" required>
          <el-select v-model="assignForm.staffId" class="full-width" filterable :loading="assignLoading"
            :disabled="assignLockedToSelf"
            :placeholder="assignType === 'CS' ? '请选择客服人员' : '请选择陪诊师'">
            <el-option v-for="item in assignOptions" :key="String(item.id)"
              :label="item.name || item.username || `人员 ${item.id}`" :value="String(item.id)" />
            <template #empty><span class="missing">暂无可选人员</span></template>
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="assignVisible = false">取消</el-button>
        <el-button type="primary" :loading="assignSubmitting" @click="submitAssign">确认指定</el-button>
      </template>
    </el-dialog>

    <!-- 主治医生修改：复用用户管理仓同款弹窗 -->
    <EditPatientDoctorDialog :visible="doctorDialogVisible" :record="doctorDialogRecord"
      @close="doctorDialogVisible = false" @saved="onDoctorSaved" />
  </div>
</template>

<style scoped>
.user-detail-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: 100%;
  min-height: 0;
}

:deep(.el-form-item__content)>span,
:deep(.el-form-item__content)>p {
  background-color: #f8faff;
  min-height: 30px;
  padding: 0 10px;
  border: 1px solid #e5e7eb;
  border-radius: 5px;
  width: 100%;
  font-size: 13px
}

:deep(.el-form-item__content)>p {
  padding: 10px 20px
}

.readonly-text {
  background-color: #f8faff;
  min-height: 30px;
  padding: 0 10px;
  border: 1px solid #e5e7eb;
  border-radius: 5px;
  width: 100%
}

.text-empty {
  font-size: 12px;
  color: #9ca3af;
  /* color: red; */
  min-height: 30px;
  padding: 0 10px;
  border: 1px solid #e5e7eb;
  border-radius: 5px;
  width: 100%
}

.detail-header {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.header-title h1 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}

.header-title p {
  margin: 4px 0 0;
  font-size: 13px;
  color: #6b7280;
}

.missing {
  color: #ef4444;
  font-size: 13px;
}

/* 顶部角色卡 */
.role-card-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.role-card {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 16px 18px;
  border-radius: 10px;
  border: 1px solid transparent;
}

.role-card--blue {
  background: #eff6ff;
  border-color: #dbeafe;
}

.role-card--green {
  background: #ecfdf5;
  border-color: #d1fae5;
}

.role-card--purple {
  background: #f5f3ff;
  border-color: #ede9fe;
}

.role-main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.role-icon {
  font-size: 30px;
  padding: 8px;
  border-radius: 50%;
  background: #fff;
}

.role-card--blue .role-icon {
  color: #2563eb;
  background:#dbeafe
}

.role-card--green .role-icon {
  color: #059669;
   background:#dbfce7
}

.role-card--purple .role-icon {
  color: #7c3aed;
   background:#f3e8ff
}

.role-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.role-label {
  font-size: 12px;
  color: #6b7280;
}

.role-name {
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}

.detail-tabs {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 8px 16px 18px;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* Tab 标签头固定，内容区独立滚动 */
.detail-tabs :deep(.el-tabs__header) {
  flex: 0 0 auto;
  margin-bottom: 12px;
}

.detail-tabs :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 4px;
}

.detail-tabs :deep(.el-tab-pane) {
  min-height: 100%;
}

.tab-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 100%;
}

.tab-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  position: sticky;
  top: 0;
  z-index: 5;
  padding: 10px 4px;
  margin: 0 -4px;
  background: #fff;
  border-bottom: 1px solid #eef2f7;
  border-radius: 8px 8px 0 0;
}

.info-card {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 20px;
  margin-bottom: 20px;
}

.card-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 14px;
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}

.card-title .el-icon {
  color: #4f7cff;
}

.sub-title {
  margin: 6px 0 10px;
  font-size: 13px;
  font-weight: 600;
  color: #4b5563;
  position: relative;
  padding-left: 12px;
}

:deep(.sub-title::before) {
  content: '';
  display: block;
  width: 3px;
  height: 15px;
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  /* 垂直居中 */
  background: #155dfc;
}

.full-width {
  width: 100%;
}

.readonly-text,
.multiline {
  font-size: 14px;
  color: #1f2937;
  word-break: break-all;
}

.multiline {
  margin: 0;
  white-space: pre-wrap;
  line-height: 1.6;
}

:deep(.el-form-item) {
  margin-bottom: 14px;
}

:deep(.el-form-item__label) {
  font-size: 13px;
  color: #6b7280;
  padding-bottom: 2px;
}

/* 既往病史是/否标签 */
.history-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  margin-bottom: 12px;
  border-radius: 10px;
  border: 1px solid #e5e7eb;
  background: #f9fafb;
  font-size: 13px;
  color: #4b5563;
}

.history-item.is-editable {
  cursor: pointer;
}

.history-item.is-on {
  background: #fffbeb;
  border-color: #f59e0b;
  color: #92400e;
  font-weight: 600;
}

.history-badge {
  flex: 0 0 auto;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 12px;
}

.badge-on {
  background: #f59e0b;
  color: #fff;
}

.badge-off {
  background: #e5e7eb;
  color: #6b7280;
}

.monitor-tips {
  margin: 4px 0 14px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #eff6ff;
  color: #1e40af;
  font-size: 13px;
}

.tips-title {
  margin: 0 0 6px;
  font-weight: 700;
}

.monitor-tips ul {
  margin: 0;
  padding-left: 18px;
}

.monitor-tips li {
  line-height: 1.8;
}

/* 上传识别弹窗 */
.upload-subtitle {
  margin: 0 0 14px;
  font-size: 13px;
  color: #6b7280;
}

.upload-dragger {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 34px 16px;
  border: 1.5px dashed #c7d2fe;
  border-radius: 12px;
  background: #f8faff;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.upload-dragger:hover,
.upload-dragger.is-dragover {
  border-color: #4f7cff;
  background: #eef2ff;
}

.upload-icon {
  font-size: 34px;
  color: #9ca3af;
}

.upload-text {
  margin: 4px 0 0;
  font-size: 14px;
  color: #374151;
}

.upload-hint {
  margin: 0;
  font-size: 12px;
  color: #9ca3af;
}

.hidden-input {
  display: none;
}

/* 出院小结扫描件来源卡片 */
.discharge-file-item :deep(.el-form-item__content) {
  background: transparent;
  border: none;
  padding: 0;
}

.discharge-file-card {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 18px;
  border-radius: 10px;
  background: #f0fbf4;
  border: 1px solid #c8ecd7;
}

.discharge-file-card.is-readonly {
  background: #f0fbf4;
}

.discharge-file-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.discharge-file-source {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: #15a05f;
}

.discharge-file-name {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  color: #1f2937;
  word-break: break-all;
}

.discharge-file-name .el-icon {
  flex: 0 0 auto;
  color: #15a05f;
}

.discharge-file-actions {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.file-list {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.file-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #f9fafb;
}

.file-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: #1f2937;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-size {
  font-size: 12px;
  color: #9ca3af;
}

.card-yellow {
  background: #fffbeb;
  border:1px solid  #fde68a;
  padding: 15px;
  gap:100px;
  border-radius: 10px;
}

.card-yellow .title {
  color: #db8d0e;
  margin-bottom:6px;
  font-size: 13px;
}

.card-yellow .value {
  color: #7b3306;
  font-size: 13px;
  font-weight:700
}

@media (max-width: 900px) {
  .role-card-grid {
    grid-template-columns: 1fr;
  }
}
</style>
