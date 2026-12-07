<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { Search, ChatRound, Phone, ChatDotRound, Document } from '@element-plus/icons-vue'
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

// 渠道/角色元数据：MESSAGE 消息 / CALL 电话；其余角色占位
const CHANNEL_META = {
  MESSAGE: { label: '消息', type: 'primary', icon: ChatRound, color: '#409eff' },
  CALL: { label: '电话', type: 'success', icon: Phone, color: '#67c23a' },
  CS: { label: '客服', type: 'info', icon: ChatRound, color: '#67c23a' },
  DOCTOR: { label: '医生', type: 'info', icon: ChatRound, color: '#e6a23c' },
  ESCORT: { label: '陪诊师', type: 'info', icon: ChatRound, color: '#14b8a6' },
  STATION: { label: '驻点', type: 'info', icon: ChatRound, color: '#909399' },
  BOT: { label: '智能客服', type: 'warning', icon: ChatDotRound, color: '#7c3aed' },
  USER: { label: '用户', type: 'info', icon: ChatRound, color: '#409eff' }
}

const MEMBER_ROLE_META = {
  USER: { label: '用户', tagClass: 'member-tag-user', color: '#409eff', bgColor: '#ecf5ff' },
  CS: { label: '客服', tagClass: 'member-tag-cs', color: '#13a8a8', bgColor: '#e8fbfb' },
  DOCTOR: { label: '医生', tagClass: 'member-tag-doctor', color: '#16a34a', bgColor: '#ecfdf3' },
  STATION: { label: '驻点', tagClass: 'member-tag-station', color: '#d97706', bgColor: '#fff7ed' },
  BOT: { label: '智能客服', tagClass: 'member-tag-bot', color: '#9333ea', bgColor: '#faf5ff' }
}

// Tab：渠道 + 角色（角色字段待后端下发；渠道 MESSAGE/CALL 已可用）
const TABS = [
  { label: '全部', value: '' },
  { label: '消息', value: 'MESSAGE' },
  { label: '电话', value: 'CALL' },
  { label: '用户', value: 'USER' },
  { label: '客服', value: 'CS' },
  { label: '医生', value: 'DOCTOR' },
  { label: '陪诊师', value: 'ESCORT' },
  { label: '驻点', value: 'STATION' },
  { label: '智能客服', value: 'BOT' }
]

const loading = ref(false)
const membersLoading = ref(false)
const list = ref([])
const total = ref(0)
const members = ref([])
const lastChatTime = ref('')

const query = reactive({
  tab: '',
  keyword: '',
  dateRange: [],
  page: 1,
  pageSize: 10
})

const patient = computed(() => props.record || {})
const patientId = computed(() => (patient.value.id ? String(patient.value.id) : ''))

const typeMeta = (item) =>
  CHANNEL_META[item.type] || CHANNEL_META[item.channel] || CHANNEL_META[item.role] ||
  { label: '沟通', type: 'info', icon: ChatRound, color: '#909399' }

const memberMeta = (member) => {
  const role = normalizeMemberRole(member?.role)
  return MEMBER_ROLE_META[role] || {
    label: '成员',
    tagClass: 'member-tag-default',
    color: '#64748b',
    bgColor: '#f8fafc'
  }
}

const drawerVisible = computed({
  get: () => props.visible,
  set: (value) => emit('update:visible', value)
})

const avatarText = (name) => (name ? String(name).trim().charAt(0) : '?')

