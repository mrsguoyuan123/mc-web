<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { FirstAidKit, User, UserFilled } from '@element-plus/icons-vue'
import {
  getPatientsProfileById,
  getDoctorsOptions,
  updateConversationsDoctorsById,
  getConversationPage,
  getDictDepartments
} from '../../../api/index.js'
import {
  MISSING_TEXT,
  isMissing,
  levelOf,
  resolveFileUrl,
  safeParseJson
} from '../../../utils/index.js'
import { avatarColor } from '../utils.js'



const props = defineProps({
  patientId: { type: [String, Number], default: '' }
})

// 群医生上限与 swagger GroupDoctorsRequest 保持一致（最多 50）
const MAX_DOCTORS = 50

const loading = ref(false)
const saving = ref(false)
const error = ref(false)

// 患者档案聚合：conversationId 与 healthManagementDoctorIds 均来自 serviceRelations
const profile = ref(null)
// 在职医生下拉（DoctorView：id/name/title/hospitalName/avatar/departmentId 等）
const doctorOptions = ref([])
// GET /conversations 解析出的群成员（医生），成员结构未在 schema 固定，做防御式解析
const conversationMembers = ref([])
// 科室字典：departmentId -> 科室名称
const departmentMap = ref(new Map())

// 已保存名单（字符串化雪花 ID），作为取消回退与脏检查基线
const savedIds = ref([])
// 多选当前值
const selectedIds = ref([])
// 最近一次合法选择，超上限勾选时回退用
const lastValidIds = ref([])

const conversationId = computed(() => {
  const value = profile.value?.serviceRelations?.conversationId
  return isMissing(value) ? '' : String(value)
})
const chipType = (doctor) => {
  const title = doctor.title || ''
  // console.log(111111111,title)
  if (title.includes('主诊')) return 'danger'
  if (title.includes('主治')) return 'primary'
  if (title.includes('住院')) return 'success'
  if (title.includes('主任')) return 'warning'

  return 'info' // 其他默认灰色
}


const hasConversation = computed(() => Boolean(conversationId.value))

const isDirty = computed(
  () =>
    selectedIds.value.length !== savedIds.value.length ||
    selectedIds.value.some((id) => !savedIds.value.includes(id))
)

const normalizeIds = (value) =>
  Array.isArray(value) ? value.filter((id) => !isMissing(id)).map((id) => String(id)) : []

// GET /conversations 成员快照结构未固定，按常见形态防御式提取医生成员
const extractMembers = (conversation) => {
  const parsed = safeParseJson(conversation?.membersJson, null)
  const candidates = []
  if (Array.isArray(parsed)) candidates.push(...parsed)
  if (parsed && typeof parsed === 'object' && Array.isArray(parsed.members)) candidates.push(...parsed.members)
  return candidates
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({ ...item }))
}

// 合并医生资料：下拉选项 + 会话成员，按 id 去重，会话成员补充下拉缺失的医生
const doctorRecordMap = computed(() => {
  const map = new Map()
  for (const doctor of doctorOptions.value) {
    if (doctor?.id !== undefined && doctor?.id !== null) map.set(String(doctor.id), doctor)
  }
  for (const member of conversationMembers.value) {
    const id = member.id ?? member.doctorId ?? member.staffId ?? member.userId
    if (isMissing(id)) continue
    const key = String(id)
    if (!map.has(key)) map.set(key, member)
  }
  return map
})

const fetchData = async (id) => {
  loading.value = true
  error.value = false
  profile.value = null
  doctorOptions.value = []
  conversationMembers.value = []
  departmentMap.value = new Map()
  try {
    const [profileResult, optionsResult, deptResult] = await Promise.allSettled([
      getPatientsProfileById(id),
      // /doctors/options 仅支持 hospitalId/departmentId/keyword，无分页参数
      getDoctorsOptions(),
      // 科室字典：用于把 departmentId 解析成科室名称
      getDictDepartments()
    ])
    // 档案为该卡主数据，失败则展示整体重试；其余接口失败不阻塞名单回显
    if (profileResult.status === 'rejected') {
      error.value = true
      return
    }
    profile.value = profileResult.value
    savedIds.value = normalizeIds(profileResult.value?.serviceRelations?.healthManagementDoctorIds)
    selectedIds.value = [...savedIds.value]
    lastValidIds.value = [...savedIds.value]
    if (optionsResult.status === 'fulfilled' && Array.isArray(optionsResult.value)) {
      doctorOptions.value = optionsResult.value
    }
    if (deptResult.status === 'fulfilled') {
      const deptList = Array.isArray(deptResult.value)
        ? deptResult.value
        : Array.isArray(deptResult.value?.list)
          ? deptResult.value.list
          : []
      departmentMap.value = new Map(deptList.map((dept) => [String(dept.id), dept.name]))
    }
    // 有健康管理群时，用 GET /conversations 取群成员快照（含头像等），失败静默降级
    if (conversationId.value) {
      try {
        const res = await getConversationPage({ page: 1, pageSize: 100 })
        const list = Array.isArray(res?.list) ? res.list : Array.isArray(res) ? res : []
        const hit = list.find((item) => String(item.id) === conversationId.value)
        if (hit) conversationMembers.value = extractMembers(hit)
      } catch {
        conversationMembers.value = []
      }
    }
  } finally {
    loading.value = false
  }
}

