<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { View, User, Calendar } from '@element-plus/icons-vue'
import {
  getStaffPage,
  getStaffCaregiverAreas,
  getStaffWorkloadById,
  updateStaffStatusById
  
} from '../../api/index.js'
import {
  
  resolveFileUrl
} from '../../utils/index.js'
import ServiceRecords from './components/ServiceRecords.vue'
import EscortBookingTab from './components/EscortBookingTab.vue'
import EscortOrderTab from './components/EscortOrderTab.vue'

const router = useRouter()

const STATUS_ENABLED = 1
const STATUS_DISABLED = 0
const STATUS_TEXT = { [STATUS_ENABLED]: '启用', [STATUS_DISABLED]: '停用' }

// 顶部页签
const activeTab = ref('staff')
const tabs = [
  { name: 'staff', label: '驻点人员' },
  { name: 'records', label: '服务记录' },
  { name: 'booking', label: '陪诊预约' },
  { name: 'orders', label: '陪诊订单' }
]

// 筛选
const keyword = ref('')
const filterStation = ref('')
const filterStatus = ref('')

// 服务端分页与列表（固定查询陪诊师/驻点人员）
const loading = ref(false)
const tableData = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
// 每位驻点的负载：id -> { userCount, conversationCount, latestCommunicationAt }
const workloadMap = ref({})
const statusLoadingId = ref('')

// 所属驻点下拉：GET /staff/caregiver-areas，返回去重后的负责区域名称数组
const stationOptions = ref([])
const fetchStationOptions = async () => {
  try {
    const list = await getStaffCaregiverAreas()
    stationOptions.value = Array.isArray(list)
      ? [...new Set(list.filter((name) => name !== null && name !== undefined && name !== ''))]
      : []
  } catch {
    stationOptions.value = []
  }
}

const buildQuery = () => {
  const params = { personType: 'CAREGIVER', page: page.value, pageSize: pageSize.value }
  const word = keyword.value.trim()
  if (word) params.keyword = word
  // el-select 点清除叉时模型值变为 undefined，Number(undefined) 会产生 NaN，这里只接受 0/1
  if (filterStatus.value === 0 || filterStatus.value === 1) params.status = Number(filterStatus.value)
  return params
}

const formatTime = (value) => (value ? String(value).replace('T', ' ').slice(0, 16) : '-')

const fetchWorkloads = async (list) => {
  const entries = await Promise.all(
    list.map(async (row) => {
      try {
        const data = await getStaffWorkloadById(String(row.id))
        return [String(row.id), data || {}]
      } catch {
        return [String(row.id), {}]
      }
    })
  )
  workloadMap.value = Object.fromEntries(entries)
}

const fetchList = async () => {
  loading.value = true
  try {
    const res = await getStaffPage(buildQuery())
    const list = res?.list || []
    tableData.value = list
    total.value = Number(res?.total) || 0
    fetchWorkloads(list)
  } catch {
    tableData.value = []
    total.value = 0
    workloadMap.value = {}
  } finally {
    loading.value = false
  }
}

const toEscortBookingTab = (row) => {
  console.log(row)
  detailVisible.value = false
  activeTab.value = 'booking'
}
const handleSearch = () => { page.value = 1; fetchList() }
const handleReset = () => {
  keyword.value = ''
  filterStation.value = ''
  filterStatus.value = ''
  page.value = 1
  fetchList()
}
const handlePageChange = (p) => { page.value = p; fetchList() }
const handleSizeChange = (size) => { pageSize.value = size; page.value = 1; fetchList() }

// 所属驻点为客户端筛选（levelOrArea 非接口查询参数）
const filteredData = computed(() =>
  filterStation.value ? tableData.value.filter((row) => row.levelOrArea === filterStation.value) : tableData.value
)
const workloadOf = (row) => workloadMap.value[String(row.id)] || {}

// switch 启停：停用/启用均二次确认，文案与产品要求严格一致
const onStatusChange = async (row) => {
  const next = Number(row.status) === STATUS_ENABLED ? STATUS_DISABLED : STATUS_ENABLED
  const load = workloadOf(row)
  try {
    if (next === STATUS_DISABLED) {
      await ElMessageBox.confirm(
        `停用后 ${row.name} 将无法登录和接收新预约，其负责的 ${load.userCount ?? 0} 位用户需要交接。`,
        '确认停用驻点人员？',
        { type: 'warning', confirmButtonText: '确认停用', cancelButtonText: '取消' }
      )
    } else {
      await ElMessageBox.confirm(
        '启用后该驻点人员可恢复登录、接收预约和服务权限。',
        '确认启用驻点人员？',
        { type: 'info', confirmButtonText: '确认启用', cancelButtonText: '取消' }
      )
    }
  } catch {
    return
  }
  statusLoadingId.value = String(row.id)
  try {
    await updateStaffStatusById(String(row.id), next)
    row.status = next
    ElMessage.success(next === STATUS_ENABLED ? '账号已启用' : '账号已停用')
  } catch (err) {
    ElMessage.error(err?.message || '状态更新失败')
  } finally {
    statusLoadingId.value = ''
  }
}

