<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Search, Document, Connection, Cpu } from '@element-plus/icons-vue'
import {
  getDoctorOptions,
  getPatientCommunicationsById,
  getPatientsHealthGroupById,
  getPatientsHealthGroupStaffOptionsById
} from '../../../api/index.js'
import { displayText, formatTime, toPage } from '../../../utils/index.js'

const props = defineProps({
  visible: { type: Boolean, default: false },
  record: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['update:visible', 'loaded'])

const SENDER_META = {
  PATIENT: { label: '患者', color: '#409eff', bgColor: '#ecf5ff' },
  CS: { label: '客服', color: '#13a8a8', bgColor: '#e8fbfb' },
  DOCTOR: { label: '医生', color: '#16a34a', bgColor: '#ecfdf3' },
  CAREGIVER: { label: '驻点', color: '#d97706', bgColor: '#fff7ed' },
  AI: { label: '智能客服', color: '#9333ea', bgColor: '#faf5ff' },
  SYSTEM: { label: '系统', color: '#64748b', bgColor: '#f8fafc' }
}

const MEMBER_ROLE_META = {
  PATIENT: { label: '患者', tagClass: 'member-tag-patient', color: '#409eff', bgColor: '#ecf5ff' },
  CS: { label: '客服', tagClass: 'member-tag-cs', color: '#13a8a8', bgColor: '#e8fbfb' },
  DOCTOR: { label: '医生', tagClass: 'member-tag-doctor', color: '#16a34a', bgColor: '#ecfdf3' },
  CAREGIVER: { label: '驻点', tagClass: 'member-tag-caregiver', color: '#d97706', bgColor: '#fff7ed' },
  AI: { label: '智能客服', tagClass: 'member-tag-ai', color: '#9333ea', bgColor: '#faf5ff' },
  SYSTEM: { label: '系统', tagClass: 'member-tag-system', color: '#64748b', bgColor: '#f8fafc' }
}

const TABS = [
  { label: '全部', value: 'ALL' },
  { label: '患者', value: 'PATIENT' },
  { label: '客服', value: 'CS' },
  { label: '医生', value: 'DOCTOR' },
  { label: '驻点', value: 'CAREGIVER' },
  { label: '智能客服', value: 'AI' },
  { label: '系统', value: 'SYSTEM' }
]

const loading = ref(false)
const membersLoading = ref(false)
const list = ref([])
const total = ref(0)
const members = ref([])
const lastChatTime = ref('')

const query = reactive({
  tab: 'ALL',
  keyword: '',
  dateRange: [],
  page: 1,
  pageSize: 100
})

const patient = computed(() => props.record || {})
const patientId = computed(() => (patient.value.id ? String(patient.value.id) : ''))

const stationDisplayName = computed(() => {
  const directName =
    patient.value.stationName ||
    patient.value.matchedStationName ||
    patient.value.caregiverName ||
    patient.value.matchedCaregiverName
  if (directName) return directName

  const stationId =
    patient.value.matchedStationId ??
    patient.value.stationId ??
    patient.value.matchedCaregiverId ??
    patient.value.caregiverId
  if (stationId !== undefined && stationId !== null && stationId !== '') {
    const matchedStation = members.value.find(
      (member) => member.role === 'CAREGIVER' && String(member.id) === String(stationId)
    )
    if (matchedStation?.name) return matchedStation.name
  }
  return ''
})

const messageRole = (item) => {
  const role = normalizeChatRole(item)
  return SENDER_META[role] ? role : 'SYSTEM'
}

const messageMeta = (item) => SENDER_META[messageRole(item)] || SENDER_META.SYSTEM

const senderName = (item) =>
  item.senderName ||
  item.operatorName ||
  item.operator ||
  (messageRole(item) === 'PATIENT' ? patient.value.name : '') ||
  messageMeta(item).label

const isFileMessage = (item) => {
  const type = String(item.type || item.messageType || item.channel || '').toUpperCase()
  return type === 'FILE' || type === 'ATTACHMENT' || Boolean(item.fileUrl || item.fileName)
}

const fileExtension = (item) => {
  const fileName = item.fileName || item.name || ''
  const matched = String(fileName).match(/\.([a-zA-Z0-9]+)$/)
  return matched ? matched[1].toUpperCase() : 'FILE'
}

const messageText = (item) => item.content || item.title || item.description || ''

const formatMessageTime = (time) => {
  if (!time) return ''
  const date = new Date(time)
  if (Number.isNaN(date.getTime())) return formatTime(time)
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${hour}:${minute}`
}

const memberMeta = (member) => {
  const role = memberRole(member)
  return MEMBER_ROLE_META[role] || {
    label: '成员',
    tagClass: 'member-tag-default',
    color: '#64748b',
    bgColor: '#f8fafc'
  }
}

const memberRole = (member) => {
  const role = normalizeChatRole(member)
  return MEMBER_ROLE_META[role] ? role : 'SYSTEM'
}

const drawerVisible = computed({
  get: () => props.visible,
  set: (value) => emit('update:visible', value)
})

const avatarText = (name) => (name ? String(name).trim().charAt(0) : '?')

function normalizeRoleValue(role) {
  const value = String(role || '').trim().toUpperCase()
  if (!value) return ''
  if (['PATIENT', 'USER', 'PATIENT_USER', 'MEMBER'].includes(value)) return 'PATIENT'
  if (['CS', 'CUSTOMER_SERVICE', 'SERVICE_AGENT', 'AGENT', 'STAFF_CS'].includes(value)) return 'CS'
  if (['DOCTOR', 'PHYSICIAN', 'ATTENDING_DOCTOR'].includes(value)) return 'DOCTOR'
  if (['CAREGIVER', 'CARE_GIVER', 'ESCORT', 'STATION', 'STATION_STAFF'].includes(value)) {
    return 'CAREGIVER'
  }
  if (['AI', 'BOT', 'ROBOT', 'AI_CS', 'SMART_CS', 'GPT', 'ASSISTANT'].includes(value)) return 'AI'
  if (['SYSTEM', 'SYS', 'ADMIN', 'HOSPITAL_ADMIN'].includes(value)) return 'SYSTEM'
  return ['PATIENT', 'CS', 'DOCTOR', 'CAREGIVER', 'AI', 'SYSTEM'].includes(value) ? value : ''
}

function inferRoleFromText(...values) {
  const text = values
    .filter((value) => value !== undefined && value !== null && value !== '')
    .map((value) => String(value))
    .join(' ')
  if (!text) return ''
  if (/智能客服|人工智能|机器人|AI/.test(text)) return 'AI'
  if (/患者|用户|病人/.test(text)) return 'PATIENT'
  if (/客服/.test(text)) return 'CS'
  if (/医生|医师/.test(text)) return 'DOCTOR'
  if (/驻点|陪诊|上门/.test(text)) return 'CAREGIVER'
  if (/系统/.test(text)) return 'SYSTEM'
  return ''
}

function firstRoleField(...values) {
  for (const value of values) {
    const role = normalizeRoleValue(value)
    if (role) return role
  }
  return ''
}

function normalizeChatRole(source = {}) {
  if (!source || typeof source !== 'object') return normalizeRoleValue(source)

  const directRole = firstRoleField(
    source.senderType,
    source.senderRole,
    source.actorType,
    source.actorRole,
    source.operatorType,
    source.operatorRole,
    source.fromRole,
    source.memberType,
    source.memberRole,
    source.staffType,
    source.userType,
    source.roleCode,
    source.baseRole,
    source.role
  )
  if (directRole) return directRole

  const nestedRole = firstRoleField(
    source.sender?.senderType,
    source.sender?.role,
    source.sender?.roleCode,
    source.sender?.baseRole,
    source.sender?.type,
    source.operator?.role,
    source.operator?.roleCode,
    source.operator?.baseRole,
    source.operator?.type,
    source.member?.role,
    source.member?.roleCode,
    source.member?.baseRole,
    source.member?.type,
    source.staff?.role,
    source.staff?.roleCode,
    source.staff?.baseRole,
    source.user?.role,
    source.user?.roleCode,
    source.user?.baseRole
  )
  if (nestedRole) return nestedRole

  return inferRoleFromText(
    source.senderName,
    source.operatorName,
    source.operator,
    source.memberName,
    source.staffName,
    source.userName,
    source.name,
    source.title,
    source.displayName
  )
}

const normalizeMemberRole = normalizeChatRole

function roleDisplayName(role) {
  return MEMBER_ROLE_META[role]?.label || '成员'
}

function pickMemberName(source = {}, role = '') {
  return (
    source.name ||
    source.memberName ||
    source.staffName ||
    source.userName ||
    source.nickname ||
    source.nickName ||
    source.doctorName ||
    source.csName ||
    source.stationName ||
    (role === 'PATIENT' ? patient.value.name : '') ||
    ''
  )
}

function createMember(source, role, fallbackName = '', nameMap) {
  const normalizedRole = normalizeMemberRole(source?.role || source?.memberType || source?.type || role)
  const id = source?.id ?? source?.staffId ?? source?.userId ?? source?.doctorId ?? source?.memberId ?? source
  const hasId = id !== null && id !== undefined && id !== ''
  const mappedName = hasId && nameMap ? nameMap.get(String(id)) || '' : ''
  const name =
    pickMemberName(source, normalizedRole) ||
    mappedName ||
    fallbackName ||
    (hasId ? `${roleDisplayName(normalizedRole)} ${String(id)}` : '未命名成员')
  return {
    id: hasId ? String(id) : `${normalizedRole}-${name}`,
    name,
    role: normalizedRole,
    raw: source
  }
}

function pushGroupMembers(target, source, key, role, fallbackName = '', nameMap) {
  const group = source?.[key]
  if (!Array.isArray(group)) return
  group.forEach((item) => {
    if (item === null || item === undefined || item === '') return
    target.push(createMember(item, role, fallbackName, nameMap))
  })
}

function buildHealthGroupMembers(healthGroup, nameMaps = {}) {
  const result = []
  const source = healthGroup || {}
  const csNameMap = nameMaps.CS || new Map()
  const doctorNameMap = nameMaps.DOCTOR || new Map()
  const stationNameMap = nameMaps.CAREGIVER || new Map()
  const stationFallbackName =
    patient.value.stationName ||
    patient.value.matchedStationName ||
    patient.value.caregiverName ||
    patient.value.matchedCaregiverName ||
    ''

  if (source.primaryCsId !== undefined && source.primaryCsId !== null) {
    result.push(createMember(source.primaryCsId, 'CS', patient.value.matchedCsName, csNameMap))
  }
  pushGroupMembers(result, source, 'primaryCs', 'CS', patient.value.matchedCsName, csNameMap)
  pushGroupMembers(result, source, 'primaryCsList', 'CS', patient.value.matchedCsName, csNameMap)
  pushGroupMembers(result, source, 'csList', 'CS', '', csNameMap)
  pushGroupMembers(result, source, 'doctors', 'DOCTOR', '', doctorNameMap)
  pushGroupMembers(result, source, 'doctorList', 'DOCTOR', '', doctorNameMap)
  pushGroupMembers(result, source, 'doctorIds', 'DOCTOR', '', doctorNameMap)
  if (source.primaryStationId !== undefined && source.primaryStationId !== null) {
    result.push(createMember(source.primaryStationId, 'CAREGIVER', stationFallbackName, stationNameMap))
  }
  pushGroupMembers(result, source, 'primaryStation', 'CAREGIVER', stationFallbackName, stationNameMap)
  pushGroupMembers(result, source, 'primaryStationList', 'CAREGIVER', stationFallbackName, stationNameMap)
  pushGroupMembers(result, source, 'stationList', 'CAREGIVER', '', stationNameMap)
  pushGroupMembers(result, source, 'collaboratorCsList', 'CS', '', csNameMap)
  pushGroupMembers(result, source, 'collaboratorCsIds', 'CS', '', csNameMap)
  pushGroupMembers(result, source, 'collaboratorStationList', 'CAREGIVER', '', stationNameMap)
  pushGroupMembers(result, source, 'collaboratorStationIds', 'CAREGIVER', '', stationNameMap)
  pushGroupMembers(result, source, 'botList', 'AI')
  pushGroupMembers(result, source, 'bots', 'AI')

  const genericMembers = source.members || source.memberList || source.participants || source.users
  if (Array.isArray(genericMembers)) {
    genericMembers.forEach((item) => {
      if (item === null || item === undefined || item === '') return
      const role = normalizeMemberRole(item?.role || item?.memberType || item?.type)
      const map =
        role === 'CS' ? csNameMap :
          role === 'DOCTOR' ? doctorNameMap :
            role === 'CAREGIVER' ? stationNameMap :
              undefined
      result.push(createMember(item, role, '', map))
    })
  }

  if (patient.value.id || patient.value.name) {
    result.unshift({
      id: patient.value.id ? String(patient.value.id) : `PATIENT-${patient.value.name || 'patient'}`,
      name: patient.value.name || '患者',
      role: 'PATIENT'
    })
  }

  const map = new Map()
  result.forEach((member) => {
    const key = member.id ? `${member.role}-${member.id}` : `${member.role}-${member.name}`
    if (!map.has(key)) map.set(key, member)
  })
  return Array.from(map.values())
}

function buildOptionNameMap(response) {
  const nameMap = new Map()
  toPage(response).list.forEach((item) => {
    const id = item?.id ?? item?.staffId ?? item?.userId ?? item?.doctorId
    if (id === null || id === undefined || id === '') return
    const name =
      item.name ||
      item.staffName ||
      item.userName ||
      item.realName ||
      item.nickname ||
      item.nickName ||
      item.doctorName ||
      ''
    if (name) nameMap.set(String(id), String(name))
  })
  return nameMap
}

function settledResponse(result) {
  return result.status === 'fulfilled' ? result.value : null
}

function formatFileSize(value) {
  const size = Number(value)
  if (!size || Number.isNaN(size)) return '-'
  if (size < 1024) return size + ' B'
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KB'
  return (size / 1024 / 1024).toFixed(1) + ' MB'
}

const buildParams = () => {
  const params = { page: query.page, pageSize: query.pageSize }
  if (query.tab && query.tab !== 'ALL') params.role = query.tab
  const keyword = query.keyword.trim()
  if (keyword) params.keyword = keyword
  const [from, to] = query.dateRange || []
  if (from) params.from = from
  if (to) params.to = to
  return params
}

const resetState = () => {
  list.value = []
  total.value = 0
  members.value = []
  membersLoading.value = false
  lastChatTime.value = ''
  query.tab = 'ALL'
  query.keyword = ''
  query.dateRange = []
  query.page = 1
}

const loadList = async () => {
  if (!patientId.value) {
    resetState()
    return
  }
  loading.value = true
  try {
    const res = await getPatientCommunicationsById(patientId.value, buildParams())
    const pageResult = toPage(res)
    list.value = pageResult.list
    total.value = pageResult.total
    const latest = [...list.value].sort((a, b) => new Date(b.time || 0) - new Date(a.time || 0))[0]
    lastChatTime.value = latest?.time || ''
    emit('loaded', { total: pageResult.total })
  } catch {
    list.value = []
    total.value = 0
    lastChatTime.value = ''
  } finally {
    loading.value = false
  }
}

const loadMembers = async () => {
  if (!patientId.value) {
    members.value = []
    return
  }
  membersLoading.value = true
  try {
    const [groupResult, csResult, stationResult, doctorResult] = await Promise.allSettled([
      getPatientsHealthGroupById(patientId.value),
      getPatientsHealthGroupStaffOptionsById(patientId.value, {
        role: 'CS',
        page: 1,
        pageSize: 100
      }),
      getPatientsHealthGroupStaffOptionsById(patientId.value, {
        role: 'CAREGIVER',
        page: 1,
        pageSize: 100
      }),
      getDoctorOptions({ page: 1, pageSize: 100 })
    ])

    if (groupResult.status === 'rejected') throw groupResult.reason

    members.value = buildHealthGroupMembers(groupResult.value, {
      CS: buildOptionNameMap(settledResponse(csResult)),
      CAREGIVER: buildOptionNameMap(settledResponse(stationResult)),
      DOCTOR: buildOptionNameMap(settledResponse(doctorResult))
    })
  } catch {
    members.value = buildHealthGroupMembers(null)
  } finally {
    membersLoading.value = false
  }
}

const loadDrawerData = () => {
  loadList()
  loadMembers()
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    // 每次打开都回到第一个筛选「全部」，并清空关键词 / 日期条件，保证 filter-bar 首个选项为 is-active
    query.tab = TABS[0].value
    query.keyword = ''
    query.dateRange = []
    query.page = 1
    loadDrawerData()
  }
)

const onSearch = () => {
  query.page = 1
  loadList()
}

const onReset = () => {
  query.tab = 'ALL'
  query.keyword = ''
  query.dateRange = []
  query.page = 1
  loadList()
}

const onTabChange = () => {
  query.page = 1
  loadList()
}

const onPageChange = (page) => {
  query.page = page
  loadList()
}

const onSizeChange = (size) => {
  query.pageSize = size
  query.page = 1
  loadList()
}

const onClose = () => emit('update:visible', false)
</script>

<template>
  <el-drawer v-model="drawerVisible" direction="rtl" size="600px" :close-on-click-modal="false"
    class="chat-history-drawer" @close="onClose">
    <template #header>
      <div class="drawer-header">
        <div class="drawer-title">
          <el-icon>
            <Connection />
          </el-icon>
          <span>{{ displayText(patient.name) }}—沟通记录</span>
        </div>
        <p class="drawer-subtitle">
          只读查看用户完整沟通历史，不支持编辑、删除或撤回。
        </p>
      </div>
    </template>
    <div class="drawer-wrap">
      <!-- 顶部概要 -->
      <div class="chat-header">

        <div class="chat-meta">
          <div class="chat-meta-item">
            <div class="chat-meta-label">服务客服</div>
            <div class="chat-meta-value">{{ displayText(patient.matchedCsName) }}</div>
          </div>
          <div class="chat-meta-item">
            <div class="chat-meta-label">所属驻点</div>
            <div class="chat-meta-value">{{ displayText(stationDisplayName) }}</div>
          </div>
          <div class="chat-meta-item">
            <div class="chat-meta-label">最近沟通时间</div>
            <div class="chat-meta-value">{{ lastChatTime ? formatTime(lastChatTime) : '-' }}</div>
          </div>
          <div class="chat-meta-item">
            <div class="chat-meta-label">消息数量</div>
            <div class="chat-meta-value">{{ total }} 条</div>
          </div>
        </div>
      </div>

      <!-- 群成员 -->
      <div v-loading="membersLoading" class="chat-section member-section">
        <div class="section-title">群成员 · {{ members.length }}</div>
        <div v-if="members.length" class="member-grid">
          <div v-for="member in members" :key="member.id" class="member-card">
            <div class="member-avatar" :class="`role-theme-${memberRole(member)}`">
              {{ avatarText(member.name) }}
            </div>
            <div class="member-info">
              <div class="member-name" :title="displayText(member.name)">{{ displayText(member.name) }}</div>
              <span class="member-role" :class="`role-theme-${memberRole(member)}`">
                {{ memberMeta(member).label }}
              </span>
            </div>
          </div>
        </div>
        <el-empty v-else-if="!membersLoading" description="暂无群成员" :image-size="70" />
      </div>

      <!-- 筛选：Tab + 日期区间 + 关键词 -->
      <div class="chat-section">
        <div class="filter-bar">
          <el-radio-group class="mb-10" v-model="query.tab" @change="onTabChange">
            <el-radio-button v-for="tab in TABS" :key="tab.value" :value="tab.value">
              {{ tab.label }}
            </el-radio-button>
          </el-radio-group>
          <div class="flex-between mb-10 chat-filter">
            <el-input v-model="query.keyword" placeholder="搜索发送人或消息关键词" clearable class="keyword-input"
              :prefix-icon="Search" @keyup.enter="onSearch" @clear="onSearch" />
            <el-date-picker v-model="query.dateRange" type="daterange" range-separator="至" @change="onSearch"
              start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD" class="date-range" />

          </div>
          <!-- <el-button type="primary" :icon="Search" @click="onSearch">查询</el-button>
          <el-button :icon="Refresh" @click="onReset">重置</el-button> -->
        </div>
      </div>

      <div class="message-list" v-loading="loading">
        <el-empty v-if="!loading && list.length === 0" description="暂无沟通记录" :image-size="90" />
        <div v-else class="chat-list">
          <div v-for="item in list" :key="item.id || `${item.time}-${item.type}-${item.title}`" class="chat-item">
            <div class="chat-avatar" :class="`role-theme-${messageRole(item)}`">
              <el-icon v-if="messageRole(item) === 'AI'">
                <Cpu />
              </el-icon>
              <template v-else>{{ avatarText(senderName(item)) }}</template>
            </div>
            <div class="chat-main">
              <div class="chat-meta-line">
                <span class="chat-sender">{{ displayText(senderName(item)) }}</span>
                <el-tag :style="{
                  color: messageMeta(item).color,
                  backgroundColor: messageMeta(item).bgColor || '#f8fafc'
                }" :class="`role-theme-${messageRole(item)}`">{{ messageMeta(item).label }}</el-tag>

                <span class="chat-time">{{ formatMessageTime(item.time) }}</span>
              </div>
              <div class="chat-bubble">
                <div v-if="isFileMessage(item)" class="chat-file">
                  <div class="chat-file-icon" :style="{ color: '#ef4444', backgroundColor: '#fee2e2' }">
                    <el-icon>
                      <Document />
                    </el-icon>
                  </div>
                  <div class="chat-file-info">
                    <div class="chat-file-name">{{ displayText(item.fileName || item.name) }}</div>
                    <div class="chat-file-meta">
                      {{ fileExtension(item) }}<template v-if="item.fileSize"> · {{ formatFileSize(item.fileSize)
                        }}</template>
                    </div>
                  </div>
                </div>
                <div v-else-if="messageText(item)" class="chat-text">{{ displayText(messageText(item)) }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="pagination-bar" v-if="total > 0">
        <el-pagination background layout="total, sizes, prev, pager, next" :total="total" :current-page="query.page"
          :page-size="query.pageSize" :page-sizes="[10, 20, 50]" @current-change="onPageChange"
          @size-change="onSizeChange" />
      </div>
    </div>
  </el-drawer>
</template>

<style scoped>
.drawer-wrap {
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 12px;
  padding: 0 4px 12px;
}

.chat-header {
  /* padding: 16px 18px; */
  background: #fff;
  border-radius: 10px;
}

.chat-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.chat-title {
  font-size: 17px;
  font-weight: 600;
  color: #1f2937;
}

.chat-subtitle {
  margin-top: 6px;
  font-size: 12px;
  color: #909399;
}

.chat-meta {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-top: 16px;
}

.chat-meta-label {
  font-size: 12px;
  color: #909399;
  margin-bottom: 4px;
}

.chat-meta-value {
  font-size: 14px;
  color: #303133;
  font-weight: 500;
}

.chat-section {
  /* padding: 14px 18px; */
  background: #fff;
  border-radius: 10px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: #1f2937;
  margin-bottom: 12px;
}

.member-section {
  min-height: 154px;
}

.member-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.member-card {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 8px;
  height: 66px;
  padding: 10px;
  border: 1px solid #f1f5f9;
  border-radius: 8px;
  background: #fff;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.member-card:hover {
  border-color: #dbeafe;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
}

.member-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  color: #fff;
  border-radius: 50%;
  font-size: 13px;
  flex-shrink: 0;
}

.member-info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
  gap: 5px;
}

.member-name {
  width: 100%;
  font-size: 13px;
  line-height: 1.2;
  font-weight: 500;
  color: #303133;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.member-role {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 10px;
  line-height: 18px;
  white-space: nowrap;
}

.member-avatar.role-theme-PATIENT,
.chat-avatar.role-theme-PATIENT,
.member-role.role-theme-PATIENT,
.chat-role.role-theme-PATIENT {
  --role-color: #409eff;
  --role-bg: #ecf5ff;
}

.member-avatar.role-theme-CS,
.chat-avatar.role-theme-CS,
.member-role.role-theme-CS,
.chat-role.role-theme-CS {
  --role-color: #13a8a8;
  --role-bg: #e8fbfb;
}

.member-avatar.role-theme-DOCTOR,
.chat-avatar.role-theme-DOCTOR,
.member-role.role-theme-DOCTOR,
.chat-role.role-theme-DOCTOR {
  --role-color: #16a34a;
  --role-bg: #ecfdf3;
}

.member-avatar.role-theme-CAREGIVER,
.chat-avatar.role-theme-CAREGIVER,
.member-role.role-theme-CAREGIVER,
.chat-role.role-theme-CAREGIVER {
  --role-color: #d97706;
  --role-bg: #fff7ed;
}

.member-avatar.role-theme-AI,
.chat-avatar.role-theme-AI,
.member-role.role-theme-AI,
.chat-role.role-theme-AI {
  --role-color: #9333ea;
  --role-bg: #faf5ff;
}

.member-avatar.role-theme-SYSTEM,
.chat-avatar.role-theme-SYSTEM,
.member-role.role-theme-SYSTEM,
.chat-role.role-theme-SYSTEM {
  --role-color: #64748b;
  --role-bg: #f8fafc;
}

.member-avatar[class*='role-theme-'],
.chat-avatar[class*='role-theme-'] {
  background-color: var(--role-color);
}

.member-role[class*='role-theme-'],
.chat-role[class*='role-theme-'] {
  color: var(--role-color);
  background-color: var(--role-bg);
}

.member-tag-default {
  color: #64748b;
  background: #f8fafc;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}


.keyword-input {
  width: 250px;
  font-size: 13px;
}

.message-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
}

.chat-list {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.chat-item {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.chat-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  color: #fff;
  border: 2px solid rgba(255, 255, 255, 0.85);
  border-radius: 50%;
  font-size: 13px;
  line-height: 1;
  flex-shrink: 0;
  box-shadow: 0 8px 18px rgba(15, 23, 42, 0.12);
}

.chat-avatar .el-icon {
  font-size: 14px;
}

.chat-main {
  min-width: 0;
  flex: 1;
}

.chat-meta-line {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.chat-sender {
  font-size: 14px;
  font-weight: 500;
  line-height: 1.2;
  color: #1f2937;
}

.chat-role {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 9px;
  border: 1px solid currentColor;
  border-radius: 8px;
  font-size: 12px;
  line-height: 24px;
  white-space: nowrap;
}

.chat-time {
  font-size: 12px;
  color: #9ca3af;
}

.chat-bubble {
  display: inline-block;
  max-width: min(100%, 350px);
  padding: 10px 15px;
  border: 1px solid #d8dde6;
  line-height: 1.2;
  border-radius: 5px;
  background: #fff;
  box-shadow: 0 5px 14px rgba(15, 23, 42, 0.08);
}

.chat-text {
  font-size: 14px;
  line-height: 1.45;
  color: #30343b;
  word-break: break-word;
}

.chat-file {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 230px;
  max-width: 100%;
}

.chat-file-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 50px;
  height: 58px;
  border-radius: 10px;
  font-size: 32px;
  flex-shrink: 0;
}

.chat-file-info {
  min-width: 0;
}

.chat-file-name {
  font-size: 22px;
  font-weight: 500;
  line-height: 1.35;
  color: #30343b;
  word-break: break-word;
}

.chat-file-meta {
  margin-top: 8px;
  font-size: 16px;
  color: #909399;
}

.pagination-bar {
  display: flex;
  justify-content: flex-end;
  padding: 4px 12px 0;
}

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

.chat-history-drawer :global(.el-drawer__header) {
  margin-bottom: 0;
  padding: 20px 24px 16px;
  border-bottom: 1px solid #ebeef5;
  align-items: flex-start;
}

.date-range {
  /* 外层容器兜底 */
  width: 300px;
}

.date-range :deep(.el-date-editor) {
  width: 300px !important;
  min-width: 300px !important;
}
.chat-filter{
  width:100%;
  gap:10px
}
@media (max-width: 900px) {
  .filter-bar {
    flex-direction: column;
    align-items: stretch;
  }

  .date-range,
  .keyword-input {
    width: 100%;
  }

  .member-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .chat-meta {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
<style>
.chat-history-drawer .el-drawer__header {
  margin-bottom: 0;
  padding: 20px 24px 16px;
  border-bottom: 1px solid #ebeef5;
  align-items: flex-start;
}
</style>
