<script setup>
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  createDoctors,
  getCaregiverScope,
  getCaregiverConversationsDepartments,
  getCaregiverConversationsHospitals,
  getDoctors,
  getDoctorsOptions,
  getPatientsAreaOptions,
  getStaffCaregiverAreas
} from '../../api/index.js'
import {
  DOCTOR_STATUS_TAG,
  DOCTOR_STATUS_TEXT,
  MISSING_TEXT,
  TITLE_OPTIONS as DOCTOR_TITLE_OPTIONS,
  isMissing,
  safeParseJson,
  toPage
} from '@/utils/index.js'

const flowSteps = [
  '驻点按管理员相同字段录入医生资料',
  '提交后立即写入医生角色库',
  '管理员可在医生管理仓继续维护团队与用户关系'
]

// 注册渠道转义：STATION / STATION_ASSIST 均为驻点协助，未知值回退展示原文
const CHANNEL_TEXT = {
  STATION: '驻点协助',
  STATION_ASSIST: '驻点协助',
  ADMIN: '管理员'
}

const createDefaultForm = () => ({
  name: '',
  title: '',
  specialty: '',
  phone: '',
  hospitalId: '',
  areaId: '',
  departmentId: '',
  managerId: ''
})

const formRef = ref(null)
const form = reactive(createDefaultForm())
const submitting = ref(false)

/* ---------- 注册责任留痕：getCaregiverScope 返回 scopeJson，结构做容错解析 ---------- */

const scopeRaw = ref(null)

const scopeModel = computed(() => {
  const parsed = safeParseJson(scopeRaw.value, null)
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
})

const operatorName = ref(localStorage.getItem('name') || '')
const caregiverAreaList = ref([])
const caregiverAreaText = computed(() => {
  if (!caregiverAreaList.value.length) return '-'
  return caregiverAreaList.value.map(a => a.name).join('、')
})

const fetchCaregiverAreas = async () => {
  try {
    const res = await getStaffCaregiverAreas()
    console.log(2222222, res)
    caregiverAreaList.value = Array.isArray(res) ? res : []
  } catch {
    caregiverAreaList.value = []
  }
}
const hospitalOptions = ref([])
const areaOptions = ref([])
const departmentOptions = ref([])
const managerOptions = ref([])
const departmentMapList = ref([])
const recentLoading = ref(false)
const recentList = ref([])

const rules = {
  name: [
    { required: true, message: '请输入医生姓名', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        const name = String(value || '').trim()
        if (!name) return callback(new Error('请输入医生姓名'))
        if (name.length < 2 || name.length > 20) {
          return callback(new Error('医生姓名需为 2-20 字'))
        }
        callback()
      },
      trigger: 'blur'
    }
  ],
  title: [{ required: true, message: '请选择职称', trigger: 'change' }],
  phone: [
    { required: true, message: '请输入 11 位手机号', trigger: 'blur' },
    { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的 11 位手机号', trigger: 'blur' }
  ],
  hospitalId: [{ required: true, message: '请选择医院', trigger: 'change' }],
  areaId: [{ required: true, message: '请选择区域', trigger: 'change' }],
  departmentId: [{ required: true, message: '请选择科室', trigger: 'change' }]
}

const hospitalMap = computed(() => {
  const map = new Map()
  hospitalOptions.value.forEach((item) => {
    if (item && !isMissing(item.id)) map.set(String(item.id), item.name)
  })
  return map
})

const departmentMap = computed(() => {
  const map = new Map()
  departmentMapList.value.forEach((item) => {
    if (item && !isMissing(item.id)) map.set(String(item.id), item.name)
  })
  return map
})

const mergeDepartments = (list) => {
  if (!Array.isArray(list)) return
  const unique = new Map(departmentMapList.value.map((item) => [String(item.id), item]))
  list.forEach((item) => {
    if (item && !isMissing(item.id)) unique.set(String(item.id), item)
  })
  departmentMapList.value = [...unique.values()]
}

const fetchHospitals = async () => {
  try {
    const list = await getCaregiverConversationsHospitals()
    hospitalOptions.value = Array.isArray(list) ? list : []
  } catch {
    hospitalOptions.value = []
  }
}

