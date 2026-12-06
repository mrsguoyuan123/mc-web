<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  getMessageCenterRecords,
  getMessageCenterTemplates,
  markNotificationReadById,
  markAllNotificationsRead
} from '../../../api/index.js'
import { buildSceneMeta } from '../../../utils/index.js'

// 消息场景中文名（记录通常带 scene，type 为兼容兜底）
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
  // 历史场景，仅用于旧数据兜底展示，不进下拉
  DOCTOR_NOTE: '医生留言'
}

// 场景字典由消息模板接口（scene -> sceneName）动态聚合，本地兜底保证接口未覆盖时仍可展示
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
const SCENE_OPTIONS = [
  { value: 'SYSTEM', label: '系统通知' },
  { value: 'FOLLOWUP_REMINDER', label: '复诊提醒' },
  { value: 'MEDICATION_REMINDER', label: '用药提醒' },
  { value: 'EXERCISE_REMINDER', label: '运动训练提醒' },
  { value: 'SLEEP_REMINDER', label: '睡眠评估提醒' },
  { value: 'ESCORT_STATUS', label: '陪诊预约状态' },
  { value: 'HEALTH_ALERT', label: '健康数据异常' },
  { value: 'GROUP_MESSAGE', label: '健康管理群新消息' },
  { value: 'CS_REPLY', label: '客服回复' }
]
const SEND_STATUS_META = {
  SUCCESS: { label: '成功', type: 'success' },
  FAILED: { label: '失败', type: 'danger' },
  PENDING: { label: '待发送', type: 'warning' }
}
const CHANNEL_META = {
  IN_APP: '站内信',
  BADGE: '消息Tab红点',
  HOME_CARD: '首页小卡片'
}

// 场景 → 小程序端跳转目标（管理端仅展示跳转去向，无对应后台路由）
const SCENE_JUMP_META = {
  CHAT_MENTION: '进入健康管理群',
  EXERCISE_REMINDER: '进入健康管理中心',
  MEDICATION_REMINDER: '进入用药提醒',
  GROUP_MESSAGE: '进入健康管理群',
  ESCORT_STATUS: '进入陪诊服务',
  FOLLOWUP_REMINDER: '查看复诊计划',
  HEALTH_ALERT: '进入健康管理中心',
  SYSTEM: '查看系统通知',
  SLEEP_REMINDER: '进入睡眠评估',
  CS_REPLY: '进入客服对话'
}

const sceneOf = (row) => sceneMeta.value[row.scene] || sceneMeta.value[row.type] || row.title || '-'
const sendStatusOf = (row) => row.sendStatus || 'SUCCESS'
const jumpText = (row) => {
  const jumpKey = row?.scene || row?.type
  if (jumpKey && SCENE_JUMP_META[jumpKey]) return SCENE_JUMP_META[jumpKey]
  if (row?.jump) return row.jump
  return '-'
}
// 解析 channelsJson（JSON 字符串数组）走本地字典，返回渠道文案数组供 el-tag 渲染
const channelList = (row) => {
  if (!row?.channelsJson) return []
  try {
    const codes = JSON.parse(row.channelsJson)
    if (!Array.isArray(codes) || !codes.length) return []
    return codes.map((code) => CHANNEL_META[code] || code)
  } catch {
    return [row.channelsJson]
  }
}

const loading = ref(false)
const tableData = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)

const keyword = ref('')
const filterScene = ref('')
const filterStatus = ref('')
const filterRead = ref('')

const buildQuery = () => {
  const params = { page: page.value, pageSize: pageSize.value }
  const word = keyword.value.trim()
  if (word) params.keyword = word
  if (filterScene.value) params.scene = filterScene.value
  if (filterStatus.value) params.sendStatus = filterStatus.value
  // el-select 点清除叉时模型值变为 undefined，Number(undefined) 会产生 NaN，这里只接受 0/1
  if (filterRead.value === 0 || filterRead.value === 1) params.isRead = Number(filterRead.value)
  return params
}

const formatTime = (value) => (value ? String(value).replace('T', ' ').slice(0, 16) : '-')

const fetchList = async () => {
  loading.value = true
  try {
    const res = await getMessageCenterRecords(buildQuery())
    tableData.value = res?.list || []
    total.value = Number(res?.total) || 0
  } catch (err) {
    tableData.value = []
    total.value = 0
    ElMessage.error(err?.message || '发送记录加载失败')
  } finally {
    loading.value = false
  }
}

const handleSearch = () => { page.value = 1; fetchList() }
const handleReset = () => {
  keyword.value = ''
  filterScene.value = ''
  filterStatus.value = ''
  filterRead.value = ''
  page.value = 1
  fetchList()
}
const handlePageChange = (p) => { page.value = p; fetchList() }
const handleSizeChange = (size) => { pageSize.value = size; page.value = 1; fetchList() }

const markRead = async (row) => {
  if (Number(row.isRead) === 1) return
  try {
    await markNotificationReadById(String(row.id))
    row.isRead = 1
    ElMessage.success('已标记为已读')
  } catch (err) {
    ElMessage.error(err?.message || '操作失败')
  }
}

