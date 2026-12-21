<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Connection } from '@element-plus/icons-vue'
import {
  createPatient,
  updatePatientById,
  getPatientById,
  getStaffPage,
  getDictOptions,
  getDictCities
} from '../../../api/index.js'
import {
  HEALTH_STATUS_SELECT_OPTIONS,
  getServiceAssignmentPolicy,
  normalizeHealthStatus,
  normalizeServiceStaffOptions,
  toPage
} from '../../../utils/index.js'
import { useAuthStore } from '../../../stores/auth.js'

const props = defineProps({
  visible: { type: Boolean, default: false },
  record: { type: Object, default: null }
})
const emit = defineEmits(['close', 'saved'])
const auth = useAuthStore()
const assignmentPolicy = getServiceAssignmentPolicy(auth)

const formRef = ref(null)
const submitting = ref(false)
const dict = ref({ hospitals: [], areas: [], departments: [], doctors: [] })
const cityOptions = ref([])
const cityLoading = ref(false)
const cityRequestSeq = ref(0)
let citySearchTimer = null
let unmounted = false

const createDefaultForm = () => ({
  name: '',
  age: '',
  gender: '男',
  phone: '',
  address: '',
  emergencyContactTitle: '',
  emergencyContactPhone: '',
  region: '',
  areaId: '',
  hospitalId: '',
  departmentId: '',
  attendingDoctorId: '',
  diseaseIntro: '',
  surgeryType: '',
  surgeryDate: '',
  recheckTime: '',
  precautions: '',
  healthStatus: '',
  serviceStartsAt: '',
  serviceExpiresAt: '',
  matchedCsId: '',
  matchedStationId: '',
  // enableHealthManage: true
})

const form = reactive(createDefaultForm())

const isEdit = computed(() => !!(props.record && props.record.id))

const getRecordHealthStatus = (record) =>
  record?.healthStatus ??
  record?.healthSnapshot?.healthStatus ??
  record?.healthState ??
  record?.health?.status

const rules = {
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  age: [{ required: true, message: '请输入年龄', trigger: 'blur' }],
  phone: [
    { required: true, message: '请输入电话号码', trigger: 'blur' },
    { pattern: /^1\d{10}$/, message: '请输入 11 位手机号', trigger: 'blur' }
  ],
  region: [{ required: true, message: '请选择区域', trigger: 'change' }],
  hospitalId: [{ required: true, message: '请选择医院', trigger: 'change' }],
  departmentId: [{ required: true, message: '请选择科室', trigger: 'change' }],
  attendingDoctorId: [{ required: true, message: '请选择主治医生', trigger: 'change' }],
  serviceExpiresAt: [{ required: true, message: '请选择合同到期时间', trigger: 'change' }]
}

const staffOptions = reactive({ CS: [], CAREGIVER: [] })
const staffLoading = reactive({ CS: false, CAREGIVER: false })
const initialServiceIds = reactive({ CS: '', CAREGIVER: '' })
const canAssignService = computed(
  () => assignmentPolicy.canAssign('CS') || assignmentPolicy.canAssign('CAREGIVER')
)
const serviceDescription = computed(() => {
  if (assignmentPolicy.isCs) return '客服仅可将本人绑定为服务客服，驻点人员可自由选择。'
  if (assignmentPolicy.isStation) return '驻点仅可将本人绑定为服务驻点，客服人员可自由选择。'
  return '管理员可为用户分配任意客服和驻点人员。'
})

const buildAssignOptions = (type, selectedId) => {
  const forcedId = assignmentPolicy.forcedStaffId(type)
  const baseList = staffOptions[type] || []
  const list = forcedId
    ? baseList.filter((item) => item.id === forcedId || item.id === String(selectedId || ''))
    : [...baseList]
  if (forcedId && !list.some((item) => item.id === forcedId) && assignmentPolicy.selfStaff) {
    list.unshift({ ...assignmentPolicy.selfStaff })
  }
  if (selectedId && !list.some((item) => item.id === String(selectedId))) {
    list.unshift({
      id: String(selectedId),
      name: `当前绑定人员 ${selectedId}`,
      disabled: Boolean(forcedId && String(selectedId) !== forcedId)
    })
  }
  return list.map((item) => ({
    ...item,
    disabled: Boolean(item.disabled || (forcedId && item.id !== forcedId && item.id === String(selectedId)))
  }))
}

