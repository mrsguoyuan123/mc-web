<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Avatar,
  ChatRound,
  Connection,
  Delete,
  Refresh,
  Service,
  View
} from '@element-plus/icons-vue'
import {
  deletePatientsMatchByrelationTypeById,
  getPatientServiceRelationsById,
  getPatientsHealthGroupStaffOptionsById,
  getStaffPage,
  updatePatientMatchById
} from '../../../api/index.js'
import {
  RELATION_TYPE_TEXT,
  displayText,
  formatTime,
  getServiceAssignmentPolicy,
  normalizeServiceStaffOptions
} from '../../../utils/index.js'
import { useAuthStore } from '../../../stores/auth.js'
import VisitServiceRecordDialog from './VisitServiceRecordDialog.vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  record: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['update:visible', 'changed', 'view-communications'])
const auth = useAuthStore()
const assignmentPolicy = getServiceAssignmentPolicy(auth)

const loading = ref(false)
const staffLoading = ref(false)
const relations = ref({ current: null, logs: [] })
const staffOptions = ref({ CS: [], CAREGIVER: [] })
const staffNameMap = ref({})

const assignVisible = ref(false)
const assignSubmitting = ref(false)
const assignType = ref('CS')
const assignStaffId = ref('')

const serviceRecordVisible = ref(false)

const patient = computed(() => props.record || {})
const patientId = computed(() => (patient.value.id ? String(patient.value.id) : ''))
const current = computed(() => relations.value.current || {})
const relationLogs = computed(() => relations.value.logs || [])

const drawerVisible = computed({
  get: () => props.visible,
  set: (value) => emit('update:visible', value)
})

const hasValue = (value) => value !== undefined && value !== null && value !== ''
const firstValue = (...values) => values.find((value) => hasValue(value)) || ''

const normalizePerson = (value) => {
  if (!value) return null
  if (typeof value === 'object') {
    const name = firstValue(value.name, value.userName, value.staffName, value.nickName)
    const id = hasValue(value.id) ? String(value.id) : ''
    return id || name ? { id, name: name || '' } : null
  }
  return { id: '', name: String(value) }
}

const personFromFields = (source, idKeys, nameKeys) => {
  const id = firstValue(...idKeys.map((key) => source?.[key]))
  const name = firstValue(...nameKeys.map((key) => source?.[key]))
  if (!hasValue(id) && !hasValue(name)) return null
  return {
    id: hasValue(id) ? String(id) : '',
    name: hasValue(name) ? String(name) : ''
  }
}

const rememberPerson = (person) => {
  if (person?.id && person.name) staffNameMap.value[String(person.id)] = person.name
}

const resolveCsPerson = () => {
  const person =
    normalizePerson(current.value.customerService) ||
    normalizePerson(current.value.cs) ||
    personFromFields(
      current.value,
      ['csId', 'serviceCsId', 'customerServiceId'],
      ['csName', 'serviceCsName', 'csStaffName']
    ) ||
    personFromFields(
      patient.value,
      ['matchedCsId', 'csId'],
      ['matchedCsName', 'csName', 'serviceCsName']
    )
  rememberPerson(person)
  return person
}

const resolveCaregiverPerson = () => {
  const person =
    normalizePerson(current.value.caregiver) ||
    normalizePerson(current.value.caregiverInfo) ||
    normalizePerson(current.value.station) ||
    personFromFields(
      current.value,
      ['caregiverId', 'stationId', 'matchedCaregiverId'],
      ['caregiverName', 'escortName', 'stationName']
    ) ||
    personFromFields(
      patient.value,
      ['caregiverId', 'stationId', 'matchedCaregiverId'],
      ['matchedCaregiverName', 'caregiverName', 'stationName']
    )
  rememberPerson(person)
  return person
}

const relationCards = computed(() => [
  {
    key: 'CS',
    shortLabel: '客服',
    label: '服务客服',
    currentLabel: '当前客服',
    icon: Service,
    avatarClass: 'cs-avatar',
    person: resolveCsPerson(),
    placeholder: '未指定客服',
    selectPlaceholder: '请选择客服人员',
    uniqueTip: '每位用户同一时间仅绑定一名客服'
  },
  {
    key: 'CAREGIVER',
    shortLabel: '陪诊师',
    label: '服务陪诊师',
    currentLabel: '当前陪诊师',
    icon: Avatar,
    avatarClass: 'caregiver-avatar',
    person: resolveCaregiverPerson(),
    placeholder: '未指定陪诊师',
    selectPlaceholder: '请选择陪诊师',
    uniqueTip: '每位用户同一时间仅绑定一名陪诊师'
  }
])

