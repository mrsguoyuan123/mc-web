<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Search } from '@element-plus/icons-vue'
import {
  deleteDictDoctorsById,
  getDictOptions,
  getDoctors,
  getDoctorsStats,
  updateDoctorsStatusById,
  createDoctors,
  getDoctorsById,
  getDoctorsOptions,
  getPatientsAreaOptions,
  updateDoctorsById,
  updateDoctorsManagerById,
  uploadFile
} from '../../api/index.js'
import {
  levelOf,
  toIdValue,
  splitExpertise,
  DOCTOR_LEVEL_OPTIONS,
  DOCTOR_STATUS_OPTIONS,
  TITLE_OPTIONS,
  displayText,
  doctorStatusOf,
  resolveFileUrl
} from '../../utils/index.js'

// ===== 列表与字典状态 =====
const loading = ref(false)
const doctors = ref([])
const total = ref(0)
const emptyStats = () => ({ total: 0, chief: 0, attending: 0, resident: 0, inactive: 0 })
const stats = ref(emptyStats())
const statusLoadingId = ref('')
const deletingId = ref('')
const dict = ref({ hospitals: [], areas: [], departments: [] })
const dialogVisible = ref(false)
const dialogMode = ref('create')
const dialogDoctorId = ref('')

const query = reactive({
  keyword: '',
  hospitalId: '',
  departmentId: '',
  title: '',
  level: '',
  doctorStatus: '',
  page: 1,
  pageSize: 10
})

const hospitalMap = computed(
  () => new Map(dict.value.hospitals.map((item) => [String(item.id), item]))
)
const areaMap = computed(
  () => new Map(dict.value.areas.map((item) => [String(item.id), item.name]))
)
const deptMap = computed(
  () => new Map(dict.value.departments.map((item) => [String(item.id), item.name]))
)

// 筛选栏科室选项：选了医院则按医院过滤
const departmentOptions = computed(() => {
  if (!query.hospitalId) return dict.value.departments
  return dict.value.departments.filter(
    (item) => item.hospitalId === undefined || String(item.hospitalId) === String(query.hospitalId)
  )
})

const tableRows = computed(() => {
  if (!query.level) return doctors.value
  return doctors.value.filter((doctor) => levelOf(doctor) === query.level)
})

// 顶部统计卡片
const STAT_CARDS = [
  { key: 'total', label: '全部医生', tone: '#111827' },
  { key: 'chief', label: '主诊', tone: '#2563eb' },
  { key: 'attending', label: '主治', tone: '#16a34a' },
  { key: 'resident', label: '住院', tone: '#d97706' },
  { key: 'inactive', label: '停用', tone: '#dc2626' }
]
const statValueOf = (key) => Number(stats.value?.[key] || 0)

const fetchDict = async () => {
  try {
    const result = await getDictOptions()
    dict.value = {
      hospitals: Array.isArray(result?.hospitals) ? result.hospitals : [],
      areas: Array.isArray(result?.areas) ? result.areas : [],
      departments: Array.isArray(result?.departments) ? result.departments : []
    }
  } catch {
    dict.value = { hospitals: [], areas: [], departments: [] }
  }
}

const buildParams = () => {
  const params = { page: query.page, pageSize: query.pageSize }
  const keyword = query.keyword.trim()
  if (keyword) params.keyword = keyword
  if (query.hospitalId) params.hospitalId = toIdValue(query.hospitalId)
  if (query.departmentId) params.departmentId = toIdValue(query.departmentId)
  if (query.title) params.title = query.title
  if (query.doctorStatus) params.doctorStatus = query.doctorStatus
  return params
}

const fetchList = async () => {
  loading.value = true
  try {
    const result = await getDoctors(buildParams())
    doctors.value = Array.isArray(result?.list) ? result.list : []
    total.value = Number(result?.total) || doctors.value.length
  } catch (error) {
    doctors.value = []
    total.value = 0
    ElMessage.error(error?.message || '医生列表加载失败')
  } finally {
    loading.value = false
  }
}

