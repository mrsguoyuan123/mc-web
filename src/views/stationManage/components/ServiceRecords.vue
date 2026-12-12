<script setup>
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Search, CircleCheckFilled, LocationInformation, Camera } from '@element-plus/icons-vue'
import {
  getEscortServiceRecordsStats,
  getEscortServiceRecords,
  getEscortServiceRecordsById,
  getStaffPage
} from '../../../api/index.js'
import { normalizePhotoList } from '@/utils/index.js'

const loading = ref(false)
const tableData = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)

const statsData = ref({
  total: 0,
  withLocation: 0,
  withPhotos: 0,
  traceComplete: 0,
  completeRate: 0
})

const fetchStats = async () => {
  try {
    const res = await getEscortServiceRecordsStats()
    statsData.value = {
      total: Number(res?.total) || 0,
      withLocation: Number(res?.withLocation) || 0,
      withPhotos: Number(res?.withPhotos) || 0,
      traceComplete: Number(res?.traceComplete) || 0,
      completeRate: Number(res?.completeRate) || 0
    }
  } catch {
    statsData.value = {
      total: 0,
      withLocation: 0,
      withPhotos: 0,
      traceComplete: 0,
      completeRate: 0
    }
  }
}

const detailMap = ref({})
const detailLoading = ref(false)
const caregiverMap = ref({})

const keyword = ref('')
const filterStatus = ref('ALL')

const STATUS_OPTIONS = [
  { label: '全部状态', value: 'ALL' },
  { label: '待接单', value: 'WAIT_ACCEPT' },
  { label: '已确认', value: 'CONFIRMED' },
  { label: '服务中', value: 'IN_SERVICE' },
  { label: '已完成', value: 'COMPLETED' },
  { label: '未完成', value: 'INCOMPLETE' },
  { label: '已取消', value: 'CANCELLED' }
]

const STATUS_META = {
  WAIT_ACCEPT: { label: '待接单', type: 'warning' },
  CONFIRMED: { label: '已确认', type: 'primary' },
  IN_SERVICE: { label: '服务中', type: 'success' },
  COMPLETED: { label: '已完成', type: 'success' },
  INCOMPLETE: { label: '未完成', type: 'warning' },
  CANCELLED: { label: '已取消', type: 'info' }
}

const OTHER_SITUATION_TEXT = {
  NORMAL: '正常',
  EMPTY_NESTER: '空巢老人',
  MOBILITY_IMPAIRED: '行动不便',
  OTHER: '其他'
}
const TASK_STATUS_TEXT = { COMPLETED: '已完成', INCOMPLETE: '未完成' }

const formatTime = (value) => (value ? String(value).replace('T', ' ').slice(0, 16) : '-')

const fetchCaregivers = async () => {
  try {
    const res = await getStaffPage({ personType: 'CAREGIVER', page: 1, pageSize: 100 })
    const map = {}
      ; (res?.list || []).forEach((item) => {
        map[String(item.id)] = { name: item.name, levelOrArea: item.levelOrArea || '' }
      })
    caregiverMap.value = map
  } catch {
    caregiverMap.value = {}
  }
}

const fetchList = async () => {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: pageSize.value }
    const res = await getEscortServiceRecords(params)
    const list = res?.list || []
    tableData.value = list
    total.value = Number(res?.total) || 0
  } catch (err) {
    tableData.value = []
    total.value = 0
    detailMap.value = {}
  } finally {
    loading.value = false
  }
}

const detailOf = (row) => {
  if (!row) return {}
  return detailMap.value[String(row.id)] || row
}
const bookingOf = (row) => detailOf(row)?.booking || {}
const caregiverOf = (row) => {
  if (!row) return { name: '', levelOrArea: '' }
  const cached = caregiverMap.value[String(row.caregiverId)] || {}
  return { name: row.caregiverName || cached.name, levelOrArea: cached.levelOrArea || '' }
}