const markAllRead = async () => {
  try {
    await ElMessageBox.confirm('确认将当前账号全部通知标记为已读？', '全部已读', {
      confirmButtonText: '确认',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await markAllNotificationsRead()
    ElMessage.success('已全部标记为已读')
    fetchList()
  } catch (err) {
    ElMessage.error(err?.message || '操作失败')
  }
}

onMounted(() => {
  fetchSceneMeta()
  fetchList()
})
</script>
<template>
  <div>
    <div class="panel filter-card">
      <div class="filter-row">
        <div>
          <el-input v-model="keyword" class="search-input" size="" clearable placeholder="搜索用户、模板、场景或渠道">
            <template #prefix><el-icon>
                <Search />
              </el-icon></template>
          </el-input>
          <!-- <el-select v-model="filterScene" class="filter-select" size="" clearable placeholder="全部消息场景"
            @change="handleSearch">
            <el-option v-for="item in SCENE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select> -->
          <el-select v-model="filterStatus" class="filter-select" size="" clearable placeholder="全部发送状态"
            @change="handleSearch">
            <el-option v-for="(meta, key) in SEND_STATUS_META" :key="key" :label="meta.label" :value="key" />
          </el-select>
          <el-select v-model="filterRead" class="filter-select" size="" clearable placeholder="全部阅读状态"
            @change="handleSearch">
            <el-option label="未读" :value="0" />
            <el-option label="已读" :value="1" />
          </el-select>
        </div>
        <div>
          <el-button type="primary" size="" @click="handleSearch">查询</el-button>
          <el-button size="" @click="handleReset">重置</el-button>
          <el-button size="" @click="markAllRead">全部已读</el-button>
        </div>
      </div>
    </div>

    <div class="panel table-card">
      <el-table v-loading="loading" :data="tableData" stripe>
        <el-table-column label="消息编号" width="200">
          <template #default="{ row }">{{ row.id || '-' }}</template>
        </el-table-column>
        <el-table-column label="用户" min-width="80">
          <template #default="{ row }">{{ row.userName || `${row.userType} · ${String(row.userId).slice(-4)}`
            }}</template>
        </el-table-column>
        <el-table-column label="消息场景" min-width="150">
          <template #default="{ row }">{{ sceneOf(row) }}</template>
        </el-table-column>
        <el-table-column label="模板" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">111{{ row.templateName || row.title || '-' }}</template>
        </el-table-column>
        <el-table-column label="推送渠道" min-width="140">
          <template #default="{ row }">
            <template v-if="channelList(row).length">
              <div class="tag-wrapper">
                <el-tag v-for="channel in channelList(row)" :key="channel"  type="primary"
                  effect="plain" round>
                  {{ channel }}
                </el-tag>
              </div>
            </template>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="发送时间" min-width="150">
          <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="发送方式" width="90" align="center">
          <template #default>系统自动</template>
        </el-table-column>
        <el-table-column label="发送状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="SEND_STATUS_META[sendStatusOf(row)]?.type || 'success'" effect="light" round size="small">
              {{ SEND_STATUS_META[sendStatusOf(row)]?.label || '成功' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="阅读状态" width="100" align="center">
          <template #default="{ row }">
            <el-button link :type="Number(row.isRead) === 1 ? 'info' : 'danger'" @click="markRead(row)">
              <el-icon style="margin-right:4px">
                <ChatDotRound v-if="Number(row.isRead) === 1" />
                <Bell v-else />
              </el-icon>
              {{ Number(row.isRead) === 1 ? '已读' : '未读' }}
            </el-button>
          </template>
        </el-table-column>
        <el-table-column label="跳转" min-width="130" show-overflow-tooltip>
          <template #default="{ row }">{{ jumpText(row) }}</template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无发送记录" :image-size="90" />
        </template>
      </el-table>

      <el-pagination class="list-pager" background :current-page="page" :page-size="pageSize"
        :page-sizes="[10, 20, 50, 100]" :total="total" layout="total, prev, pager, next, sizes"
        @current-change="handlePageChange" @size-change="handleSizeChange" />
    </div>
  </div>
</template>

<style scoped>
.filter-card {
  margin-top: 16px;
  padding: 18px 22px;
}

.filter-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.search-input {
  width: 250px;
  max-width: 100%;
}

.filter-select {
  width: 170px;
}

.table-card {
  margin-top: 18px;
  padding: 22px;
}

.list-pager {
  margin-top: 18px;
  justify-content: flex-end;
}



:deep(.el-table) {
  --el-table-header-bg-color: #f8fafc;
  --el-table-header-text-color: #374151;
  --el-table-border-color: #f1f3f7;
}

:deep(.el-table th.el-table__cell) {
  font-weight: 600;
}

@media (max-width: 768px) {
  .filter-row {
    flex-direction: column;
    align-items: stretch;
  }

  .search-input,
  .filter-select {
    width: 100%;
  }
}
</style>
