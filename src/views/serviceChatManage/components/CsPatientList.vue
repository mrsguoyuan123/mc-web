<script setup>
import { nextTick, onMounted, ref, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import { getConversationPage } from '../../../api/index.js'
import { MISSING_TEXT, formatTime, isMissing, toPage } from '../../../utils/index.js'
import { avatarColor, normalizeConversationRow } from '../utils.js'

const props = defineProps({
  currentPatientId: { type: [String, Number], default: '' }
})

const emit = defineEmits(['select'])

const keyword = ref('')
// 健康数据筛选：'' = 全部（上送时省略该参数）；ABNORMAL 数据异常 / ATTENTION 需要关注 / NORMAL 数据正常
const healthFilter = ref('')
// 会话状态 / 优先级筛选：'' = 全部（上送时省略）
const statusFilter = ref('')
const priorityFilter = ref('')

const HEALTH_STATUS_OPTIONS = [
  { value: 'ABNORMAL', label: '数据异常' },
  { value: 'ATTENTION', label: '需要关注' },
  { value: 'NORMAL', label: '数据正常' }
]

const HEALTH_STATUS_TAG = {
  ABNORMAL: 'danger',
  ATTENTION: 'warning',
  NORMAL: 'success'
}

const HEALTH_STATUS_TEXT = {
  ABNORMAL: '数据异常',
  ATTENTION: '需要关注',
  NORMAL: '数据正常'
}

const CONVERSATION_STATUS_TEXT = {
  ACTIVE: '进行中',
  CLOSED: '已关闭'
}

const CONVERSATION_STATUS_OPTIONS = [
  { value: 'ACTIVE', label: '进行中' },
  { value: 'CLOSED', label: '已关闭' }
]

const PRIORITY_OPTIONS = [
  { value: 'NORMAL', label: '普通' },
  { value: 'URGENT', label: '紧急' }
]

const page = ref(1)
const pageSize = ref(20)
const total = ref(0)
const list = ref([])
const loading = ref(false)
const error = ref(false)

let searchTimer = null

const fetchList = async () => {
  loading.value = true
  error.value = false
  try {
    const params = {
      page: page.value,
      pageSize: pageSize.value
    }
    if (keyword.value) params.keyword = keyword.value
    // 选「全部」（''）时省略对应筛选参数
    if (healthFilter.value) params.healthStatus = healthFilter.value
    if (statusFilter.value) params.status = statusFilter.value
    if (priorityFilter.value) params.priority = priorityFilter.value
    const res = await getConversationPage(params)
    const pageData = toPage(res)
    list.value = pageData.list.map(normalizeConversationRow)
    total.value = pageData.total
    page.value = pageData.page
    pageSize.value = pageData.pageSize
  } catch {
    list.value = []
    total.value = 0
    error.value = true
  } finally {
    loading.value = false
  }
}

// 搜索防抖 300ms，变更后重置到第一页
watch(keyword, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    fetchList()
  }, 300)
})

watch([healthFilter, statusFilter, priorityFilter], () => {
  page.value = 1
  fetchList()
})

const onPageChange = (value) => {
  page.value = value
  fetchList()
}

const onSizeChange = (value) => {
  pageSize.value = value
  page.value = 1
  fetchList()
}

const choosePatient = (row) => {
  emit('select', row)
}

const displayName = (row) => (isMissing(row?.name) ? MISSING_TEXT : row.name)
const initial = (row) => (isMissing(row?.name) ? '?' : String(row.name).slice(0, 1))

// 健康状态标签：仅在字段有值时渲染；客服只有会话权限时后端返回 null，这里不显示标签（不臆造状态）
const healthTagType = (status) => HEALTH_STATUS_TAG[status] || 'info'
const healthTagText = (status) => HEALTH_STATUS_TEXT[status] || status

const isSamePatient = (row) => String(props.currentPatientId) === String(row.id)

onMounted(fetchList)

// 异常提醒「进入会话」：已在当前列表则滚动定位；否则清空筛选回到第一页重拉后再定位
const rootRef = ref(null)

const locate = async (row) => {
  const targetId = String(row?.patientId ?? row?.id ?? '')
  if (!targetId) return
  const exists = list.value.some((item) => String(item.id) === targetId)
  if (!exists) {
    keyword.value = ''
    healthFilter.value = ''
    statusFilter.value = ''
    priorityFilter.value = ''
    page.value = 1
    await fetchList()
  }
  await nextTick()
  const el = rootRef.value?.$el?.querySelector?.(`.patient-item[data-patient-id="${targetId}"]`)
  el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
}

defineExpose({ refresh: fetchList, locate })
</script>

