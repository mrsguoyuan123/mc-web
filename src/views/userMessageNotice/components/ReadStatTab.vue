<script setup>
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  getMessageCenterStatistics,
  getMessageCenterRecords,
  getMessageCenterTemplates
} from '../../../api/index.js'
import { UserFilled } from '@element-plus/icons-vue'
import { buildSceneMeta } from '../../../utils/index.js'

const loading = ref(false)
const statistics = ref({})
const unreadRecords = ref([])

// 本地兜底；实际场景中文名由消息模板接口返回的 scene -> sceneName 聚合
const SCENE_FALLBACK_META = {
  SYSTEM: '系统通知',
  FOLLOWUP_REMINDER: '复诊提醒',
  MEDICATION_REMINDER: '用药提醒',
  EXERCISE_REMINDER: '运动训练提醒',
  SLEEP_REMINDER: '睡眠评估提醒',
  ESCORT_STATUS: '陪诊预约状态',
  HEALTH_ALERT: '健康数据异常',
  GROUP_MESSAGE: '健康管理群新消息',
  CS_REPLY: '客服回复',
  DOCTOR_NOTE: '医生留言'
}

const sceneMeta = ref({ ...SCENE_FALLBACK_META })
const fetchSceneMeta = async () => {
  try {
    const res = await getMessageCenterTemplates()
    const list = Array.isArray(res) ? res : (res?.list || [])
    sceneMeta.value = buildSceneMeta(list, SCENE_FALLBACK_META)
  } catch {
    sceneMeta.value = { ...SCENE_FALLBACK_META }
  }
}

const sceneLabel = (row) => sceneMeta.value[row.scene] || sceneMeta.value[row.type] || row.title || '其他'

const toPercent = (value) => `${Math.round(Number(value) || 0)}%`

const fetchData = async () => {
  loading.value = true
  try {
    const [statsRes, unreadRes] = await Promise.all([
      getMessageCenterStatistics().catch((err) => {
        ElMessage.error(err?.message || '消息统计加载失败')
        return null
      }),
      // 右侧未读用户列表：仅取患者身份的未读投递记录
      // pageSize 取接口上限 200，一次拉全；超出部分后端不返回
      getMessageCenterRecords({ isRead: 0, userType: 'PATIENT', page: 1, pageSize: 200 }).catch(() => null)
    ])
    statistics.value = statsRes || {}
    unreadRecords.value = unreadRes?.list || []
  } finally {
    loading.value = false
  }
}

// 顶部指标卡：全部取自 getMessageCenterStatistics
const stats = computed(() => [
  { label: '总发送量', value: Number(statistics.value.total) || 0, tone: '#1f2937' },
  { label: '发送成功', value: Number(statistics.value.success) || 0, tone: '#16a34a' },
  { label: '未读消息', value: Number(statistics.value.unread) || 0, tone: '#dc2626' },
  { label: '发送成功率', value: toPercent(statistics.value.successRate), tone: '#2563eb' }
])

// 按消息场景统计：scenes 以场景码为 key，每项含 total/unread/success，未读占比前端计算
const sceneStats = computed(() => {
  const scenes = statistics.value.scenes
  if (!scenes || typeof scenes !== 'object') return []
  return Object.entries(scenes).map(([scene, item]) => {
    const sent = Number(item?.total) || 0
    const unread = Number(item?.unread) || 0
    return {
      scene: sceneMeta.value[scene] || scene,
      sent,
      unread,
      rate: sent ? `${Math.round((unread / sent) * 100)}%` : '0%'
    }
  })
})

// 右侧未读用户列表：getMessageCenterRecords(isRead=0, userType=PATIENT)，全部展示、区域内滚动
const unreadUsers = computed(() =>
  unreadRecords.value.map((row) => ({
    id: row.id,
    name: row.userName || `${row.userType || ''} ${String(row.userId).slice(-4)}`,
    scene: sceneLabel(row)
  }))
)

onMounted(() => {
  fetchSceneMeta()
  fetchData()
})
</script>