function normalizeMemberRole(role) {
  const value = String(role || '').toUpperCase()
  if (value === 'PATIENT') return 'USER'
  if (value === 'CAREGIVER' || value === 'CARE_GIVER' || value === 'ESCORT') return 'STATION'
  if (value === 'AI' || value === 'ROBOT') return 'BOT'
  return value
}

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
    (role === 'USER' ? patient.value.name : '') ||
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
  const stationNameMap = nameMaps.STATION || new Map()
  const stationFallbackName = patient.value.stationName || patient.value.matchedStationName || ''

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
    result.push(createMember(source.primaryStationId, 'STATION', stationFallbackName, stationNameMap))
  }
  pushGroupMembers(result, source, 'primaryStation', 'STATION', stationFallbackName, stationNameMap)
  pushGroupMembers(result, source, 'primaryStationList', 'STATION', stationFallbackName, stationNameMap)
  pushGroupMembers(result, source, 'stationList', 'STATION', '', stationNameMap)
  pushGroupMembers(result, source, 'collaboratorCsList', 'CS', '', csNameMap)
  pushGroupMembers(result, source, 'collaboratorCsIds', 'CS', '', csNameMap)
  pushGroupMembers(result, source, 'collaboratorStationList', 'STATION', '', stationNameMap)
  pushGroupMembers(result, source, 'collaboratorStationIds', 'STATION', '', stationNameMap)
  pushGroupMembers(result, source, 'botList', 'BOT')
  pushGroupMembers(result, source, 'bots', 'BOT')

  const genericMembers = source.members || source.memberList || source.participants || source.users
  if (Array.isArray(genericMembers)) {
    genericMembers.forEach((item) => {
      if (item === null || item === undefined || item === '') return
      const role = normalizeMemberRole(item?.role || item?.memberType || item?.type)
      const map =
        role === 'CS' ? csNameMap :
        role === 'DOCTOR' ? doctorNameMap :
        role === 'STATION' ? stationNameMap :
        undefined
      result.push(createMember(item, role, '', map))
    })
  }

  if (patient.value.id || patient.value.name) {
    result.unshift({
      id: patient.value.id ? String(patient.value.id) : `USER-${patient.value.name || 'patient'}`,
      name: patient.value.name || '用户',
      role: 'USER'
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
  if (query.tab) params.channel = query.tab
  if (query.tab) params.role = query.tab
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
  query.tab = ''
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
      STATION: buildOptionNameMap(settledResponse(stationResult)),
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
  query.tab = ''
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
  <el-drawer v-model="drawerVisible" direction="rtl" size="500px" :close-on-click-modal="false"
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
            <div class="chat-meta-value">{{ displayText(patient.stationName || patient.matchedStationId) }}</div>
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
            <div class="member-avatar" :style="{ backgroundColor: memberMeta(member).color }">
              {{ avatarText(member.name) }}
            </div>
            <div class="member-info">
              <div class="member-name" :title="displayText(member.name)">{{ displayText(member.name) }}</div>
              <span
                class="member-role"
                :class="memberMeta(member).tagClass"
                :style="{ color: memberMeta(member).color, backgroundColor: memberMeta(member).bgColor }"
              >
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
          <el-radio-group v-model="query.tab" @change="onTabChange">
            <el-radio-button v-for="tab in TABS" :key="tab.value" :value="tab.value">
              {{ tab.label }}
            </el-radio-button>
          </el-radio-group>
              <el-input v-model="query.keyword" placeholder="搜索发送人或消息关键词" clearable class="keyword-input"
            :prefix-icon="Search" @keyup.enter="onSearch" @clear="onSearch" />
          <el-date-picker  v-model="query.dateRange" type="daterange" range-separator="至"
            start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD" class="date-range" />

          <!-- <el-button type="primary" :icon="Search" @click="onSearch">查询</el-button>
          <el-button :icon="Refresh" @click="onReset">重置</el-button> -->
        </div>
      </div>

      <!-- 时间线消息流 -->
      <div class="timeline-wrap" v-loading="loading">
        <el-empty v-if="!loading && list.length === 0" description="暂无沟通记录" :image-size="90" />
        <el-timeline v-else class="chat-timeline">
          <el-timeline-item v-for="item in list" :key="item.id || `${item.time}-${item.type}-${item.title}`"
            :timestamp="formatTime(item.time)" placement="top" :type="typeMeta(item).type">
            <div class="timeline-card">
              <div class="timeline-head">
                <el-tag :type="typeMeta(item).type" effect="light" size="small">
                  <el-icon class="tag-icon">
                    <component :is="typeMeta(item).icon" />
                  </el-icon>
                  {{ typeMeta(item).label }}
                </el-tag>
                <span class="timeline-title">{{ displayText(item.title) }}</span>
              </div>
              <div class="timeline-operator">客服：{{ displayText(item.operator) }}</div>
              <div v-if="item.type === 'FILE'" class="file-message">
                <el-icon class="file-icon">
                  <Document />
                </el-icon>
                <span class="file-name">{{ displayText(item.fileName) }}</span>
                <span class="file-size">{{ formatFileSize(item.fileSize) }}</span>
              </div>
              <div v-else-if="item.content" class="timeline-content">{{ displayText(item.content) }}</div>
            </div>
          </el-timeline-item>
        </el-timeline>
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

.timeline-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
}

.chat-timeline {
  padding: 8px 4px 0;
}

.timeline-card {
  padding: 10px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
  transition: box-shadow 0.2s ease;
}

.timeline-card:hover {
  box-shadow: 0 4px 12px rgba(17, 24, 39, 0.08);
}

.timeline-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tag-icon {
  margin-right: 2px;
  vertical-align: -1px;
}

.timeline-title {
  font-size: 13px;
  font-weight: 700;
  color: #111827;
}

.timeline-operator {
  margin-top: 6px;
  font-size: 12px;
  color: #6b7280;
}

.timeline-content {
  margin-top: 6px;
  font-size: 13px;
  color: #1f2937;
  line-height: 1.6;
  word-break: break-all;
}

.file-message {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

.file-icon {
  font-size: 18px;
  color: #409eff;
}

.file-name {
  color: #303133;
}

.file-size {
  font-size: 12px;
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