<template>
  <aside ref="rootRef" v-loading="loading" class="patient-panel">
    <div class="panel-head">
      <h3>会话列表</h3>
      <p>点击会话开始对话</p>
    </div>

    <div class="filters">
      <div class="search-box">
        <el-icon><Search /></el-icon>
        <input v-model.trim="keyword" type="text" placeholder="搜索用户..." />
      </div>
      <el-select clearable v-model="statusFilter" placeholder="全部会话状态" class="filter-select">
        <el-option label="全部会话状态" value="" />
        <el-option
          v-for="option in CONVERSATION_STATUS_OPTIONS"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>
      <el-select clearable v-model="priorityFilter" placeholder="全部优先级" class="filter-select">
        <el-option label="全部优先级" value="" />
        <el-option
          v-for="option in PRIORITY_OPTIONS"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>
      <el-select clearable v-model="healthFilter" placeholder="全部健康数据" class="filter-select">
        <el-option label="全部健康数据" value="" />
        <el-option
          v-for="option in HEALTH_STATUS_OPTIONS"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>
    </div>

    <div v-if="error" class="block-error" @click="fetchList">加载失败，点击重试</div>

    <div v-else-if="list.length" class="patient-list">
      <button
        v-for="row in list"
        :key="row.conversationId"
        type="button"
        class="patient-item"
        :class="{ active: isSamePatient(row) }"
        :data-patient-id="row.id"
        @click="choosePatient(row)"
      >
        <span class="avatar" :style="{ background: avatarColor(row.name) }">
          {{ initial(row) }}
        </span>
        <span class="patient-content">
          <span class="patient-row">
            <strong :class="{ 'missing-text': isMissing(row.name) }">{{ displayName(row) }}</strong>
            <el-tag
              v-if="!isMissing(row.healthStatus)"
              size="small"
              :type="healthTagType(row.healthStatus)"
            >
              {{ healthTagText(row.healthStatus) }}
            </el-tag>
          </span>
          <span class="patient-tags">
            <el-tag size="small" type="info" effect="plain">
              {{ CONVERSATION_STATUS_TEXT[row.status] || row.status || '未知状态' }}
            </el-tag>
            <el-tag v-if="row.priority === 'URGENT'" size="small" type="danger">
              紧急
            </el-tag>
          </span>
          <span class="patient-meta">
            <template v-if="!isMissing(row.lastMessage)">{{ row.lastMessage }}</template>
            <template v-else-if="!isMissing(row.lastMsgAt)">{{ formatTime(row.lastMsgAt) }}</template>
            <template v-else>
              <em class="missing-text">{{ MISSING_TEXT }}</em>
            </template>
          </span>
        </span>
      </button>
    </div>

    <el-empty v-else-if="!loading" description="暂无匹配会话" :image-size="80" class="list-empty" />

    <div v-if="total > 0" class="pager">
      <el-pagination
        small
        background
        layout="total, prev, pager, next"
        :total="total"
        :current-page="page"
        :page-size="pageSize"
        :page-sizes="[20, 50, 100]"
        @current-change="onPageChange"
        @size-change="onSizeChange"
      />
    </div>
  </aside>
</template>

<style scoped>
.patient-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
  overflow: hidden;
}

.panel-head {
  padding: 16px 16px 8px;
}

.panel-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.panel-head p {
  margin: 4px 0 0;
  font-size: 12px;
  color: #94a3b8;
}

.filters {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 16px 12px;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #f8fafc;
}

.search-box .el-icon {
  color: #94a3b8;
}

.search-box input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 13px;
  color: #1f2937;
}

.filter-select {
  width: 100%;
}

.patient-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 12px;
}
.patient-list::-webkit-scrollbar {
  width: 6px;
}
.patient-list::-webkit-scrollbar-track {
  background: transparent;
  border-radius: 3px;
}

.patient-list::-webkit-scrollbar-thumb {
  background: #d8dee8;
  border-radius: 3px;
}

.patient-list::-webkit-scrollbar-thumb:hover {
  background: #b6bcc8;
}



.patient-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 12px;
  margin-bottom: 8px;
  border: 1px solid #e9edf7;
  border-radius: 10px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
}

.patient-item:hover {
  background: #f8fafc;
}

.patient-item.active {
  border-color: #bfdbfe;
  background: #eff6ff;
}

.avatar {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  color: #fff;
  font-size: 16px;
  font-weight: 700;
}

.patient-content {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.patient-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.patient-row strong {
  font-size: 13px;
  color: #1f2937;
  font-weight: normal;
}

.patient-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.patient-meta {
  font-size: 12px;
  color: #64748b;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.missing-text {
  color: #ef4444;
  font-style: normal;
  font-size: 12px;
}

.list-empty {
  padding: 40px 0;
}

.block-error {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 120px;
  margin: 0 16px 12px;
  color: #ef4444;
  font-size: 13px;
  cursor: pointer;
}

.pager {
  display: flex;
  justify-content: center;
  padding: 10px 0 14px;
}
</style>