<template>
  <div v-loading="loading">
    <!-- 顶部统计卡片 -->
    <div class="stats-grid">
      <div v-for="item in stats" :key="item.label" class="panel stat-card">
        <div class="stat-label">{{ item.label }}</div>
        <div class="stat-value" :style="{ color: item.tone }">{{ item.value }}</div>
      </div>
    </div>

    <!-- 六四分布局 左：场景统计表格  右：未读用户（与左侧等高，列表区内滚动） -->
    <div class="content-grid">
      <div class="panel scene-card">
        <h3 class="card-title">按消息场景统计</h3>
        <el-table :data="sceneStats" stripe>
          <el-table-column label="消息场景" prop="scene" min-width="180" />
          <el-table-column label="发送量" prop="sent" width="110" align="center" />
          <el-table-column label="未读" width="100" align="center">
            <template #default="{ row }">
              <span :class="{ danger: row.unread > 0 }">{{ row.unread }}</span>
            </template>
          </el-table-column>
          <el-table-column label="未读占比" prop="rate" width="120" align="center" />
          <template #empty>
            <el-empty description="暂无统计数据" :image-size="80" />
          </template>
        </el-table>
      </div>

      <div class="risk-col">
        <div class="panel risk-card">
          <h3 class="card-title">未读用户</h3>
          <div v-if="unreadUsers.length" class="risk-list">
            <div v-for="user in unreadUsers" :key="user.id" class="risk-item">
              <el-avatar :size="40" class="risk-avatar">
                <el-icon>
                  <UserFilled />
                </el-icon>
              </el-avatar>
              <div class="risk-meta">
                <div class="risk-name">{{ user.name }}</div>
                <div class="risk-scene">{{ user.scene }}</div>
              </div>
              <el-tag type="danger" effect="light" round size="small">未读</el-tag>
            </div>
          </div>
          <el-empty v-else description="暂无未读用户" :image-size="80" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
}

.stat-card {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stat-label {
  font-size: 14px;
  color: #6b7280;
}

.stat-value {
  font-size: 25px;
  font-weight: 700;
}

.content-grid {
  margin-top: 20px;
  /* 六四分：左列在文档流内决定整行高度；右列是正常 flex 项只参与宽度分配，
     其内部卡片绝对定位填满，因此右列长列表不会反向撑高整行 */
  display: flex;
  gap: 16px;
  align-items: stretch;
}

.risk-col {
  flex: 4;
  min-width: 0;
  /* 无流内内容（卡片绝对定位），自身被 stretch 到由左列决定的行高 */
  position: relative;
}

.card-title {
  margin: 0 0 16px;
  font-size: 16px;
  font-weight: 700;
}

.scene-card,
.risk-card {
  padding: 22px;
  margin-bottom: 0;
}

/* 左卡片直接作为 flex 项，占 6 份宽度并决定整行高度 */
.scene-card {
  flex: 6;
  min-width: 0;
}

/* 右侧卡片绝对定位填满 risk-col（与左卡片等高），标题固定、列表区域内纵向滚动 */
.risk-card {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.danger {
  color: #dc2626;
  font-weight: 600;
}

.risk-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 6px;
}

.risk-list::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.risk-list::-webkit-scrollbar-track {
  background: transparent;
  border-radius: 3px;
}

.risk-list::-webkit-scrollbar-thumb {
  background: #d8dee8;
  border-radius: 3px;
}

.risk-list::-webkit-scrollbar-thumb:hover {
  background: #b6bcc8;
}

.risk-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid #f1f3f7;
  border-radius: 12px;
}

.risk-avatar {
  background: #f5f7fa;
  color: #909399;
  flex-shrink: 0;
}

.risk-avatar :deep(.el-icon) {
  font-size: 22px;
}

.risk-meta {
  flex: 1;
  min-width: 0;
}

.risk-name {
  font-size: 14px;
  font-weight: 600;
}

.risk-scene {
  margin-top: 2px;
  font-size: 12px;
  color: #9ca3af;
}

:deep(.el-table) {
  --el-table-header-bg-color: #f8fafc;
  --el-table-header-text-color: #374151;
  --el-table-border-color: #f1f3f7;
}

:deep(.el-table th.el-table__cell) {
  font-weight: 600;
}

@media (max-width: 900px) {
  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .content-grid {
    flex-direction: column;
  }

  /* 折叠为单列后右列退出绝对定位，卡片恢复自然高度、列表不再限高滚动 */
  .risk-col {
    position: static;
  }

  .risk-card {
    position: static;
    overflow: visible;
  }

  .risk-list {
    flex: none;
    overflow-y: visible;
  }
}

@media (max-width: 768px) {
  .stats-grid {
    grid-template-columns: 1fr;
  }
}
</style>