const hasLocation = (row) => !!detailOf(row)?.locationCheck?.checked
const isTraceComplete = (row) => !!detailOf(row)?.traceComplete

const photoItemsOf = (row) => {
  const detail = detailOf(row)
  if (!detail) return []

  const photoCheck = detail.photoCheck || {}
  return normalizePhotoList(detail).map((url) => ({
    url,
    time: photoCheck.capturedAt
  }))
}

const photosOf = (row) => photoItemsOf(row).map((item) => item.url)
const hasPhoto = (row) => photosOf(row).length > 0

const stats = computed(() => {
  return [
    { label: '服务记录总数', value: statsData.value.total, sub: '小程序提交后自动汇入' },
    { label: '定位打卡齐全', value: statsData.value.withLocation, sub: '含开始打卡与结束时间' },
    { label: '拍照留痕齐全', value: statsData.value.withPhotos, sub: '至少 1 张现场照片' },
    {
      label: '完整留痕率',
      value: statsData.value.withPhotos+'/'+statsData.value.total,
      sub: '定位 + 拍照 + 服务反馈',
      highlight: true
    }
  ]
})

const filteredData = computed(() => {
  const word = keyword.value.trim()
  if (!word) return tableData.value
  return tableData.value.filter((row) => {
    const caregiver = caregiverOf(row)
    return [
      row.patientName,
      caregiver.name,
      caregiver.levelOrArea,
      bookingOf(row).remark,
      bookingOf(row).department
    ]
      .filter(Boolean)
      .some((v) => String(v).includes(word))
  })
})

const handleStatusChange = (value) => {
  filterStatus.value = value || 'ALL'
  handleSearch()
}
const handleSearch = () => { page.value = 1; fetchList() }
const handleReset = () => {
  keyword.value = ''
  filterStatus.value = 'ALL'
  handleSearch()
}
const handlePageChange = (p) => { page.value = p; fetchList() }
const handleSizeChange = (size) => { pageSize.value = size; page.value = 1; fetchList() }

const detailVisible = ref(false)
const detailRow = ref({})
const openTrace = async (row) => {
  detailRow.value = row
  detailVisible.value = true
  photoViewerVisible.value = false
  const rowId = String(row.id)
  if (detailMap.value[rowId]) return
  detailLoading.value = true
  try {
    const detail = await getEscortServiceRecordsById(rowId)
    detailMap.value = { ...detailMap.value, [rowId]: detail || row }
  } catch {
    detailMap.value = { ...detailMap.value, [rowId]: row }
  } finally {
    detailLoading.value = false
  }
}

const currentDetail = computed(() => detailOf(detailRow.value))
const currentBooking = computed(() => currentDetail.value.booking || {})
const arriveTime = computed(() => currentDetail.value.locationCheck?.checkedAt)
const finishTime = computed(() => currentDetail.value.locationCheck?.checkOutAt)
const allPhotos = computed(() => photoItemsOf(currentDetail.value))

const photoViewerVisible = ref(false)
const photoViewerIndex = ref(0)
const photoViewerUrls = computed(() => allPhotos.value.map((item) => item.url))

const openPhoto = (index) => {
  photoViewerIndex.value = index
  photoViewerVisible.value = true
}