const cardName = (card) => card.person?.name || card.placeholder
const cardBound = (card) => Boolean(card.person?.id || card.person?.name)
const avatarText = (card) => (card.person?.name ? String(card.person.name).trim().charAt(0) : '?')

const relationTypeLabel = (type) =>
  relationCards.value.find((item) => item.key === type)?.label ||
  RELATION_TYPE_TEXT[type] ||
  displayText(type)

const resolveLogName = (id, name) => {
  if (hasValue(name)) return String(name)
  if (!hasValue(id)) return '未指定'
  return staffNameMap.value[String(id)] || `人员 ${id}`
}
const logBeforeText = (row) => resolveLogName(row.beforeId, row.beforeName)
const logAfterText = (row) => resolveLogName(row.afterId, row.afterName)

const assignTitle = computed(() => (assignType.value === 'CS' ? '更换服务客服' : '更换服务陪诊师'))
const currentAssignOptions = computed(() => {
  const list = staffOptions.value[assignType.value] || []
  const forcedId = assignmentPolicy.forcedStaffId(assignType.value)
  if (!forcedId) return list
  if (list.some((item) => item.id === forcedId)) return list
  return assignmentPolicy.selfStaff ? [assignmentPolicy.selfStaff, ...list] : list
})
const assignLockedToSelf = computed(() => assignmentPolicy.isSelfLocked(assignType.value))
const canManageRelation = (type) => assignmentPolicy.canAssign(type)

const resetState = () => {
  relations.value = { current: null, logs: [] }
  assignVisible.value = false
  assignStaffId.value = ''
}