const csOptions = computed(() => buildAssignOptions('CS', form.matchedCsId))
const stationOptions = computed(() => buildAssignOptions('CAREGIVER', form.matchedStationId))

const hospitalOptions = computed(() => {
  const area = (dict.value.areas || []).find((item) => item.name === form.region)
  if (!area || !area.hospitalId) return dict.value.hospitals || []
  return (dict.value.hospitals || []).filter((item) => String(item.id) === String(area.hospitalId))
})

const departmentOptions = computed(() =>
  (dict.value.departments || []).filter((item) => String(item.hospitalId) === String(form.hospitalId))
)

const doctorOptions = computed(() =>
  (dict.value.doctors || []).filter(
    (item) =>
      String(item.hospitalId) === String(form.hospitalId) &&
      (!form.departmentId || String(item.departmentId) === String(form.departmentId))
  )
)

const loadDict = async () => {
  try {
    const res = await getDictOptions()
    dict.value = {
      hospitals: res?.hospitals || [],
      areas: res?.areas || [],
      departments: res?.departments || [],
      doctors: res?.doctors || []
    }
  } catch {
    dict.value = { hospitals: [], areas: [], departments: [], doctors: [] }
  }
}

const getCityName = (item) => {
  if (typeof item === 'string') return item
  return item?.name || item?.cityName || item?.city || item?.label || item?.value || ''
}

const mergeSelectedCity = () => {
  const cityName = String(form.region || '').trim()
  if (cityName && !cityOptions.value.includes(cityName)) {
    cityOptions.value.unshift(cityName)
  }
}

const loadCityOptions = async (keyword = '') => {
  if (unmounted) return
  const seq = ++cityRequestSeq.value
  cityLoading.value = true
  try {
    const page = toPage(
      await getDictCities({
        keyword: keyword?.trim() || undefined,
        page: 1,
        pageSize: 20
      })
    )
    if (seq !== cityRequestSeq.value) return
    cityOptions.value = [...new Set(page.list.map(getCityName).filter(Boolean))]
    mergeSelectedCity()
  } catch {
    if (!unmounted && seq === cityRequestSeq.value) {
      cityOptions.value = form.region ? [form.region] : []
    }
  } finally {
    if (!unmounted && seq === cityRequestSeq.value) cityLoading.value = false
  }
}

const searchCities = (keyword) => {
  clearTimeout(citySearchTimer)
  citySearchTimer = setTimeout(() => loadCityOptions(keyword), 300)
}

const onCityVisibleChange = (visible) => {
  if (visible) loadCityOptions('')
}

const resetForm = () => {
  Object.assign(form, createDefaultForm())
  initialServiceIds.CS = ''
  initialServiceIds.CAREGIVER = ''
  if (assignmentPolicy.forcedStaffId('CS')) form.matchedCsId = assignmentPolicy.forcedStaffId('CS')
  if (assignmentPolicy.forcedStaffId('CAREGIVER')) {
    form.matchedStationId = assignmentPolicy.forcedStaffId('CAREGIVER')
  }
  formRef.value?.clearValidate?.()
}

const loadStaffOptions = async () => {
  if (!canAssignService.value) return
  await Promise.allSettled(
    ['CS', 'CAREGIVER'].map(async (type) => {
      staffLoading[type] = true
      try {
        if (assignmentPolicy.forcedStaffId(type)) {
          staffOptions[type] = assignmentPolicy.selfStaff ? [{ ...assignmentPolicy.selfStaff }] : []
          return
        }
        const res = await getStaffPage({
          personType: type,
          status: 1,
          page: 1,
          pageSize: 100
        })
        staffOptions[type] = normalizeServiceStaffOptions(res)
      } catch {
        staffOptions[type] = []
      } finally {
        staffLoading[type] = false
      }
    })
  )
}