const fetchScope = async () => {
  try {
    const res = await getCaregiverScope()
    scopeRaw.value = res?.scopeJson ?? res
  } catch {
    scopeRaw.value = null
  }
}

const onHospitalChange = async (hospitalId) => {
  form.areaId = ''
  form.departmentId = ''
  form.managerId = ''
  areaOptions.value = []
  departmentOptions.value = []
  managerOptions.value = []

  if (isMissing(hospitalId)) return

  const id = String(hospitalId)
  const [areaResult, departmentResult] = await Promise.allSettled([
    getPatientsAreaOptions({ hospitalId: id }),
    getCaregiverConversationsDepartments({ hospitalId: id })
  ])

  if (areaResult.status === 'fulfilled' && Array.isArray(areaResult.value)) {
    areaOptions.value = areaResult.value.filter((item) => Number(item?.status) !== 0)
  }

  if (departmentResult.status === 'fulfilled' && Array.isArray(departmentResult.value)) {
    departmentOptions.value = departmentResult.value
    mergeDepartments(departmentResult.value)
  }
}

const onAreaChange = () => {
  form.departmentId = ''
  form.managerId = ''
  managerOptions.value = []
}

const loadManagerOptions = async () => {
  if (isMissing(form.hospitalId) || isMissing(form.departmentId)) {
    managerOptions.value = []
    return
  }

  try {
    const list = await getDoctorsOptions({
      hospitalId: String(form.hospitalId),
      departmentId: String(form.departmentId)
    })
    managerOptions.value = Array.isArray(list) ? list : []
  } catch {
    managerOptions.value = []
  }
}

const onDepartmentChange = () => {
  form.managerId = ''
  loadManagerOptions()
}

const managerLabel = (item) => {
  const name = item?.name || MISSING_TEXT
  return isMissing(item?.title) ? name : `${name}（${item.title}）`
}

const fetchRecentDoctors = async () => {
  recentLoading.value = true
  try {
    const pageResult = toPage(await getDoctors({ page: 1, pageSize: 6 }))
    recentList.value = [...pageResult.list]
      .sort((a, b) => Date.parse(b?.createTime || 0) - Date.parse(a?.createTime || 0))
      .slice(0, 6)

    const hospitalIds = [
      ...new Set(
        recentList.value
          .map((item) => item?.hospitalId)
          .filter((id) => !isMissing(id))
          .map(String)
      )
    ]

    const results = await Promise.allSettled(
      hospitalIds.map((hospitalId) =>
        getCaregiverConversationsDepartments({ hospitalId })
      )
    )
    results.forEach((result) => {
      if (result.status === 'fulfilled' && Array.isArray(result.value)) {
        mergeDepartments(result.value)
      }
    })
  } catch {
    recentList.value = []
  } finally {
    recentLoading.value = false
  }
}

const doctorNameText = (row) => {
  const value = row?.name
  return isMissing(value) ? MISSING_TEXT : String(value)
}

const entrySourceText = (row) => {
  const value = row?.entrySource
  if (isMissing(value)) return MISSING_TEXT
  return CHANNEL_TEXT[value] || String(value)
}

const idNameText = (id, map) => {
  if (isMissing(id)) return MISSING_TEXT
  return map.get(String(id)) || String(id)
}

const hospitalNameText = (row) => idNameText(row?.hospitalId, hospitalMap.value)
const departmentNameText = (row) => idNameText(row?.departmentId, departmentMap.value)

const statusValue = (row) => row?.doctorStatus

const statusLabel = (row) => {
  const value = statusValue(row)
  if (isMissing(value)) return MISSING_TEXT
  return DOCTOR_STATUS_TEXT[value] || String(value)
}

const statusKnown = (row) => {
  const value = statusValue(row)
  return !isMissing(value) && Boolean(DOCTOR_STATUS_TEXT[value])
}

const resetForm = () => {
  formRef.value?.resetFields?.()
  Object.assign(form, createDefaultForm())
  areaOptions.value = []
  departmentOptions.value = []
  managerOptions.value = []
  // 清空 select 会触发 change 校验，需等表单更新后再清除残留的红色校验提示
  nextTick(() => {
    formRef.value?.clearValidate?.()
  })
}