// 详情抽屉
const detailVisible = ref(false)
const detailRow = ref({})
const openDetail = (row) => {
  detailRow.value = row
  detailVisible.value = true
}
const detailWorkload = computed(() => workloadOf(detailRow.value) || {})

// 服务用户：跳转用户管理仓
const goUserManagement = async (row) => {
  console.log(row)
  const id = row.id
  router.push({
    path: '/userManagement',
    query: { id: id }
  })
}

onMounted(() => {
  fetchList()
  fetchStationOptions()
})
</script>
<template>
  <div class="station-page">
    <div class="page-header">
      <h1>驻点管理</h1>
      <p>查看驻点人员、服务记录、陪诊预约与陪诊订单。预约由驻点人员在手机端与用户确认，管理员可协助调整。</p>
    </div>

    <el-tabs v-model="activeTab" class="station-tabs">
      <el-tab-pane v-for="tab in tabs" :key="tab.name" :label="tab.label" :name="tab.name" />
    </el-tabs>

    <template v-if="activeTab === 'staff'">
      <!-- 筛选条件 -->
      <div class="panel filter-card">
        <div class="filter-row">
          <div>
            <el-input v-model="keyword" class="search-input" size="" clearable placeholder="搜索驻点人员、驻点或手机号"
              @keyup.enter="handleSearch" @clear="handleSearch">
              <template #prefix>
                <el-icon>
                  <Search />
                </el-icon>
              </template>
            </el-input>
            <el-select v-model="filterStation" class="filter-select" size="" clearable placeholder="全部驻点">
              <el-option v-for="station in stationOptions" :key="station" :label="station" :value="station" />
            </el-select>
            <el-select v-model="filterStatus" class="filter-select" size="" clearable placeholder="全部状态">
              <el-option label="启用" :value="1" />
              <el-option label="停用" :value="0" />
            </el-select>
          </div>
          <div>
            <el-button type="primary" size="" @click="handleSearch">查询</el-button>
            <el-button size="" @click="handleReset">重置</el-button>
          </div>
        </div>
      </div>

      <!-- 驻点人员列表 -->
      <div class="panel table-card">
        <el-table v-loading="loading" :data="filteredData" stripe>
          <el-table-column label="姓名" min-width="150">
            <template #default="{ row }">
              <div class="name-cell">
                <el-avatar :size="35" :src="resolveFileUrl(row.avatar)">
                  <el-icon>
                    <User />
                  </el-icon>
                </el-avatar>
                <span class="name-text">{{ row.name }}11</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="所属驻点" min-width="140">
            <template #default="{ row }">
              <el-tag v-if="row.levelOrArea" type="warning" effect="plain" round size="small">{{ row.levelOrArea
              }}</el-tag>
              <span v-else class="text-muted">-</span>
            </template>
          </el-table-column>
          <el-table-column prop="phone" label="手机号" min-width="130" />
          <el-table-column label="当前服务用户数" min-width="140" align="center">
            <template #default="{ row }">
              <span class="link-text">{{ workloadOf(row).userCount ?? 0 }}</span>
            </template>
          </el-table-column>
          <el-table-column label="最近服务时间" min-width="170">
            <template #default="{ row }">{{ formatTime(workloadOf(row).latestCommunicationAt) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="100" align="center">
            <template #default="{ row }">
              <span class="status-cell" :class="Number(row.status) === 1 ? 'is-on' : 'is-off'">
                <i class="status-dot"></i>{{ Number(row.status) === 1 ? '启用' : '停用' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="300" fixed="right">
            <template #default="{ row }">
              <el-button type="primary" link :icon="View" @click="openDetail(row)">详情</el-button>
              <el-button type="primary" link :icon="User" @click="goUserManagement(row)">服务用户</el-button>
              <el-button type="primary" link :icon="Calendar" @click="toEscortBookingTab(row)">陪诊预约</el-button>
              <el-switch v-can="'staff:status'" class="ml-10" :model-value="Number(row.status) === 1"
                :loading="statusLoadingId === String(row.id)" @change="onStatusChange(row)" />
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="暂无符合条件的驻点人员" :image-size="90" />
          </template>
        </el-table>

        <el-pagination class="list-pager" background :current-page="page" :page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]" :total="total" layout="total, prev, pager, next, sizes"
          @current-change="handlePageChange" @size-change="handleSizeChange" />
      </div>
    </template>

    <!-- 服务记录：独立组件 -->
    <ServiceRecords v-else-if="activeTab === 'records'" />

    <!-- 陪诊预约：独立组件 -->
    <EscortBookingTab v-else-if="activeTab === 'booking'" />

    <!-- 陪诊订单：独立组件 -->
    <EscortOrderTab v-else-if="activeTab === 'orders'" />

    <!-- 其余页签暂无独立接口，先展示空态 -->
    <div v-else class="panel empty-card">
      <el-empty :description="`「${tabs.find((t) => t.name === activeTab)?.label}」模块待接入`" :image-size="100" />
    </div>
    <!-- 驻点详情抽屉 -->
    <el-drawer v-model="detailVisible" size="46%" class="station-drawer" :with-header="false">
      <div class="drawer-wrap">
        <div class="drawer-heading">
          <h2>驻点详情 · {{ detailRow.name }}</h2>
          <p>驻点归属、服务负载和近期记录</p>
        </div>


        <div class="detail-panel">
          <div class="info-wrap">
            <div class="info-row">
              <div class="info-item">
                <div class="info-label">所属驻点</div>
                <div class="info-value">{{ detailRow.levelOrArea || '-' }}</div>
              </div>
              <div class="info-item">
                <div class="info-label">手机号</div>
                <div class="info-value">{{ detailRow.phone || '-' }}</div>
              </div>
            </div>
            <div class="info-row">
              <div class="info-item">
                <div class="info-label">当前服务用户</div>
                <div class="info-value">
                  <span class="link-text">{{ detailWorkload.userCount ?? 0 }} 人</span>
                </div>
              </div>
              <div class="info-item">
                <div class="info-label">账号状态</div>
                <div class="info-value">{{ detailRow.status === 1 ? '启用' : '禁用' }}</div>
              </div>
            </div>
            <div class="info-row">
              <div class="info-item">
                <div class="info-label">最近服务</div>
                <div class="info-value sub-text">{{ formatTime(detailWorkload.latestCommunicationAt) || '-' }}</div>
              </div>
              <div class="info-item">
                <div class="info-label">预约来源</div>
                <div class="info-value sub-text">{{ detailWorkload.source || '-' }}</div>
              </div>
            </div>
          </div>
        </div>

        <el-alert class="drawer-tip mini-alert" type="primary" :closable="false"
          title="陪诊/上门预约由驻点人员在小程序端与用户确认。管理员修改预约时间或状态后，会同步通知驻点人员和用户。" />

        <div class="drawer-footer">
          <el-button type="primary" size="" :icon="User" @click="goUserManagement(detailRow)">查看服务用户</el-button>
          <el-button type="primary" size="" :icon="User" @click="toEscortBookingTab(row)">查看陪诊预约</el-button>
          <el-button v-can="'staff:status'" size="" :type="Number(detailRow.status) === 1 ? 'danger' : 'primary'"
            :loading="statusLoadingId === String(detailRow.id)" @click="onStatusChange(detailRow)">
            {{ Number(detailRow.status) === 1 ? '停用账号' : '启用账号' }}
          </el-button>
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.station-page {
  --el-color-primary: #2563eb;
  color: #1f2937;
}


.page-header p {
  margin: 8px 0 0;
  font-size: 13px;
  color: #9ca3af;
}

.station-tabs {
  margin-top: 18px;
}



.filter-card {
  margin-top: 8px;
  padding: 20px 22px;
}

.filter-row {
  display: flex;
  align-items: center;
  gap: 16px;
}

.search-input {
  width: 250px;
  max-width: 100%;
}

.filter-select {
  width: 150px;
}

.table-card {
  margin-top: 18px;
  padding: 22px;
}

.name-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}