watch(
  () => props.visible,
  async (visible) => {
    if (!visible) return
    await loadDict()
    resetForm()
    void loadStaffOptions()
    await loadCityOptions('')
    if (props.record) {
      const recordId = String(props.record.id || '')
      let r = props.record
      if (recordId) {
        try {
          const detail = await getPatientById(recordId)
          if (!props.visible || String(props.record?.id || '') !== recordId) return
          r = { ...r, ...(detail || {}) }
        } catch {}
      }
      const area = (dict.value.areas || []).find((item) => String(item.id) === String(r.areaId))
      const healthStatus = getRecordHealthStatus(r)
      Object.assign(form, {
        name: r.name || '',
        age: r.age ?? '',
        gender: r.gender || '男',
        phone: r.phone || '',
        address: r.address || '',
        emergencyContactTitle: r.emergencyContactTitle || '',
        emergencyContactPhone: r.emergencyContactPhone || '',
        region: r.region || area?.name || '',
        areaId: r.areaId ? String(r.areaId) : '',
        hospitalId: r.hospitalId ? String(r.hospitalId) : '',
        departmentId: r.departmentId ? String(r.departmentId) : '',
        attendingDoctorId: r.attendingDoctorId ? String(r.attendingDoctorId) : '',
        diseaseIntro: r.diseaseIntro || '',
        surgeryType: r.surgeryType || '',
        surgeryDate: r.surgeryDate ? String(r.surgeryDate).slice(0, 10) : '',
        recheckTime: r.recheckTime ? String(r.recheckTime).slice(0, 10) : '',
        precautions: r.precautions || '',
        healthStatus: normalizeHealthStatus(healthStatus || 'GOOD'),
        serviceStartsAt: r.serviceStartsAt ? String(r.serviceStartsAt).slice(0, 10) : '',
        serviceExpiresAt: r.serviceExpiresAt ? String(r.serviceExpiresAt).slice(0, 10) : '',
        matchedCsId: r.matchedCsId ? String(r.matchedCsId) : '',
        matchedStationId: r.matchedStationId ? String(r.matchedStationId) : '',
        // enableHealthManage: true
      })
      initialServiceIds.CS = form.matchedCsId
      initialServiceIds.CAREGIVER = form.matchedStationId
      if (!form.matchedCsId && assignmentPolicy.forcedStaffId('CS')) {
        form.matchedCsId = assignmentPolicy.forcedStaffId('CS')
      }
      if (!form.matchedStationId && assignmentPolicy.forcedStaffId('CAREGIVER')) {
        form.matchedStationId = assignmentPolicy.forcedStaffId('CAREGIVER')
      }
      mergeSelectedCity()
    }
  }
)

const onRegionChange = () => {
  mergeSelectedCity()
  const area = (dict.value.areas || []).find((item) => item.name === form.region)
  form.areaId = area ? String(area.id) : ''
  form.hospitalId = ''
  form.departmentId = ''
  form.attendingDoctorId = ''
}

const onRegionClear = () => {
  form.areaId = ''
  form.hospitalId = ''
  form.departmentId = ''
  form.attendingDoctorId = ''
}

const onHospitalChange = () => {
  form.departmentId = ''
  form.attendingDoctorId = ''
}

const onDepartmentChange = () => {
  form.attendingDoctorId = ''
}

const setRecheckTimeNone = () => {
  form.recheckTime = '无'
}

const handleClose = () => emit('close')

onBeforeUnmount(() => {
  unmounted = true
  clearTimeout(citySearchTimer)
})

