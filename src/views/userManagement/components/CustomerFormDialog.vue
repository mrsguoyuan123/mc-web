<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  createPatient,
  updatePatientById,
  getPatientById,
  getDictOptions,
  getDictCities
} from '../../../api/index.js'
import { HEALTH_STATUS_SELECT_OPTIONS, normalizeHealthStatus, toPage } from '../../../utils/index.js'

const props = defineProps({
  visible: { type: Boolean, default: false },
  record: { type: Object, default: null }
})
const emit = defineEmits(['close', 'saved'])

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
  attendingDoctorId: [{ required: true, message: '请选择主治医生', trigger: 'change' }]
}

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
  formRef.value?.clearValidate?.()
}

watch(
  () => props.visible,
  async (visible) => {
    if (!visible) return
    await loadDict()
    resetForm()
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
        // enableHealthManage: true
      })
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
    healthStatus: normalizeHealthStatus(form.healthStatus)
    // 「启用健康管理」开关：Patient 暂无对应后端字段，当前不持久化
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
    width="600px"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <div class="dialog-subtitle">请填写用户基本信息。</div>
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
        <el-col :span="24">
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
  margin-bottom: 16px;
  font-size: 13px;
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
</style>