const handleSubmit = async () => {
  try {
    await formRef.value.validate()
  } catch {
    return
  }

  submitting.value = true
  try {
    const payload = {
      name: form.name.trim(),
      title: form.title,
      phone: form.phone,
      hospitalId: String(form.hospitalId),
      areaId: String(form.areaId),
      departmentId: String(form.departmentId)
    }
    const specialty = form.specialty.trim()
    if (specialty) payload.specialty = specialty
    if (!isMissing(form.managerId)) {
      payload.managerId = String(form.managerId)
    }

    await createDoctors(payload)
    ElMessage.success('医生角色添加成功')
    resetForm()
    fetchRecentDoctors()
  } catch (err) {
    ElMessage.error(err?.message || '医生角色添加失败')
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  fetchHospitals()
  fetchScope()
  fetchCaregiverAreas()
  fetchRecentDoctors()
})
</script>

<template>
  <div class="doctor-create">
    <!-- 标题区 -->
    <header class="page-header">
      <h1>医生角色添加</h1>
      <p>驻点可协助管理员注册医生角色。录入方式与管理员端“新建医生”一致，提交后直接进入医生管理仓。</p>
    </header>

    <!-- 范围条：浅蓝底 + 图标 + 文案 -->
    <div class="scope-bar panel">
      <div class="flex-start mb-10">
        <el-icon class="scope-icon mr-10 ">
          <InfoFilled />
        </el-icon>
        <div class="scope-label">驻点协助注册通道</div>
      </div>
      <div>本入口只负责创建医生基础角色，不包含医生执照或资质附件，也不进入审核队列。管理员可在医生管理仓继续维护团队关系、状态和负责用户。</div>
    </div>
    <div class="page-layout">

      <div class="main-column">

        <div class="panel form-panel">
          <div class="panel-header">
            <el-icon class="panel-header-icon">
              <UserFilled />
            </el-icon>
            <h2 class="panel-title">新增医生信息</h2>
          </div>
          <el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="doctor-form">
            <div class="form-grid">
              <el-form-item label="医生姓名" prop="name">
                <el-input v-model="form.name" placeholder="例如：周医生" maxlength="20" clearable />
              </el-form-item>

              <el-form-item label="职称" prop="title">
                <el-select v-model="form.title" placeholder="请选择职称" clearable filterable>
                  <el-option v-for="t in DOCTOR_TITLE_OPTIONS" :key="t" :label="t" :value="t" />
                </el-select>
              </el-form-item>

              <el-form-item label="专科" prop="specialty">
                <el-input v-model="form.specialty" placeholder="专业方向，如：心血管内科" maxlength="30" clearable />
              </el-form-item>

              <el-form-item label="手机号" prop="phone">
                <el-input v-model="form.phone" placeholder="请输入 11 位手机号" maxlength="11" clearable />
              </el-form-item>
              <el-form-item label="医院" prop="hospitalId">
                <el-select v-model="form.hospitalId" placeholder="请选择医院" filterable @change="onHospitalChange">
                  <el-option v-for="h in hospitalOptions" :key="String(h.id)" :label="h.name" :value="String(h.id)" />
                </el-select>
              </el-form-item>
              <el-form-item label="区域" prop="areaId">
                <el-select v-model="form.areaId" placeholder="请选择院区" filterable :disabled="isMissing(form.hospitalId)"
                  @change="onAreaChange">
                  <el-option v-for="a in areaOptions" :key="String(a.id)" :label="a.name" :value="String(a.id)" />
                </el-select>
              </el-form-item>



              <el-form-item label="科室" prop="departmentId">
                <el-select v-model="form.departmentId" placeholder="请选择科室" filterable
                  :disabled="isMissing(form.hospitalId)" @change="onDepartmentChange">
                  <el-option v-for="d in departmentOptions" :key="String(d.id)" :label="d.name" :value="String(d.id)" />
                </el-select>
              </el-form-item>

              <el-form-item label="上级医生" prop="managerId">
                <el-select v-model="form.managerId" placeholder="暂不指定" filterable clearable
                  :disabled="isMissing(form.hospitalId) || isMissing(form.departmentId)">
                  <el-option v-for="m in managerOptions" :key="String(m.id)" :label="managerLabel(m)"
                    :value="String(m.id)" />
                </el-select>
              </el-form-item>

            </div>

            <div class="submit-info">
              <div class="submit-info-title">
                <el-icon class="submit-info-icon">
                  <Link />
                </el-icon>
                <span>提交后信息</span>
              </div>
              <div class="submit-info-grid">
                <div class="submit-info-item">
                  <div class="submit-info-label">医生状态</div>
                  <div class="submit-info-value">在职</div>
                </div>
                <div class="submit-info-item">
                  <div class="submit-info-label">注册渠道</div>
                  <div class="submit-info-value">驻点协助</div>
                </div>
                <div class="submit-info-item">
                  <div class="submit-info-label">管理员同步</div>
                  <div class="submit-info-value sync">立即同步</div>
                </div>
              </div>
            </div>

            <el-form-item class="form-actions">
              <el-button @click="resetForm">重置</el-button>
              <el-button v-can="['doctor:create', 'doctor:entry']" type="primary" :loading="submitting" :disabled="submitting" @click="handleSubmit">
                确认添加医生角色
              </el-button>
            </el-form-item>
          </el-form>
        </div>
      </div>

      <div class="side-column">
        <div class="panel side-card flow-card">
          <div class="side-title">
            <el-icon class="title-icon">
              <CircleCheck />
            </el-icon>
            <span>注册流程已简化</span>
          </div>
          <ul class="flow-list">
            <li v-for="(text, i) in flowSteps" :key="i">
              <span class="step-no">{{ String(i + 1).padStart(2, '0') }}</span>
              <span class="step-text">{{ text }}</span>
            </li>
          </ul>
        </div>

        <div class="panel side-card">
          <div class="side-title">注册责任留痕</div>
          <div class="trace-row">
            <span class="trace-label">操作驻点</span>
            <span :class="{ missing: !operatorName }">
              {{ operatorName || MISSING_TEXT }}
            </span>
          </div>
          <div class="trace-row">
            <span class="trace-label">所属驻点</span>
            <span >
              {{ caregiverAreaText }}
            </span>
          </div>
          <div class="trace-row">
            <span class="trace-label">数据范围</span>
            <span>以当前驻点账号授权范围为准</span>
          </div>

        </div>
      </div>
    </div>

    <div class="panel table-panel">
      <div class="table-header">
        <h3 class="table-title">最近录入</h3>
        <span class="table-tip">当前为全量最近录入</span>
      </div>
      <el-table v-loading="recentLoading" :data="recentList" border stripe class="recent-table" empty-text="暂无录入记录">
        <el-table-column label="序号" type="index" width="64" align="center" :index="(i) => i + 1" />
        <el-table-column label="医生" min-width="120">
          <template #default="{ row }">
            <span :class="{ missing: isMissing(row?.name) }">{{ doctorNameText(row) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="职称·专科" min-width="160">
          <template #default="{ row }">
            <div class="title-spec">
              <div class="line-title" :class="{ missing: isMissing(row?.title) }">
                {{ isMissing(row?.title) ? MISSING_TEXT : row.title }}
              </div>
              <div v-if="!isMissing(row?.specialty)" class="line-spec">{{ row.specialty }}</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="医院·科室" min-width="200">
          <template #default="{ row }">
            <div class="hos-dept">
              <div :class="{ missing: isMissing(row?.hospitalId) }">
                {{ hospitalNameText(row) }}
              </div>
              <div :class="{ missing: isMissing(row?.departmentId) }">
                {{ departmentNameText(row) }}
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="手机号" min-width="130">
          <template #default="{ row }">
            <span :class="{ missing: isMissing(row?.phone) }">
              {{ isMissing(row?.phone) ? MISSING_TEXT : row.phone }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="状态" min-width="90" align="center">
          <template #default="{ row }">
            <el-tag v-if="statusKnown(row)" :type="DOCTOR_STATUS_TAG[statusValue(row)]?.type" size="small">
              {{ statusLabel(row) }}
            </el-tag>
            <span v-else class="status-unknown">{{ statusLabel(row) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="注册渠道" min-width="110" align="center">
          <template #default="{ row }">
            <span :class="{ missing: isMissing(row?.entrySource) }">
              {{ entrySourceText(row) }}
            </span>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<style scoped>
.doctor-create {
  padding: 20px;
}

.panel {
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  padding: 20px;
  margin-bottom: 16px;
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 16px;
  margin-bottom: 20px;
  border-bottom: 1px solid #ebeef5;
}

.panel-header-icon {
  font-size: 20px;
  color: #2563eb;
}

.panel-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: #1f2937;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 24px;
}

.form-grid .el-form-item {
  margin-bottom: 20px;
}

.form-grid :deep(.el-form-item__label) {
  justify-content: flex-start;
  height: auto;
  padding: 0 0 8px;
  line-height: 1.5;
  font-weight: 500;
  color: #1f2937;
}

.form-grid :deep(.el-select),
.form-grid :deep(.el-input) {
  width: 100%;
}

.form-actions {
  margin-bottom: 0;
}

.submit-info {
  margin: 4px 0 20px;
  padding: 18px 20px;
  background: #f8fafc;
  border: 1px solid #eef0f3;
  border-radius: 8px;
}

.submit-info-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
  font-size: 15px;
  font-weight: 600;
  color: #1f2937;
}

.submit-info-icon {
  font-size: 17px;
  color: #2563eb;
}

.submit-info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.submit-info-label {
  margin-bottom: 8px;
  font-size: 13px;
  color: #9ca3af;
}

.submit-info-value {
  font-size: 14px;
  color: #1f2937;
}

.submit-info-value.sync {
  color: #0e9f6e;
}

.page-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 16px;
  align-items: start;
  margin-bottom: 16px;
}

.main-column,
.side-column {
  min-width: 0;
}

.side-card {
  margin-bottom: 16px;
  padding: 16px 18px;
}

.side-card:last-child {
  margin-bottom: 0;
}

.side-title {
  margin-bottom: 12px;
  font-size: 15px;
  font-weight: 600;
  color: #1f2937;
}

.flow-card {
  border-color: #dcf5e8;
}

.flow-card .side-title {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #0e9f6e;
  font-size: 16px;
  margin-bottom: 0;
}

.flow-card .side-title .title-icon {
  font-size: 18px;
}

.flow-list {
  list-style: none;
  margin: 14px 0 0;
  padding: 0;
}

.flow-list li {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 9px 0;
  font-size: 13px;
  line-height: 1.6;
}

.step-no {
  flex: 0 0 22px;
  color: #12b886;
  font-weight: 700;
}

.step-text {
  flex: 1;
  color: #4b5563;
}

.trace-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  font-size: 13px;
  border-bottom: 1px solid #eef0f3;
}

.trace-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.trace-label {
  color: #6b7280;
  flex-shrink: 0;
}

.trace-row span:last-child {
  color: #374151;
  text-align: right;
}

.table-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.table-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #1f2937;
}

.table-tip {
  font-size: 12px;
  color: #9ca3af;
}

.title-spec .line-title {
  color: #1f2937;
  font-weight: 500;
}

.title-spec .line-spec {
  margin-top: 2px;
  font-size: 12px;
  color: #9ca3af;
}

.hos-dept>div+div {
  margin-top: 2px;
}

.status-unknown {
  color: #9ca3af;
}

.missing {
  color: #f56c6c;
}

.page-header h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.page-header p {
  margin: 8px 0 0;
  font-size: 13px;
  color: #9ca3af;
}

.scope-bar {
  /* display: flex; */
  align-items: center;
  gap: 8px;
  margin-top: 18px;
  background: #f0f6ff;
  border-color: #dbeafe;
  font-size: 14px;
  color: #1e3a8a;
}

.scope-icon {
  color: #2563eb;
  font-size: 17px;
}

.scope-label {
  font-weight: 600;
}

.form-actions .el-form-item__content {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 900px) {
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .submit-info-grid {
    grid-template-columns: minmax(0, 1fr);
    row-gap: 14px;
  }

  .page-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