.link-text {
  color: #2563eb;
  font-weight: 600;
}

.text-muted {
  color: #94a3b8;
}

.list-pager {
  margin-top: 18px;
  justify-content: flex-end;
}

.empty-card {
  margin-top: 18px;
  padding: 40px 0;
}

:deep(.el-table) {
  --el-table-header-bg-color: #f8fafc;
  --el-table-header-text-color: #374151;
  --el-table-border-color: #f1f3f7;
}

:deep(.el-table th.el-table__cell) {
  font-weight: 600;
}

/* 详情抽屉 */
.drawer-wrap {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  /* padding: 28px 30px; */
}

.drawer-heading h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.drawer-heading p {
  margin: 8px 0 0;
  font-size: 13px;
  color: #9ca3af;
}



.drawer-tip {
  margin-top: 20px;
}

.drawer-footer {
  margin-top: auto;
  padding-top: 28px;
  display: flex;
  justify-content: flex-end;
  gap: 5px;
}

@media (max-width: 768px) {
  .filter-row {
    flex-direction: column;
    align-items: stretch;
  }

  .search-input,
  .filter-select {
    width: 100%;
    max-width: none;
  }
}

.mini-alert :deep(.el-alert__title) {
  font-size: 12px !important;
  font-weight: 400 !important;
}

.detail-panel {
  margin-top: 24px;
  background: #f5f6fa;
  border-radius: 5px;
}

.info-wrap {
  padding: 4px 0;
}

.info-row {
  display: flex;
}

.info-item {
  width: 50%;
  padding: 6px 14px;
}

.info-label {
  font-size: 13px;
  color: #909399;
  margin-bottom: 6px;
}

.info-value {
  font-size: 14px;
  color: #303133;
}

.sub-text {
  color: #909399;
  font-size: 13px;
}

.link-text {
  color: #1677ff;
  font-weight: 500;
  cursor: pointer;
}

.link-text:hover {
  text-decoration: underline;
}
</style>