watch(
  () => props.patientId,
  (id) => {
    if (id) fetchData(String(id))
  },
  { immediate: true }
)

const optionLabel = (doctor) => {
  const parts = [doctor?.name].filter((item) => !isMissing(item))
  if (!isMissing(doctor?.title)) parts.push(doctor.title)
  if (!isMissing(doctor?.hospitalName)) parts.push(doctor.hospitalName)
  return parts.join(' · ')
}

// 下拉源以在职医生选项为准，避免把会话里的非医生成员（患者/客服）带进医生选择；
// 已保存但选项缺失的医生用会话成员资料补位，仍取不到再给占位，避免已选名单丢失
const mergedOptions = computed(() => {
  const optionIds = new Set(doctorOptions.value.map((item) => String(item.id)))
  const extras = savedIds.value
    .filter((id) => !optionIds.has(id))
    .map((id) => doctorRecordMap.value.get(id) || {
      id,
      name: '',
      avatar: '',
      title: '',
      departmentId: '',
      missing: true
    })
  return [...doctorOptions.value, ...extras]
})

// 只读医生群：严格按已保存（实际在群）的 ID 顺序展示，资料从合并记录中取
const teamDoctors = computed(() =>
  savedIds.value.map((id) => {
    const doctor = doctorRecordMap.value.get(id)
    return doctor || { id, name: '', avatar: '', title: '', departmentId: '', missing: true }
  })
)

const displayName = (doctor) =>
  isMissing(doctor?.name) ? `医生 ${doctor.id}` : doctor.name

const avatarText = (doctor) =>
  isMissing(doctor?.name) ? '?' : String(doctor.name).slice(0, 1)

const hasAvatar = (doctor) => !isMissing(doctor?.avatar)

// 科室：departmentId 经字典解析为文字；后端若直接给名称则优先用名称
const departmentText = (doctor) => {
  const direct = doctor?.departmentName || doctor?.department
  if (!isMissing(direct)) return String(direct)
  if (isMissing(doctor?.departmentId)) return ''
  return departmentMap.value.get(String(doctor.departmentId)) || ''
}

// 职称 → 主诊/主治/住院 分级，未知职称显示接口未提供
const chipText = (doctor) => {
  const level = levelOf(doctor)
  return level === MISSING_TEXT ? MISSING_TEXT : level
}



// 超过 50 人时拦截本次勾选，回退到最近一次合法名单
const handleChange = (value) => {
  const next = Array.isArray(value) ? value.map((id) => String(id)) : []
  if (next.length > MAX_DOCTORS) {
    ElMessage.warning(`健康管理医生最多选择 ${MAX_DOCTORS} 人`)
    selectedIds.value = [...lastValidIds.value]
    return
  }
  selectedIds.value = next
  lastValidIds.value = [...next]
}

const handleCancel = () => {
  selectedIds.value = [...savedIds.value]
  lastValidIds.value = [...savedIds.value]
}