const loadRelations = async () => {
  if (!patientId.value) {
    resetState()
    return
  }
  loading.value = true
  try {
    const res = await getPatientServiceRelationsById(patientId.value)
    relations.value = {
      current: res?.current ?? null,
      logs: Array.isArray(res?.logs) ? res.logs : []
    }
    relationCards.value.forEach((card) => rememberPerson(card.person))
  } catch (err) {
    relations.value = { current: null, logs: [] }
    ElMessage.error(err?.message || '服务关系加载失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

const loadStaffOptions = async () => {
  staffLoading.value = true
  try {
    const types = ['CS', 'CAREGIVER']
    const lists = await Promise.all(
      types.map(async (type) => {
        const forcedId = assignmentPolicy.forcedStaffId(type)
        if (forcedId) return assignmentPolicy.selfStaff ? [assignmentPolicy.selfStaff] : []
        try {
          let res
          if (assignmentPolicy.isCs || assignmentPolicy.isStation) {
            if (!patientId.value) return []
            res = await getPatientsHealthGroupStaffOptionsById(patientId.value, {
              role: type,
              page: 1,
              pageSize: 100
            })
          } else {
            res = await getStaffPage({ personType: type, status: 1, page: 1, pageSize: 100 })
          }
          return normalizeServiceStaffOptions(res)
        } catch {
          try {
            const fallback = await getStaffPage({
              personType: type,
              status: 1,
              page: 1,
              pageSize: 100
            })
            return normalizeServiceStaffOptions(fallback)
          } catch {
            return []
          }
        }
      })
    )
    const csList = lists[0]
    const caregiverList = lists[1]
    staffOptions.value = { CS: csList, CAREGIVER: caregiverList }
    ;[...csList, ...caregiverList].forEach((item) => {
        if (item?.id !== undefined && item?.id !== null) {
          staffNameMap.value[String(item.id)] = item.name || item.username || `人员 ${item.id}`
        }
      })
  } finally {
    staffLoading.value = false
  }
}

const openAssign = (type) => {
  assignType.value = type
  assignStaffId.value =
    assignmentPolicy.forcedStaffId(type) ||
    relationCards.value.find((item) => item.key === type)?.person?.id ||
    ''
  assignVisible.value = true
}

const submitAssign = async () => {
  if (!assignStaffId.value) {
    ElMessage.warning('请选择人员')
    return
  }
  assignSubmitting.value = true
  try {
    const forcedId = assignmentPolicy.forcedStaffId(assignType.value)
    const targetStaffId = forcedId || String(assignStaffId.value)
    const params =
      assignType.value === 'CS'
        ? { csId: String(targetStaffId) }
        : { stationId: String(targetStaffId) }
    await updatePatientMatchById(patientId.value, params)
    ElMessage.success(assignType.value === 'CS' ? '客服更换成功' : '陪诊师更换成功')
    assignVisible.value = false
    await loadRelations()
    emit('changed')
  } catch (err) {
    ElMessage.error(err?.message || '更换失败，请稍后重试')
  } finally {
    assignSubmitting.value = false
  }
}

const onUnbind = async (card) => {
  if (!cardBound(card)) {
    ElMessage.warning(`当前未绑定${card.shortLabel}`)
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认解除当前${card.label}「${cardName(card)}」与该用户的绑定吗？历史服务记录会保留。`,
      `解除${card.shortLabel}绑定`,
      {
        type: 'warning',
        confirmButtonText: '确认解除',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger'
      }
    )
  } catch {
    return
  }
  try {
    await deletePatientsMatchByrelationTypeById(patientId.value, card.key)
    ElMessage.success('已解除绑定')
    await loadRelations()
    emit('changed')
  } catch (err) {
    ElMessage.error(err?.message || '解除绑定失败，请稍后重试')
  }
}

// 打开沟通记录 / 服务记录前先关闭服务关系抽屉，避免两个浮层叠加
const openCommunication = async () => {
  drawerVisible.value = false
  await nextTick()
  emit('view-communications', patient.value)
}

const openServiceRecords = async () => {
  drawerVisible.value = false
  await nextTick()
  serviceRecordVisible.value = true
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    resetState()
    loadRelations()
    loadStaffOptions()
  }
)

const onClose = () => emit('update:visible', false)
</script>

<template>
  <el-drawer v-model="drawerVisible" direction="rtl" size="500px" :close-on-click-modal="false"
    class="service-relation-drawer" @close="onClose">
    <template #header>
      <div class="drawer-header">
        <div class="drawer-title">
          <el-icon>
            <Connection />
          </el-icon>
          <span>{{ displayText(patient.name) }}—服务关系</span>
        </div>
        <p class="drawer-subtitle">
          统一管理用户当前绑定的客服与陪诊师，历史服务记录不会因更换而改变。
        </p>
      </div>
    </template>

    <div class="drawer-wrap" v-loading="loading">
      <section v-for="card in relationCards" :key="card.key" class="relation-panel">
        <div class="panel-head">
          <span class="panel-title">{{ card.label }}</span>
          <el-tag size="small" :type="cardBound(card) ? 'success' : 'info'" effect="light">
            {{ cardBound(card) ? '服务中' : '未绑定' }}
          </el-tag>
        </div>

        <div class="person-row">
          <div v-if="card.avatar && card.avatar.trim()">
            <img :src="card.avatar" alt="头像" class="card-avatar-img" />
          </div>
          <div v-else class="person-avatar" :class="card.avatarClass">
            {{ avatarText(card) }}
          </div>
          <div class="person-meta">
            <div class="person-current">{{ card.currentLabel }}：{{ cardName(card) }}</div>
            <p>{{ card.uniqueTip }}</p>
          </div>
        </div>

        <div class="panel-actions">
          <el-button v-if="canManageRelation(card.key)" class="replace-btn" @click="openAssign(card.key)">
            <el-icon>
              <Refresh />
            </el-icon>
            {{ assignmentPolicy.isSelfLocked(card.key) ? '绑定本人' : `更换${card.shortLabel}` }}
          </el-button>
          <el-button v-if="canManageRelation(card.key) && !assignmentPolicy.isSelfLocked(card.key)" plain
            type="danger" :disabled="!cardBound(card)" @click="onUnbind(card)">
            <el-icon>
              <Delete />
            </el-icon>
            解除绑定
          </el-button>
          <el-button v-can="'patient:communication'" plain v-if="card.key === 'CS'"  type="primary" @click="openCommunication">
            <el-icon>
              <ChatRound />
            </el-icon>
            查看沟通记录
          </el-button>
          <el-button v-else plain  type="primary" @click="openServiceRecords">
            <el-icon>
              <View />
            </el-icon>
            查看服务记录
          </el-button>
        </div>
      </section>

      <section class="log-panel">
        <div class="panel-head log-head">
          <div>
            <h3>服务关系变更记录</h3>
            <p>保留原服务人员历史权限与变更轨迹</p>
          </div>
          <el-tag size="small" type="info" effect="plain">共 {{ relationLogs.length }} 条</el-tag>
        </div>

        <el-empty v-if="!relationLogs.length" description="暂无服务关系变更记录" :image-size="82" />
        <div v-else class="relation-log-list">
          <article v-for="row in relationLogs" :key="String(row.id)" class="log-item">
            <div class="log-main">
              <span class="log-type">
                {{ relationTypeLabel(row.relationType) }}
              </span>
              <strong>{{ logBeforeText(row) }} → {{ logAfterText(row) }}</strong>
            </div>
            <div class="log-meta">
              <span>{{ displayText(row.operatorName) }}</span>
              <time>{{ formatTime(row.createTime, true) }}</time>
            </div>
          </article>
        </div>
      </section>
    </div>

    <el-dialog v-model="assignVisible" :title="assignTitle" width="440px" append-to-body :close-on-click-modal="false">
      <el-form label-position="top">
        <el-form-item :label="assignType === 'CS' ? '服务客服' : '服务陪诊师'" required>
          <el-select v-model="assignStaffId" class="full-width" filterable :loading="staffLoading"
            :disabled="assignLockedToSelf"
            :placeholder="assignType === 'CS' ? '请选择客服人员' : '请选择陪诊师'">
            <el-option v-for="item in currentAssignOptions" :key="String(item.id)" :disabled="item.disabled"
              :label="item.name || item.username || `人员 ${item.id}`" :value="String(item.id)" />
            <template #empty>
              <span class="empty-text">暂无可选人员</span>
            </template>
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="assignVisible = false">取消</el-button>
          <el-button type="primary" :loading="assignSubmitting" @click="submitAssign">
          {{ assignLockedToSelf ? '确认绑定' : '确认更换' }}
        </el-button>
      </template>
    </el-dialog>

    <VisitServiceRecordDialog v-model:visible="serviceRecordVisible" :record="patient" />
  </el-drawer>
</template>

<style scoped>


.drawer-header {
  width: 100%;
}

.drawer-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 700;
  color: #111827;
}

.drawer-title .el-icon {
  color: #2563eb;
  font-size: 20px;
}

.drawer-subtitle {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: #6b7280;
}

.drawer-wrap {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: 100%;
  /* padding: 18px 24px 24px; */
  overflow-y: auto;
  box-sizing: border-box;
}

.relation-panel,
.log-panel {
  padding: 18px;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.panel-title {
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.person-row {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 16px;
  padding: 14px;
  background: #f8fafc;
  border: 1px solid #edf0f5;
  border-radius: 8px;
}

.card-avatar-img {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  object-fit: cover;
}

.person-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  border-radius: 50%;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}

.cs-avatar {
  background: #2563eb;
}

.caregiver-avatar {
  background: #0f9f8f;
}

.person-meta {
  min-width: 0;
  flex: 1;
}

.person-current {
  font-size: 14px;
  /* font-weight: 700; */
  color: #111827;
  line-height: 1.5;
  word-break: break-all;
}

.person-meta p {
  margin: 4px 0 0;
  font-size: 12px;
  color: #6b7280;
  line-height: 1.5;
}

.panel-actions {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid #f0f2f5;
}

.replace-btn {
  border-color: #2563eb;
  color: #2563eb;
}

.panel-actions .el-button {
  margin-left: 0;
}

.panel-actions .el-icon {
  margin-right: 4px;
}

.log-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.log-head p {
  margin: 6px 0 0;
  font-size: 12px;
  color: #6b7280;
}

.relation-log-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;
}

.log-item {
  padding: 12px 14px;
  background: #f8fafc;
  border: 1px solid #edf0f5;
  border-radius: 8px;
  display: flex;
  /* flex-direction: column; */
  align-items: center;
  justify-content: space-between;
}

.log-main {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  flex-wrap: wrap;
}

.log-main strong {
  font-size: 13px;
  color: #1f2937;
  font-weight: 700;
  word-break: break-all;
}

.log-type {
  flex: 0 0 auto;
  padding: 2px 8px;
  border-radius: 999px;
  background: #e0ecff;
  color: #1d4ed8;
  font-size: 12px;
}

.log-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
  margin-top: 8px;
  font-size: 12px;
  color: #6b7280;
}

.full-width {
  width: 100%;
}

.empty-text {
  color: #909399;
  font-size: 13px;
}

@media (max-width: 768px) {
  .service-relation-drawer :deep(.el-drawer) {
    width: 100% !important;
  }

  .drawer-wrap {
    /* padding: 14px; */
  }

  .panel-actions {
    align-items: stretch;
    flex-direction: column;
  }

  .panel-actions .el-button {
    width: 100%;
  }
}
</style>
<style>
.service-relation-drawer .el-drawer__header {
  margin-bottom: 0;
  padding: 20px 24px 16px;
  border-bottom: 1px solid #ebeef5;
  align-items: flex-start;
}
.service-relation-drawer .el-drawer__body {
  padding: 0;
  background: #f5f7fa;
}
</style>