const fetchStats = async () => {
  try {
    const result = await getDoctorsStats()
    const payload = result && typeof result === 'object' ? result : {}
    const pickStat = (keys) => {
      for (const key of keys) {
        if (payload[key] !== undefined && payload[key] !== null && payload[key] !== '') {
          return Number(payload[key]) || 0
        }
      }
      return 0
    }
    stats.value = {
      total: pickStat(['total', 'totalCount', 'doctorCount', 'count']),
      chief: pickStat(['chief', 'main', 'chiefCount', 'mainCount', 'chiefDoctorCount']),
      attending: pickStat(['attending', 'attendingCount', 'visitingCount']),
      resident: pickStat(['resident', 'residentCount']),
      inactive: pickStat(['inactive', 'stopped', 'inactiveCount', 'stoppedCount', 'suspendedCount', 'disabledCount'])
    }
  } catch {
    stats.value = emptyStats()
  }
}


const refreshAfterChange = () => Promise.all([fetchList(), fetchStats()])

const handleSearch = () => {
  query.page = 1
  fetchList()
}

const handleHospitalChange = () => {
  query.departmentId = ''
  handleSearch()
}

const handleReset = () => {
  Object.assign(query, {
    keyword: '',
    hospitalId: '',
    departmentId: '',
    title: '',
    level: '',
    doctorStatus: '',
    page: 1,
    pageSize: 10
  })
  fetchList()
}

const handlePageChange = (page) => {
  query.page = page
  fetchList()
}

const handleSizeChange = (size) => {
  query.pageSize = size
  query.page = 1
  fetchList()
}

const openCreate = () => {
  dialogMode.value = 'create'
  dialogDoctorId.value = ''
  dialogVisible.value = true
}

const openEdit = (row) => {
  dialogMode.value = 'edit'
  dialogDoctorId.value = String(row.id)
  dialogVisible.value = true
}