onMounted(() => {
  fetchCaregivers()
  fetchList()
  fetchStats()
})
</script>
<template>
  <div>
    <div class="stats-grid">
      <div v-for="item in stats" :key="item.label" class="panel stat-card" :class="{ highlight: item.highlight }">
        <div class="stat-label">{{ item.label }}</div>
        <div class="stat-value">{{ item.value }}</div>
        <div class="stat-sub">{{ item.sub }}</div>
      </div>
    </div>

    <div class="panel filter-card">
      <div class="filter-row">
        <div>
          <el-input v-model="keyword" class="search-input" clearable placeholder="搜索用户、驻点、驻点人员或服务内容"
            @keyup.enter="handleSearch" @clear="handleSearch">
            <template #prefix>
              <el-icon>
                <Search />
              </el-icon>
            </template>
          </el-input>
          <el-select v-model="filterStatus" class="filter-select" clearable placeholder="全部状态"
            @change="handleStatusChange" @clear="handleStatusChange('ALL')">
            <el-option v-for="item in STATUS_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </div>
        <div>
          <el-button type="primary" @click="handleSearch">查询</el-button>
        </div>
      </div>
    </div>

    <div class="panel table-card">
      <el-table v-loading="loading" :data="filteredData" stripe>
        <el-table-column label="用户" min-width="140">
          <template #default="{ row }">
            <div class="user-cell">
              <span class="user-name">{{ row.patientName || '-' }}</span>
              <span class="user-sub">{{ caregiverOf(row).name || '驻点人员' }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="驻点" min-width="100">
          <template #default="{ row }">
            <el-tag v-if="row.serviceAreaName" type="warning" effect="plain" round size="small">
              {{ row.serviceAreaName }}
            </el-tag>
            <span v-else class="text-muted">-</span>
          </template>
        </el-table-column>
        <el-table-column label="完成时间" min-width="160">
          <template #default="{ row }">
            {{ formatTime(row.checkoutAt || bookingOf(row).finishTime || row.createTime) }}
          </template>
        </el-table-column>
        <el-table-column label="服务内容" min-width="240" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.content || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="定位打卡" min-width="160">
          <template #default="{ row }">
            <div v-if="hasLocation(row)" class="checkin-cell">
              <el-icon class="ok-icon">
                <CircleCheckFilled />
              </el-icon>
              <span>已打卡</span>
              <span class="text-muted time">{{ formatTime(detailOf(row).locationCheck.checkedAt) }}</span>
            </div>
            <span v-else class="text-muted">未打卡</span>
          </template>
        </el-table-column>
        <el-table-column label="拍照留痕" min-width="200">
          <template #default="{ row }">
            <span v-if="hasPhoto(row)" class="flex-start">
              <el-image v-for="(img, idx) in photosOf(row)" :key="idx" :src="img" fit="cover"
                style="width:30px;height:30px;margin-right:4px;cursor:pointer"
                :preview-src-list="photosOf(row)"
                preview-teleported />
              <span>{{ photosOf(row).length }} 张</span>
            </span>
            <span v-else class="text-muted">无</span>
          </template>
        </el-table-column>
        <el-table-column label="留痕完整" min-width="100" align="center">
          <template #default="{ row }">
            <el-tag v-if="isTraceComplete(row)" type="success" effect="light" round size="small">完整</el-tag>
            <el-tag v-else type="info" effect="light" round size="small">不完整</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="STATUS_META[bookingOf(row).status]?.type || 'info'" effect="light" round size="small">
              {{ STATUS_META[bookingOf(row).status]?.label || bookingOf(row).status || '-' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="openTrace(row)">查看留痕</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无服务记录" :image-size="90" />
        </template>
      </el-table>

      <el-pagination class="list-pager" background :current-page="page" :page-size="pageSize"
        :page-sizes="[10, 20, 50, 100]" :total="total" layout="total, prev, pager, next, sizes"
        @current-change="handlePageChange" @size-change="handleSizeChange" />
    </div>

    <el-dialog v-model="detailVisible" width="500px" class="trace-dialog" :with-header="false">
      <div v-loading="detailLoading" class="trace-wrap">
        <div class="trace-heading">
          <h2>服务记录与留痕详情</h2>
          <p>{{ String(currentDetail.id || '') }} · 提交于 {{ formatTime(currentDetail.checkoutAt
            ||
            currentBooking.finishTime || currentDetail.createTime) }}</p>
        </div>

        <div class="trace-summary">
          <div class="summary-item">
            <span class="summary-label">用户</span>
            <span class="summary-value">{{ currentDetail.patientName || '-' }}</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">驻点 / 人员</span>
            <span class="summary-value">
              {{currentDetail.serviceAreaName || '-' }} · {{ caregiverOf(currentDetail).name ||
              '-' }}
            </span>
          </div>
          <div class="summary-item">
            <span class="summary-label">服务日期</span>
            <span class="summary-value">{{ currentBooking.serviceDate || '-' }}</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">任务状态</span>
            <el-tag type="success" effect="light" round size="small">
              {{ TASK_STATUS_TEXT[currentDetail.taskCompleted] || '未知' }}
            </el-tag>
          </div>
        </div>
        <div class="trace-block checkin-block">
          <div class="block-head">
            <span class="block-title"><el-icon>
                <LocationInformation />
              </el-icon>定位打卡留痕</span>
            <el-tag size="small" :type="hasLocation(currentDetail) ? 'primary' : 'info'">
              {{ hasLocation(currentDetail) ? '已校验' : '无定位' }}
            </el-tag>
          </div>
          <div class="checkin-times">
            <div>
              <div class="time-label">开始打卡</div>
              <div class="time-value">{{ formatTime(arriveTime) }}</div>
            </div>
            <div>
              <div class="time-label">结束打卡</div>
              <div class="time-value">{{ formatTime(finishTime) }}</div>
            </div>
          </div>
          <template v-if="currentDetail.locationCheck">
            <div class="addr-label">定位地址</div>
            <div class="addr-value">{{ currentDetail.locationCheck.address || '-' }}</div>
            <div class="addr-label">经纬度</div>
            <div class="addr-value">{{ currentDetail.locationCheck.latitude }}, {{
              currentDetail.locationCheck.longitude }}</div>
          </template>
          <div v-else class="text-muted">暂无定位打卡信息</div>
        </div>

        <div class="trace-block photo-block">
          <div class="block-head">
            <span class="block-title"><el-icon>
                <Camera />
              </el-icon>现场拍照留痕</span>
            <el-tag v-if="allPhotos.length" size="small" type="warning">{{ allPhotos.length }} 张</el-tag>
          </div>
            <div v-if="currentDetail.photoCheck?.capturedAt">
              拍照时间：{{ formatTime(currentDetail.photoCheck.capturedAt) }}
            </div>

          <div v-if="allPhotos.length" class="photo-grid">
            <div v-for="(photo, index) in allPhotos" :key="index" class="photo-item">
              <el-image
                :src="photo.url"
                fit="cover"
                class="photo-img"
                @click="openPhoto(index)"
              />
             <div class="flex-between">
               <div class="photo-name">现场照片 {{ index + 1 }}</div>
              <div class="photo-link" @click="openPhoto(index)">点击查看</div>
             </div>

            </div>
          </div>
          <div v-else class="text-muted">暂无现场照片</div>
        </div>

        <div class="feedback-grid">
          <div class="feedback-item">
            <div class="feedback-label">身体恢复情况</div>
            <div class="feedback-value">{{ currentDetail.recoveryDescription || '-' }}</div>
          </div>
          <div class="feedback-item">
            <div class="feedback-label">其他情况</div>
            <div class="feedback-value">
              {{ OTHER_SITUATION_TEXT[currentDetail.otherSituation] || currentDetail.otherSituation || '-'
              }}
            </div>
          </div>
          <div class="feedback-item full">
            <div class="feedback-label">特殊情况反馈</div>
            <div class="feedback-value">{{ currentDetail.specialFeedback || '-' }}</div>
          </div>
           <div class="feedback-item full">
            <div class="feedback-label">服务内容</div>
            <div class="feedback-value">{{ currentDetail.content || '-' }}</div>
          </div>
          <div>
            <div>服务状态：</div>
            <div>
              <el-tag
                :type="STATUS_META[currentBooking.status]?.type || 'info'"
                effect="light"
                round
                size="small"
              >
                {{ STATUS_META[currentBooking.status]?.label || currentBooking.status || '-' }}
            </el-tag>
          </div>

          </div>
        </div>

        <div class="trace-footer">
          <el-button size="" @click="detailVisible = false">关闭</el-button>
        </div>
      </div>
    </el-dialog>
    <el-image-viewer
      v-if="photoViewerVisible"
      :url-list="photoViewerUrls"
      :initial-index="photoViewerIndex"
      teleported
      @close="photoViewerVisible = false"
    />
  </div>
</template>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
}

.stat-card {
  padding: 15px;
  border: 1px solid #eef0f4;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}

.stat-value {
  font-size: 30px;
  font-weight: 700;
  color: #2563eb;
}

.stat-label {
  font-size: 15px;
  color: #1f2937;
}

.stat-sub {
  font-size: 12px;
  color: #9ca3af;
}

.filter-card {
  margin-top: 20px;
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
  width: 180px;
}

.table-card {
  margin-top: 18px;
  padding: 22px;
}

.user-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.user-name {
  font-weight: 600;
  color: #1f2937;
}

.user-sub {
  font-size: 12px;
  color: #94a3b8;
}

.text-muted {
  color: #94a3b8;
}

.checkin-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ok-icon {
  color: #16a34a;
}

.checkin-cell .time {
  width: 100%;
  font-size: 12px;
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

.trace-wrap {
  padding: 8px 4px;
}

.trace-heading h2 {
  margin: 0;
  font-size: 16px;
  font-weight: normal;
}

.trace-heading p {
  margin: 8px 0 0;
  font-size: 13px;
  color: #9ca3af;
}

.trace-summary {
  margin-top: 20px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  padding: 18px 20px;
  background: #f8fafc;
  border-radius: 12px;
}

.summary-label {
  display: block;
  font-size: 12px;
  color: #94a3b8;
  margin-bottom: 6px;
}

.summary-value {
  font-size: 13px;
  /* font-weight: 600; */
  color: #1f2937;
}

.trace-block {
  margin-top: 18px;
  padding: 18px 20px;
  border-radius: 12px;
}

.checkin-block {
  background: #f5f8ff;
  border: 1px solid #dbe7ff;
}

.photo-block {
  background: #faf7ff;
  border: 1px solid #ece4ff;
}

.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.block-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 15px;
  font-weight: 600;
  color: #1d4ed8;
}

.checkin-times {
  display: flex;
  gap: 60px;
  margin-top: 14px;
}

.time-label {
  font-size: 13px;
  color: #2563eb;
}

.time-value {
  margin-top: 4px;
  font-size: 14px;
  font-weight: 600;
}

.addr-label {
  margin-top: 12px;
  font-size: 12px;
  color: #2563eb;
}

.addr-value {
  margin-top: 4px;
  font-size: 14px;
  color: #374151;
}

.photo-grid {
  margin-top: 14px;
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
}

.photo-item {
  width: 150px;
}

.photo-img {
  width: 150px;
  height: 110px;
  border-radius: 10px;
  cursor: pointer;
}

.photo-name {
  font-size: 13px;
  color: #4b5563;
}

.photo-link {
  font-size: 13px;
  color: #2563eb;
  cursor: pointer;
}

.photo-link:hover {
  color: #1d4ed8;
}

.feedback-grid {
  margin-top: 18px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.feedback-item {
  padding: 14px 16px;
  border: 1px solid #eef0f4;
  border-radius: 12px;
}

.feedback-item.full {
  grid-column: 1 / -1;
}

.feedback-label {
  font-size: 12px;
  color: #94a3b8;
  margin-bottom: 6px;
}

.feedback-value {
  font-size: 14px;
  color: #1f2937;
  line-height: 1.6;
}

.trace-footer {
  margin-top: 24px;
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 1100px) {
  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .trace-summary {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 768px) {

  .stats-grid,
  .feedback-grid {
    grid-template-columns: 1fr;
  }

  .filter-row {
    flex-direction: column;
    align-items: stretch;
  }

  .search-input,
  .filter-select {
    width: 100%;
  }

  .feedback-item.full {
    grid-column: 1;
  }
}
.el-table .flex-start .el-image{
  border-radius: 5px;
}
</style>