const handleSave = async () => {
  if (!hasConversation.value) {
    ElMessage.warning('该患者暂无健康管理群，无法维护群医生名单')
    return
  }
  if (selectedIds.value.length > MAX_DOCTORS) {
    ElMessage.warning(`健康管理医生最多选择 ${MAX_DOCTORS} 人`)
    return
  }
  saving.value = true
  try {
    // PUT 全量替换：雪花 ID 一律字符串传递，空数组清空
    await updateConversationsDoctorsById(conversationId.value, {
      doctorIds: selectedIds.value.map((id) => String(id))
    })
    savedIds.value = [...selectedIds.value]
    ElMessage.success('健康管理医生名单已保存')
  } catch (err) {
    ElMessage.error(err?.message || '保存失败，请稍后重试')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section v-loading="loading" class="doctors-card">

    <div v-if="error" class="block-error" @click="fetchData(String(patientId))">
      医生名单加载失败，点击重试
    </div>

    <template v-else>
      <!-- 只读医生群：展示实际在群的健康管理医生，维护入口在下方下拉框 -->
      <div class="team-section">
        <div class="team-head">
          <div class="head-icon">
            <el-icon class="team-head-icon">
              <FirstAidKit />
            </el-icon>
          </div>

          <span>健康管理医生团队</span>
        </div>

        <div v-if="teamDoctors.length" class="team-list">
          <div v-for="doctor in teamDoctors" :key="String(doctor.id)" class="team-item">
            <el-avatar :size="35" :src="hasAvatar(doctor) ? resolveFileUrl(doctor.avatar) : ''">
              <!-- 无头像时回退 icon 头像：首字色块 + User 图标 -->
              <span class="avatar-fallback" :style="{ background: avatarColor(doctor.name) }">
                <el-icon v-if="isMissing(doctor.name)">
                  <User />
                </el-icon>
                <template v-else>{{ avatarText(doctor) }}</template>
              </span>
            </el-avatar>
            <div class="team-meta">
              <div class="team-name-row">
                <strong class="team-name">{{ displayName(doctor) }}</strong>
                <p :class="{ missing: !departmentText(doctor) }" class="team-dept">
                  {{ departmentText(doctor) || MISSING_TEXT }}
                </p>

                <!-- <span class="team-chip" :class="chipClass(doctor)">{{ chipText(doctor) }}</span> -->
              </div>
              <el-tag :type="chipType(doctor)" effect="light">
                {{ doctor.title }}
              </el-tag>
            </div>
          </div>
        </div>
        <div v-else class="team-empty">暂无健康管理医生，可在下方下拉框添加</div>
      </div>
      <div class="team-wrapper">
        <el-divider class="team-divider" />

        <el-tooltip :disabled="hasConversation" content="该患者暂无健康管理群，医生名单暂不可维护" placement="top">
          <div class="select-wrap">
            <el-select v-model="selectedIds" class="doctor-select" multiple filterable clearable collapse-tags
              collapse-tags-tooltip :reserve-keyword="false" :disabled="!hasConversation" placeholder="请选择健康管理医生"
              @change="handleChange">
              <el-option v-for="doctor in mergedOptions" :key="String(doctor.id)" :label="optionLabel(doctor)"
                :value="String(doctor.id)">
                <span class="option-name">{{ displayName(doctor) }}</span>
                <span v-if="!isMissing(doctor.title)" class="option-title">{{ doctor.title }}</span>
                <span v-if="doctor.missing" class="option-missing">接口未提供</span>
              </el-option>
            </el-select>
          </div>
        </el-tooltip>

        <p class="card-tip">
          已选 {{ selectedIds.length }}/{{ MAX_DOCTORS }} 人；保存后全量替换健康管理群医生名单
        </p>

        <div class="card-actions">
          <el-button size="small" :disabled="!isDirty || saving || !hasConversation" @click="handleCancel">
            取消
          </el-button>
          <el-button size="small" type="primary" :loading="saving" :disabled="!isDirty || !hasConversation"
            @click="handleSave">
            保存
          </el-button>
        </div>
      </div>

    </template>
  </section>
</template>

<style scoped>
.doctors-card {
  padding: 14px 16px;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
}

.card-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.card-head strong {
  font-size: 14px;
  color: #1f2937;
}

.card-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: #2563eb;
  background: rgba(37, 99, 235, 0.1);
}

/* 只读医生群 */
.team-section {
  margin-top: 14px;
}

.team-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2937;
}

.head-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: #7c3aed;
  background: rgba(124, 58, 237, 0.1);
}

.team-head-icon {
  font-size: 16px;
  /* color: #64748b; */
}
 

.info-section .team-head {
  display: none
}

.info-section .team-wrapper {
  display: none
}

.info-section .team-list {
  display: flex;
  flex-direction: row;
  justify-content: flex-start;
  margin-bottom: 12px;
}
.team-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;
}

.team-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border: 1px solid #edf1f7;
  border-radius: 10px;
  background: #f8fafc;
}

.team-item :deep(.el-avatar) {
  flex-shrink: 0;
  overflow: hidden;
}

.avatar-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}

.el-button+.el-button {
  margin-left: 0;
}

.avatar-fallback .el-icon {
  font-size: 20px;
}

.team-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.team-name-row {
  display: flex;
  align-items: center;
  flex-direction: column;
  /* gap: 8px; */
}

.team-name {
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.team-chip {
  flex-shrink: 0;
  padding: 3px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  color: #fff;
}

/* .chip-main {
  background: #ef4444;
}

.chip-attending {
  background: #2563eb;
} */

.chip-resident {
  background: #16a34a;
}

.chip-unknown {
  background: #94a3b8;
}

.team-dept {
  margin: 6px 0 0;
  font-size: 12px;
  color: #64748b;
}

.team-empty {
  margin-top: 12px;
  padding: 18px;
  border: 1px dashed #e2e8f0;
  border-radius: 12px;
  text-align: center;
  font-size: 12px;
  color: #94a3b8;
}

.team-divider {
  margin: 14px 0 12px;
}

.select-wrap {
  margin-top: 0;
}

.doctor-select {
  width: 100%;
}

.option-name {
  font-size: 13px;
  color: #1f2937;
}

.option-title {
  margin-left: 8px;
  font-size: 12px;
  color: #94a3b8;
}

.option-missing {
  margin-left: 8px;
  font-size: 12px;
  color: #ef4444;
}

.card-tip {
  margin: 10px 0 0;
  font-size: 12px;
  color: #94a3b8;
}

.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 14px;
}

.block-error {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100px;
  color: #ef4444;
  font-size: 13px;
  cursor: pointer;
}

.missing {
  color: #ef4444;
  font-size: 12px;
}
</style>