const handleStatusChange = async (row, value) => {
  const nextStatus = value ? 'ACTIVE' : 'SUSPENDED'
  try {
    await ElMessageBox.confirm(
      `确认${value ? '启用' : '停用'}医生「${row.name}」？`,
      '提示',
      { type: 'warning', confirmButtonText: value ? '启用' : '停用' }
    )
  } catch {
    return
  }
  statusLoadingId.value = String(row.id)
  try {
    await updateDoctorsStatusById(String(row.id), {
      doctorStatus: nextStatus,
      reason: value ? '管理端启用' : '管理端停用'
    })
    ElMessage.success(value ? '已启用' : '已停用')
    await refreshAfterChange()
  } catch (error) {
    ElMessage.error(error?.message || '状态更新失败，请稍后重试')
  } finally {
    statusLoadingId.value = ''
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(
      `确认删除医生「${row.name}」？\n删除后，其下级医生的归属将被清空，相关用户绑定关系需要重新配置。`,
      '删除医生',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  deletingId.value = String(row.id)
  try {
    await deleteDictDoctorsById(String(row.id))
    ElMessage.success('医生已删除')
    await refreshAfterChange()
  } catch (error) {
    ElMessage.error(error?.message || '删除失败，请稍后重试')
  } finally {
    deletingId.value = ''
  }
}

// 筛选栏字段更新（内联自 DoctorFilterBar）
const updateQueryField = (key, value) => {
  query[key] = value
  if (key !== 'keyword' && key !== 'level' && key !== 'hospitalId') handleSearch()
}
// ===== 新增 / 编辑医生弹窗（内联自 useDoctorEditDialog） =====
const createDefaultForm = () => ({
  name: '',
  phone: '',
  title: '',
  gender: '',
  hospitalId: '',
  departmentId: '',
  areaId: '',
  managerId: '',
  specialty: '',
  introduction: '',
  avatar: '',
  expertiseText: '',
  doctorStatus: 'ACTIVE'
})

const formRef = ref(null)
const dialogLoading = ref(false)
const submitting = ref(false)
const uploading = ref(false)
const areaOptions = ref([])
const managerOptions = ref([])
const form = reactive(createDefaultForm())
const originalStatus = ref('ACTIVE')
const originalManagerId = ref('')
let requestSeq = 0

const dialogTitle = computed(() => (dialogMode.value === 'edit' ? '编辑医生' : '注册医生'))

// 弹窗内科室选项：按表单所选医院过滤
const formDepartmentOptions = computed(() => {
  if (!form.hospitalId) return dict.value.departments
  return dict.value.departments.filter(
    (item) => item.hospitalId === undefined || String(item.hospitalId) === String(form.hospitalId)
  )
})

const formRules = {
  name: [{ required: true, message: '请输入医生姓名', trigger: 'blur' }],
  phone: [
    { required: true, message: '请输入联系电话', trigger: 'blur' },
    { pattern: /^1\d{10}$/, message: '请输入 11 位手机号', trigger: 'blur' }
  ],
  title: [{ required: true, message: '请选择临床职称', trigger: 'change' }],
  hospitalId: [{ required: true, message: '请选择医院', trigger: 'change' }],
  departmentId: [{ required: true, message: '请选择科室', trigger: 'change' }]
}

const derivedLevel = () => levelOf(form)
const formHospitalLevel = () => hospitalMap.value.get(String(form.hospitalId))?.level || '-'

const resetForm = () => {
  Object.assign(form, createDefaultForm())
  areaOptions.value = []
  managerOptions.value = []
  originalStatus.value = 'ACTIVE'
  originalManagerId.value = ''
  requestSeq += 1
  formRef.value?.clearValidate?.()
}

const fetchDependents = async () => {
  const seq = ++requestSeq
  const hospitalId = toIdValue(form.hospitalId)
  if (!hospitalId) {
    areaOptions.value = []
    managerOptions.value = []
    return
  }

  const params = { hospitalId }
  const departmentId = toIdValue(form.departmentId)
  if (departmentId) params.departmentId = departmentId

  const [areaResult, managerResult] = await Promise.allSettled([
    getPatientsAreaOptions({ hospitalId }),
    getDoctorsOptions(params)
  ])
  if (seq !== requestSeq) return

  areaOptions.value =
    areaResult.status === 'fulfilled' && Array.isArray(areaResult.value) ? areaResult.value : []
  const managers =
    managerResult.status === 'fulfilled' && Array.isArray(managerResult.value) ? managerResult.value : []
  managerOptions.value = managers.filter((item) => String(item.id) !== String(dialogDoctorId.value))
}

const fillForm = (detail = {}) => {
  Object.assign(form, {
    name: detail.name || '',
    phone: detail.phone || '',
    title: detail.title || '',
    gender: detail.gender || '',
    hospitalId: detail.hospitalId ? String(detail.hospitalId) : '',
    departmentId: detail.departmentId ? String(detail.departmentId) : '',
    areaId: detail.areaId ? String(detail.areaId) : '',
    managerId: detail.managerId ? String(detail.managerId) : '',
    specialty: detail.specialty || '',
    introduction: detail.introduction || '',
    avatar: detail.avatar || '',
    expertiseText: Array.isArray(detail.expertise) ? detail.expertise.join('、') : detail.expertise || '',
    doctorStatus: detail.doctorStatus || 'ACTIVE'
  })
  originalStatus.value = form.doctorStatus
  originalManagerId.value = form.managerId
}

const openDialog = async () => {
  resetForm()
  dialogLoading.value = true
  try {
    if (dialogMode.value === 'edit' && dialogDoctorId.value) {
      fillForm(await getDoctorsById(String(dialogDoctorId.value)))
    }
    await fetchDependents()
  } catch (error) {
    ElMessage.error(error?.message || '医生信息加载失败')
    dialogVisible.value = false
  } finally {
    dialogLoading.value = false
  }
}

watch(dialogVisible, (visible) => {
  if (visible) openDialog()
})

const onHospitalChange = () => {
  form.areaId = ''
  form.departmentId = ''
  form.managerId = ''
  fetchDependents()
}

const onDepartmentChange = () => {
  form.managerId = ''
  fetchDependents()
}

const handleAvatarUpload = async (file) => {
  const validType = ['image/jpeg', 'image/png'].includes(file?.type)
  const validSize = file && file.size <= 1024 * 1024
  if (!validType || !validSize) {
    ElMessage.warning('仅支持 jpg/png 格式，且文件大小不能超过 1 MB')
    return
  }
  uploading.value = true
  try {
    form.avatar = await uploadFile(file, 'avatar')
    ElMessage.success('照片上传成功')
  } catch (error) {
    ElMessage.error(error?.message || '照片上传失败')
  } finally {
    uploading.value = false
  }
}

const clearAvatar = () => {
  form.avatar = ''
}

const buildBasePayload = () => ({
  name: form.name.trim(),
  phone: form.phone.trim(),
  title: form.title,
  gender: form.gender || undefined,
  hospitalId: toIdValue(form.hospitalId),
  departmentId: toIdValue(form.departmentId),
  areaId: toIdValue(form.areaId),
  specialty: form.specialty || undefined,
  introduction: form.introduction || undefined,
  avatar: form.avatar || undefined,
  expertise: splitExpertise(form.expertiseText)
})

const handleSave = async () => {
  try {
    await formRef.value.validate()
  } catch {
    return
  }

  submitting.value = true
  try {
    const doctorId = String(dialogDoctorId.value)
    if (dialogMode.value === 'edit' && dialogDoctorId.value) {
      await updateDoctorsById(doctorId, buildBasePayload())
      if (form.doctorStatus !== originalStatus.value) {
        await updateDoctorsStatusById(doctorId, {
          doctorStatus: form.doctorStatus,
          reason: '管理端修改'
        })
      }
      if (form.managerId !== originalManagerId.value) {
        await updateDoctorsManagerById(doctorId, {
          managerId: toIdValue(form.managerId) || null
        })
      }
      ElMessage.success('医生信息保存成功')
    } else {
      await createDoctors({
        ...buildBasePayload(),
        managerId: toIdValue(form.managerId)
      })
      ElMessage.success('医生注册成功')
    }
    await refreshAfterChange()
    dialogVisible.value = false
  } catch (error) {
    ElMessage.error(error?.message || '保存失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}

// ===== 表格展示助手（内联自 DoctorTable） =====
const tableHospital = (row) => hospitalMap.value.get(String(row.hospitalId))
const displayHospital = (row) => tableHospital(row)?.name || '-'
const tableHospitalLevel = (row) => tableHospital(row)?.level || '-'
const displayArea = (row) => areaMap.value.get(String(row.areaId)) || '-'
const deptName = (row) => deptMap.value.get(String(row.departmentId)) || '-'
const statusTag = (row) => doctorStatusOf(row.doctorStatus)
const avatarText = (row) => (row.name ? String(row.name).slice(0, 1) : '医')
const countText = (value) => (Number.isFinite(Number(value)) ? `${Number(value)}` : '-')

onMounted(async () => {
  await fetchDict()
  await Promise.all([fetchList(), fetchStats()])
})
</script>
<template>
  <div class="doctor-manage-page">
    <div class="page-header">
      <div>
        <h1>医生注册与管理</h1>
        <p>管理员录入医生资料后直接完成注册，无需驻点再次审核；小程序首页“我的健康管理团队”展示主诊医生资料。</p>
      </div>
      <el-button v-can="'doctor:create'" type="primary" :icon="Plus" @click="openCreate">注册医生</el-button>
    </div>

    <div class="rule-banner">
      <div class="blue-dark">医生注册规则</div>
      <div>
        管理员提交即完成注册，不再经过驻点审核。一名主诊可管理多名主治和住院医生，一名主治可管理多名住院医生；每名主治必须归属一名主诊，每名住院必须归属一名主诊或主治。
      </div>
    </div>

    <!-- 顶部统计卡片（内联自 DoctorStatCards） -->
    <div class="doctor-stat-grid">
      <div v-for="card in STAT_CARDS" :key="card.key" class="panel doctor-stat-card">
        <span class="stat-label">{{ card.label }}</span>
        <strong class="stat-value" :style="{ color: card.tone }">{{ statValueOf(card.key) }}</strong>
      </div>
    </div>

    <!-- 筛选栏（内联自 DoctorFilterBar） -->
    <div class="panel doctor-filter-card filter-bar">
      <el-input
        v-model="query.keyword"
        class="filter-item search-input"
        clearable
        placeholder="搜索医生姓名、医院、科室、职称"
        :prefix-icon="Search"
        @keyup.enter="handleSearch"
        @clear="handleSearch"
      />
      <!-- <el-select
        v-model="query.hospitalId"
        class="filter-item"
        clearable
        filterable
        placeholder="全部医院"
        @update:model-value="(v) => updateQueryField('hospitalId', v)"
        @change="handleHospitalChange"
      >
        <el-option v-for="item in dict.hospitals" :key="String(item.id)" :label="item.name" :value="String(item.id)" />
      </el-select>
      <el-select
        v-model="query.departmentId"
        class="filter-item"
        clearable
        filterable
        placeholder="全部科室"
        @update:model-value="(v) => updateQueryField('departmentId', v)"
      >
        <el-option v-for="item in departmentOptions" :key="String(item.id)" :label="item.name" :value="String(item.id)" />
      </el-select>
      <el-select
        v-model="query.title"
        class="filter-item compact"
        clearable
        placeholder="全部职称"
        @update:model-value="(v) => updateQueryField('title', v)"
      >
        <el-option v-for="item in TITLE_OPTIONS" :key="item" :label="item" :value="item" />
      </el-select> -->
      <el-select
        v-model="query.level"
        class="filter-item compact"
        clearable
        placeholder="全部层级"
        @update:model-value="(v) => updateQueryField('level', v)"
      >
        <el-option v-for="item in DOCTOR_LEVEL_OPTIONS" :key="item" :label="item" :value="item" />
      </el-select>
      <!-- <el-select
        v-model="query.doctorStatus"
        class="filter-item compact"
        clearable
        placeholder="全部状态"
        @update:model-value="(v) => updateQueryField('doctorStatus', v)"
      >
        <el-option v-for="item in DOCTOR_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
      </el-select> -->
      <!-- <el-button type="primary" :icon="Search" @click="handleSearch">查询</el-button>
      <el-button @click="handleReset">重置</el-button> -->
    </div>

    <!-- 医生表格（内联自 DoctorTable） -->
    <div class="panel doctor-table-card">
      <el-table
        v-loading="loading"
        :data="tableRows"
        row-key="id"
        stripe
        table-layout="fixed"
        :row-class-name="({ row }) => (row.doctorStatus === 'CANCELLED' ? 'is-cancelled' : '')"
      >
        <el-table-column label="医生" min-width="150" fixed="left">
          <template #default="{ row }">
            <div class="doctor-cell">
              <el-avatar :size="35" :src="resolveFileUrl(row.avatar)">
                <el-icon><User /></el-icon>
              </el-avatar>
              <div class="doctor-meta">
                <strong>{{ displayText(row.name) }}</strong>
                <span>{{ displayText(row.phone) }}</span>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="层级" width="82" align="center">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ levelOf(row) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="临床职称" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">{{ displayText(row.title) }}</template>
        </el-table-column>
        <el-table-column label="所属上级" min-width="158">
          <template #default="{ row }">
            <div class="team-cell">
              <strong>{{ displayText(row.managerName) }}</strong>
              <!-- <span>团队 {{ countText(row.teamSize) }} 人 / 患者 {{ countText(row.patientCount) }} 人</span> -->
              <span>{{ row.teamStat }}</span>
             </div>
          </template>
        </el-table-column>
        <el-table-column label="地区" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">{{ displayArea(row) }}</template>
        </el-table-column>
        <el-table-column label="医院/科室" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="table-title">{{ displayHospital(row) }}</div>
            <div class="table-sub-title">{{ deptName(row) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="医院等级" width="80" align="center">
          <template #default="{ row }">{{ tableHospitalLevel(row) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="92" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTag(row).type" size="small" effect="light">{{ statusTag(row).text }}</el-tag>
          </template>
        </el-table-column>
         <el-table-column label="操作" width="160" fixed="right" align="center">
          <template #default="{ row }">
            <div class="op-cell">
            <el-tooltip content="编辑" placement="top">
              <el-button v-can="'doctor:update'" class="mr-10" type="primary" link @click="openEdit(row)">
                <el-icon>
                  <Edit />
                </el-icon>
              </el-button>
            </el-tooltip>
            <el-tooltip :content="row.doctorStatus === 'ACTIVE' ? '停用' : '启用'" placement="top">
              <el-switch
                v-can="'doctor:status'"
                class="mr-10"
                :model-value="row.doctorStatus === 'ACTIVE'"
                :loading="String(statusLoadingId) === String(row.id)"
                @change="(value) => handleStatusChange(row, value)"
              />
            </el-tooltip>
            <el-tooltip content="删除" placement="top">
              <el-button
                v-can="'doctor:update'"
                type="danger"
                link
                :loading="String(deletingId) === String(row.id)"
                @click="handleDelete(row)"
              >
                <el-icon>
                  <Delete />
                </el-icon>
              </el-button>
            </el-tooltip>
            </div>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无医生数据" :image-size="90" />
        </template>
      </el-table>

      <el-pagination
        class="table-pager"
        background
        :current-page="query.page"
        :page-size="query.pageSize"
        :page-sizes="[10, 20, 50, 100]"
        :total="total"
        layout="total, prev, pager, next, sizes"
        @current-change="handlePageChange"
        @size-change="handleSizeChange"
      />
    </div>

    <!-- 新增 / 编辑医生弹窗（内联自 DoctorEditDialog + DoctorFormFields + DoctorAvatarUpload） -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="600"
      append-to-body
      class="doctor-edit-dialog"
    >
      <el-form ref="formRef" v-loading="dialogLoading" :model="form" :rules="formRules" label-position="top">
        <div class="doctor-form-fields">
          <div class="sub-title">
            管理员提交后直接生效。层级关系：主诊为顶层，一名主诊可管理多名主治和住院医生，一名主治可管理多名住院医生；主治必须归属主诊，住院可归属主诊或主治。
          </div>

          <el-row :gutter="16">
            <el-col :xs="24" :sm="12">
              <el-form-item label="医生姓名" prop="name" required>
                <el-input v-model="form.name" clearable maxlength="30" placeholder="请输入医生姓名" />
              </el-form-item>
            </el-col>
            <el-col :xs="24" :sm="12">
              <el-form-item label="联系电话" prop="phone" required>
                <el-input v-model="form.phone" clearable maxlength="11" placeholder="请输入 11 位手机号" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="16">
            <el-col :xs="24" :sm="12">
              <el-form-item label="医院" prop="hospitalId" required>
                <el-select v-model="form.hospitalId" class="full-width" filterable placeholder="请选择医院" @change="onHospitalChange">
                  <el-option v-for="item in dict.hospitals" :key="String(item.id)" :label="item.name" :value="String(item.id)" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :xs="24" :sm="12">
              <el-form-item label="医院等级">
                <el-input :model-value="formHospitalLevel()" readonly placeholder="选择医院后自动显示" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="16">
            <el-col :xs="24" :sm="12">
              <el-form-item label="地区">
                <el-select v-model="form.areaId" class="full-width" clearable filterable placeholder="请选择地区">
                  <el-option v-for="item in areaOptions" :key="String(item.id)" :label="item.name" :value="String(item.id)" />
                </el-select>
              </el-form-item>
            </el-col>
            <!-- <el-col :xs="24" :sm="12">
              <el-form-item label="性别">
                <el-select v-model="form.gender" class="full-width" clearable placeholder="请选择性别">
                  <el-option v-for="item in GENDER_OPTIONS" :key="item" :label="item" :value="item" />
                </el-select>
              </el-form-item>
            </el-col> -->
          </el-row>
          <el-row :gutter="16">
            <el-col :xs="24" :sm="12">
              <el-form-item label="层级">
                <el-input :model-value="derivedLevel()" readonly placeholder="由临床职称自动派生" />
              </el-form-item>
            </el-col>
            <el-col :xs="24" :sm="12">
              <el-form-item label="所属上级">
                <el-select v-model="form.managerId" class="full-width" clearable filterable placeholder="请选择上级医生">
                  <el-option
                    v-for="item in managerOptions"
                    :key="String(item.id)"
                    :label="`${item.name}（${item.title || '-'}）`"
                    :value="String(item.id)"
                  />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="16">
            <el-col :xs="24" :sm="12">
              <el-form-item label="临床职称" prop="title" required>
                <el-select v-model="form.title" class="full-width" clearable filterable placeholder="请选择临床职称">
                  <el-option v-for="title in TITLE_OPTIONS" :key="title" :label="title" :value="title" />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="16">
            <el-col :xs="24" :sm="12">
              <el-form-item label="科室" prop="departmentId" required>
                <el-select v-model="form.departmentId" class="full-width" filterable placeholder="请选择科室" @change="onDepartmentChange">
                  <el-option v-for="item in formDepartmentOptions" :key="String(item.id)" :label="item.name" :value="String(item.id)" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :xs="24" :sm="12">
              <el-form-item label="专科">
                <el-input v-model="form.specialty" clearable placeholder="如：心血管内科" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row>
            <el-col :xs="24" :sm="12">
              <el-form-item label="状态">
                <el-select v-model="form.doctorStatus" class="full-width" placeholder="请选择状态">
                  <el-option v-for="item in DOCTOR_STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>

          <el-form-item label="医生照片">
            <div class="avatar-row">
              <el-upload
                :show-file-list="false"
                :http-request="(item) => handleAvatarUpload(item.file)"
                accept=".jpg,.jpeg,.png"
              >
                <div v-loading="uploading" class="avatar-box">
                  <el-image v-if="resolveFileUrl(form.avatar)" :src="resolveFileUrl(form.avatar)" fit="cover" class="avatar-img" />
                  <el-icon v-else><Plus /></el-icon>
                </div>
              </el-upload>
              <div class="avatar-actions">
                <span class="avatar-hint">支持 jpg/png，单文件不超过 1 MB</span>
                <el-button v-if="form.avatar" link type="danger" :icon="Close" @click="clearAvatar">清除照片</el-button>
              </div>
            </div>
          </el-form-item>

          <el-form-item label="专业擅长">
            <el-input
              v-model="form.expertiseText"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 4 }"
              placeholder="多个擅长方向请用顿号、逗号或空格分隔"
            />
          </el-form-item>

          <el-form-item label="个人简介">
            <el-input
              v-model="form.introduction"
              type="textarea"
              :autosize="{ minRows: 3, maxRows: 6 }"
              placeholder="请输入个人简介"
            />
          </el-form-item>
        </div>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSave">
          {{ dialogMode === 'edit' ? '保存修改' : '确认注册' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>
<style scoped>
/* ===== 页面骨架（原 index.vue） ===== */
.doctor-manage-page {
  min-height: 100%;
  background: #f5f7fb;
}

.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.page-header p {
  margin: 8px 0 0;
  font-size: 13px;
  color: #6b7280;
}

.filter-bar {
  margin-top: 18px;
}

/* ===== 顶部统计卡片（DoctorStatCards） ===== */
.doctor-stat-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 14px;
  margin-top: 18px;
}

.doctor-stat-card {
  margin-bottom: 0;
  padding: 18px 20px;
  min-height: 96px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.stat-label {
  font-size: 13px;
  color: #6b7280;
}

.stat-value {
  font-size: 30px;
  line-height: 1;
  font-weight: 700;
}

/* ===== 筛选栏（DoctorFilterBar） ===== */
.doctor-filter-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 16px;
}

.filter-item {
  width: 180px;
}

.filter-item.compact {
  width: 140px;
}

.search-input {
  width: 300px;
}

/* ===== 表格（DoctorTable） ===== */
.doctor-table-card {
  margin-top: 18px;
  padding: 14px 16px 18px;
}

.doctor-cell,
.team-cell {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.doctor-cell {
  flex-direction: row;
  align-items: center;
  gap: 10px;
}

.doctor-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.doctor-meta strong,
.team-cell strong {
  font-size: 13px;
  color: #111827;
}

.doctor-meta span,
.team-cell span {
  font-size: 12px;
  color: #6b7280;
}

.op-cell {
  display: inline-flex;
  justify-content: center;
}

.table-pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

:deep(.el-table) {
  --el-table-header-bg-color: #f8fafc;
  --el-table-header-text-color: #374151;
  --el-table-border-color: #eef2f7;
}

:deep(.el-table th.el-table__cell) {
  font-weight: 600;
}

:deep(.el-table__row.is-cancelled) {
  color: #9ca3af;
}

/* ===== 编辑弹窗表单（DoctorFormFields） ===== */
.full-width {
  width: 100%;
}

.sub-title {
  font-size: 12px;
  color: #9ca3af;
  margin-bottom: 10px;
}

:deep(.doctor-edit-dialog .el-dialog__body) {
  max-height: 68vh;
  overflow-y: auto;
  padding-top: 12px;
}

/* ===== 头像上传（DoctorAvatarUpload） ===== */
.avatar-row {
  display: flex;
  align-items: center;
  gap: 14px;
}

.avatar-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  border: 1px dashed #cbd5e1;
  border-radius: 8px;
  background: #f8fafc;
  color: #94a3b8;
  overflow: hidden;
  cursor: pointer;
}

.avatar-img {
  width: 100%;
  height: 100%;
}

.avatar-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.avatar-hint {
  font-size: 12px;
  color: #94a3b8;
}

/* ===== 响应式 ===== */
@media (max-width: 1000px) {
  .doctor-stat-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .page-header {
    flex-direction: column;
  }

  .doctor-stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .filter-item,
  .search-input {
    width: 100%;
  }
}
</style>