const handleSubmit = async () => {
  await formRef.value.validate()
  if (!Number.isFinite(Number(form.age)) || Number(form.age) <= 0) {
    ElMessage.warning('年龄需为正整数')
    return
  }
  const payload = {
    name: form.name.trim(),
    age: Number(form.age),
    gender: form.gender,
    phone: form.phone.trim(),
    address: form.address.trim() || undefined,
    emergencyContactTitle: form.emergencyContactTitle.trim() || undefined,
    emergencyContactPhone: form.emergencyContactPhone.trim() || undefined,
    region: form.region,
    areaId: form.areaId ? String(form.areaId) : undefined,
    hospitalId: form.hospitalId ? String(form.hospitalId) : undefined,
    departmentId: form.departmentId ? String(form.departmentId) : undefined,
    attendingDoctorId: form.attendingDoctorId ? String(form.attendingDoctorId) : undefined,
    diseaseIntro: form.diseaseIntro || undefined,
    surgeryType: form.surgeryType || undefined,
    surgeryDate: form.surgeryDate || undefined,
    recheckTime: form.recheckTime || undefined,
    precautions: form.precautions?.trim() || undefined,
    healthStatus: normalizeHealthStatus(form.healthStatus),
    serviceStartsAt: form.serviceStartsAt ? `${form.serviceStartsAt} 00:00:00` : undefined,
    serviceExpiresAt: form.serviceExpiresAt ? `${form.serviceExpiresAt} 23:59:59` : undefined
    // 「启用健康管理」开关：Patient 暂无对应后端字段，当前不持久化
  }
  if (assignmentPolicy.canAssign('CS') && (!isEdit.value || form.matchedCsId !== initialServiceIds.CS)) {
    payload.matchedCsId = assignmentPolicy.forcedStaffId('CS') || form.matchedCsId || undefined
  }
  if (
    assignmentPolicy.canAssign('CAREGIVER') &&
    (!isEdit.value || form.matchedStationId !== initialServiceIds.CAREGIVER)
  ) {
    payload.matchedStationId =
      assignmentPolicy.forcedStaffId('CAREGIVER') || form.matchedStationId || undefined
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      await updatePatientById(String(props.record.id), payload)
      ElMessage.success('保存成功')
    } else {
      await createPatient(payload)
      ElMessage.success('新增成功')
    }
    emit('saved')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    :model-value="visible"
    :title="isEdit ? '编辑用户' : '新增用户'"
    width="760px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <div class="dialog-subtitle">请填写用户基本信息和服务关系</div>
    <!-- <el-alert
      v-if="!dict.hospitals.length"
      type="warning"
      :closable="false"
      show-icon
      title="机构字典暂无数据"
      description="区域/医院/科室/医生下拉来自 /dict/options，字典为空时无法选择，请先在机构管理中维护。"
      class="dict-tip"
    /> -->
    <el-form ref="formRef" :model="form" :rules="rules" label-width="110px" label-position="top">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="姓名" prop="name">
            <el-input v-model="form.name" placeholder="请输入姓名" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="年龄" prop="age">
            <el-input v-model="form.age" placeholder="请输入年龄" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="性别">
            <el-select v-model="form.gender" class="full-width">
              <el-option label="男" value="男" />
              <el-option label="女" value="女" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="联系电话" prop="phone">
            <el-input v-model="form.phone" placeholder="请输入电话号码" maxlength="11" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="24">
          <el-form-item label="地址">
            <el-input v-model="form.address" placeholder="请输入详细地址" maxlength="255" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="紧急联系人">
            <el-input v-model="form.emergencyContactTitle" placeholder="请输入联系人姓名或称谓" maxlength="50" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="紧急联系人电话">
            <el-input v-model="form.emergencyContactPhone" placeholder="请输入紧急联系人电话" maxlength="20" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="区域" prop="region">
            <el-select
              v-model="form.region"
              class="full-width"
              filterable
              remote
              clearable
              :loading="cityLoading"
              :remote-method="searchCities"
              placeholder="请选择区域"
              @change="onRegionChange"
              @clear="onRegionClear"
              @visible-change="onCityVisibleChange"
            >
              <el-option v-for="city in cityOptions" :key="city" :label="city" :value="city" />
              <template #empty>
                <span>{{ cityLoading ? '加载中...' : '暂无匹配城市' }}</span>
              </template>
            </el-select>
          </el-form-item>
        </el-col>
         <el-col :span="12">
          <el-form-item label="医院" prop="hospitalId">
            <el-select
              v-model="form.hospitalId"
              :placeholder="form.region ? '请选择医院' : '请先选择区域'"
              class="full-width"
              @change="onHospitalChange"
            >
              <el-option v-for="item in hospitalOptions" :key="item.id" :label="item.name" :value="String(item.id)" />
            </el-select>
          </el-form-item>
        </el-col>
       
        <el-col :span="12">
          <el-form-item label="科室" prop="departmentId">
            <el-select
              v-model="form.departmentId"
              :placeholder="form.hospitalId ? '请选择科室' : '请先选择医院'"
              class="full-width"
              @change="onDepartmentChange"
            >
              <el-option v-for="item in departmentOptions" :key="item.id" :label="item.name" :value="String(item.id)" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="主治医生" prop="attendingDoctorId">
            <el-select
              v-model="form.attendingDoctorId"
              :placeholder="form.departmentId ? '请选择主治医生' : '请先选择科室'"
              class="full-width"
            >
              <el-option
                v-for="item in doctorOptions"
                :key="item.id"
                :label="`${item.name}${item.title ? `（${item.title}）` : ''}`"
                :value="String(item.id)"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="疾病诊断">
            <el-input v-model="form.diseaseIntro" placeholder="如：冠心病" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="手术类型">
            <el-input v-model="form.surgeryType" placeholder="如：冠脉支架植入术" clearable />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="手术时间">
            <el-date-picker
              v-model="form.surgeryDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="请选择手术时间"
              class="full-width"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="复查时间（无安排则填“无”）" prop="recheckTime">
            <div class="recheck-time-row">
              <el-date-picker
                v-if="form.recheckTime !== '无'"
                v-model="form.recheckTime"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="请选择复查时间"
                class="full-width"
              />
              <el-input v-else v-model="form.recheckTime" class="full-width" clearable />
              <el-button @click="setRecheckTimeNone">填写无</el-button>
            </div>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="健康状态">
            <el-select v-model="form.healthStatus" class="full-width">
              <el-option
                v-for="item in HEALTH_STATUS_SELECT_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="注意事项（陪诊/上门服务快速查看）" prop="precautions">
            <el-input
              v-model="form.precautions"
              type="textarea"
              :rows="4"
              maxlength="1024"
              show-word-limit
              placeholder="请输入陪诊或上门服务时需要快速查看的注意事项"
            />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="合同开始时间" prop="serviceStartsAt">
            <el-date-picker v-model="form.serviceStartsAt" type="date" value-format="YYYY-MM-DD"
              placeholder="请选择合同开始时间" class="full-width" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="合同到期时间" prop="serviceExpiresAt">
            <el-date-picker v-model="form.serviceExpiresAt" type="date" value-format="YYYY-MM-DD"
              placeholder="请选择合同到期时间" class="full-width" />
          </el-form-item>
        </el-col>
        <el-col v-if="canAssignService" :span="24">
          <section class="service-relation-section">
            <div class="service-relation-head">
              <el-icon><Connection /></el-icon>
              <div>
                <strong>服务关系</strong>
                <p>{{ serviceDescription }}</p>
              </div>
            </div>
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="服务客服">
                  <el-select v-model="form.matchedCsId" class="full-width" filterable
                    :loading="staffLoading.CS"
                    :disabled="!assignmentPolicy.canAssign('CS')"
                    :clearable="!assignmentPolicy.isSelfLocked('CS')" placeholder="请选择服务客服">
                    <el-option v-for="item in csOptions" :key="item.id" :label="item.name" :value="item.id"
                      :disabled="item.disabled" />
                    <template #empty><span>暂无可选客服</span></template>
                  </el-select>
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="服务驻点">
                  <el-select v-model="form.matchedStationId" class="full-width" filterable
                    :loading="staffLoading.CAREGIVER"
                    :disabled="!assignmentPolicy.canAssign('CAREGIVER')"
                    :clearable="!assignmentPolicy.isSelfLocked('CAREGIVER')" placeholder="请选择服务驻点">
                    <el-option v-for="item in stationOptions" :key="item.id" :label="item.name" :value="item.id"
                      :disabled="item.disabled" />
                    <template #empty><span>暂无可选驻点人员</span></template>
                  </el-select>
                </el-form-item>
              </el-col>
            </el-row>
          </section>
        </el-col>
        <!-- <el-col :span="24">
          <el-form-item label="健康管理">
            <el-checkbox v-model="form.enableHealthManage">启用健康管理</el-checkbox>
            <span class="field-hint">（Patient 暂无对应后端字段，当前不持久化）</span>
          </el-form-item>
        </el-col> -->
      </el-row>
    </el-form>
    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.dialog-subtitle {
  margin: -4px 0 22px;
  font-size: 15px;
  color: #9ca3af;
}

.dict-tip {
  margin-bottom: 14px;
}

.full-width {
  width: 100%;
}

.recheck-time-row {
  display: flex;
  gap: 8px;
  width: 100%;
}

.recheck-time-row .el-button {
  flex: 0 0 auto;
}

.field-hint {
  font-size: 12px;
  color: #9ca3af;
}

.service-relation-section {
  width: 100%;
  padding: 18px 18px 2px;
  background: #f5f9ff;
  border: 1px solid #dbeafe;
  border-radius: 14px;
}

.service-relation-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 16px;
  color: #2563eb;
}

.service-relation-head > .el-icon {
  margin-top: 3px;
  font-size: 20px;
}

.service-relation-head strong {
  display: block;
  font-size: 16px;
  color: #1f2937;
}

.service-relation-head p {
  margin: 5px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: #8a94a6;
}

.service-relation-section :deep(.el-form-item__label) {
  padding-bottom: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #374151;
}
</style>
