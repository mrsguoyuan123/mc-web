<script setup>
import { onMounted, ref } from 'vue'
import { ArrowDown, ArrowUp, InfoFilled } from '@element-plus/icons-vue'
import { getConversationPage } from '../../../api/index.js'
import { MISSING_TEXT, isEmptyValue, isFieldMissing, isMissing, toPage } from '../../../utils/index.js'
import { normalizeConversationRow } from '../utils.js'

// 待跟进人数由健康总览端点 /patients/health-overview 的 pendingAlerts 透传：
// 字段不存在（undefined）→「接口未提供」；明确给 null/空 → 普通「-」；0 为有效值正常展示
const props = defineProps({
  pendingCount: { type: [Number, String], default: undefined }
})

const expanded = ref(false)
const toggle = () => {
  expanded.value = !expanded.value
}

// 异常数据提醒：GET /conversations 按优先级取 URGENT（紧急）/ ATTENTION（关注）两档
const ALERT_PRIORITIES = ['URGENT', 'ATTENTION']
const ALERT_PAGE_SIZE = 50

const alerts = ref([])
const loading = ref(false)
const error = ref(false)

const fetchAlerts = async () => {
  loading.value = true
  error.value = false
  try {
    // 单值优先级枚举不支持多值查询，两个优先级各拉一页再按会话 ID 去重合并
    const results = await Promise.all(
      ALERT_PRIORITIES.map((priority) =>
        getConversationPage({ page: 1, pageSize: ALERT_PAGE_SIZE, priority })
          .then((res) => toPage(res).list.map(normalizeConversationRow))
          .catch(() => [])
      )
    )
    const merged = new Map()
    results.flat().forEach((row) => {
      if (!row.conversationId) return
      if (!merged.has(row.conversationId)) merged.set(row.conversationId, row)
    })
    alerts.value = Array.from(merged.values())
  } catch {
    alerts.value = []
    error.value = true
  } finally {
    loading.value = false
  }
}

onMounted(fetchAlerts)

const emit = defineEmits(['enter-session'])
// 回传整行（含 conversationId/patientId），父级选中后会话列表按患者 ID 高亮并可定位
const enterSession = (row) => {
  if (row?.patientId) emit('enter-session', row)
}

// 等级与全局健康状态口径对齐：URGENT 异常红 / ATTENTION 关注黄
const LEVEL_TEXT = { URGENT: '紧急', ATTENTION: '关注' }
const levelOf = (row) => (String(row.priority).toUpperCase() === 'ATTENTION' ? 'ATTENTION' : 'URGENT')

const summaryOf = (row) => {
  if (!isMissing(row.lastMessage)) return row.lastMessage
  if (!isMissing(row.healthStatus)) return `健康数据：${row.healthStatus === 'ABNORMAL' ? '数据异常' : row.healthStatus === 'ATTENTION' ? '需要关注' : row.healthStatus}`
  return '暂无最新消息'
}
</script>

<template>
  <div v-loading="loading" class="alert-block">
    <button type="button" class="alert-header" @click="toggle">
      <span class="alert-title">
        <el-icon class="title-icon"><InfoFilled /></el-icon>
        <strong>异常数据提醒</strong>
        <span class="alert-badge">
          <template v-if="alerts.length">
            {{ alerts.length }} 条待跟进
          </template>
          <template v-else-if="!isFieldMissing(props.pendingCount) && !isEmptyValue(props.pendingCount)">
            {{ props.pendingCount }} 位待跟进
          </template>
          <span v-else-if="isFieldMissing(props.pendingCount)" class="missing">{{ MISSING_TEXT }}</span>
          <span v-else>-</span>
        </span>
      </span>
      <el-icon class="collapse-icon">
        <ArrowUp v-if="expanded" />
        <ArrowDown v-else />
      </el-icon>
    </button>

    <div v-show="expanded" class="alert-body">
      <div v-if="error" class="alert-retry" @click="fetchAlerts">异常提醒加载失败，点击重试</div>
      <div v-else-if="alerts.length" class="alert-list">
        <div
          v-for="item in alerts"
          :key="item.conversationId"
          class="alert-item"
          :class="levelOf(item) === 'ATTENTION' ? 'level-attention' : 'level-abnormal'"
        >
          <div class="alert-main">
            <div class="alert-name-row">
              <strong>{{ item.name || MISSING_TEXT }}</strong>
              <el-tag
                size="small"
                :type="levelOf(item) === 'ATTENTION' ? 'warning' : 'danger'"
                effect="dark"
              >
                {{ LEVEL_TEXT[levelOf(item)] || item.priority }}
              </el-tag>
            </div>
            <p class="alert-summary">{{ summaryOf(item) }}</p>
          </div>
          <button type="button" class="enter-link" @click="enterSession(item)">
            进入会话
          </button>
        </div>
      </div>
      <el-empty v-else-if="!loading" description="暂无异常数据提醒" :image-size="70" class="alert-empty" />
    </div>
  </div>
</template>

<style scoped>
.alert-block {
  margin-top: 16px;
}

.alert-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
}

.alert-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.title-icon {
  color: #ef4444;
  font-size: 17px;
}

.alert-title strong {
  font-size: 14px;
  color: #1f2937;
}

.alert-badge {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
}

.collapse-icon {
  color: #94a3b8;
}

.alert-body {
  margin-top: 12px;
}

.alert-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.alert-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid transparent;
  border-radius: 10px;
}

.alert-item.level-abnormal {
  background: #fef2f2;
  border-color: #fecaca;
}

.alert-item.level-attention {
  background: #fefce8;
  border-color: #fde68a;
}

.alert-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.alert-summary {
  margin: 6px 0 0;
  font-size: 12px;
  color: #64748b;
}

.enter-link {
  flex-shrink: 0;
  padding: 0;
  border: none;
  background: transparent;
  font-size: 12px;
  color: #2563eb;
  cursor: pointer;
}

.enter-link:hover {
  color: #1d4ed8;
  text-decoration: underline;
}

.alert-retry {
  padding: 14px;
  border: 1px solid #fecaca;
  border-radius: 8px;
  font-size: 13px;
  color: #ef4444;
  text-align: center;
  cursor: pointer;
}

.alert-empty {
  padding: 20px 0;
}

.missing {
  color: #ef4444;
  font-size: 12px;
}
</style>