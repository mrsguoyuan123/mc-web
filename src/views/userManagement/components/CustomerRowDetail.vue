<script setup>
import { computed, ref, watch } from 'vue'
import {
  WarningFilled,
  Bell,
  ChatRound,
  ChatDotRound,
  Connection,
  Folder,
  Edit,
  ArrowRight,
  UserFilled,
  Service,
  View,
  Phone,
  Location
} from '@element-plus/icons-vue'
import {
  getRiskAlertPage,
  getPatientCommunicationsById,
  getPatientServiceRelationsById,
  getEscortQuotaRecordsById
} from '../../../api/index.js'
import {
  HEALTH_STATUS_TAG_TYPE,
  displayText,
  formatTime,
  toPage,
  healthStatusText,
  normalizeHealthStatus
} from '../../../utils/index.js'

const props = defineProps({
  record: { type: Object, default: () => ({}) }
})

const emit = defineEmits([
  'view-detail',
  'edit-doctor',
  'group-manage',
  'service-relation',
  'view-communications',
  'attachment-manage',
  'edit-quota',
  'change-log',
  'openCallRecord',
  'openEscortServiceRecord'
])

// 加载状态
const loading = ref({
  risk: false,
  metric: false,
  service: false,
  communication: false,
  callRecord: false,
  escortService: false
})

const riskAlerts = ref([])
const communications = ref([])
const serviceRelations = ref({ current: null, logs: [] })
const quotaLogs = ref([])

// ===== 【标记：无对应接口】电话回访 / 通话台账
const callRecordList = ref([])
const callRecordUnSupport = true

// ===== 【标记：无对应接口】陪诊、上门服务记录
const escortServiceList = ref([])
const escortServiceUnSupport = true

const patient = computed(() => props.record || {})
const patientId = computed(() => (patient.value.id ? String(patient.value.id) : ''))

// 取值兜底：存在字段，null/undefined/空 输出 "-"
const pickText = (...values) => {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== '') return String(value)
  }
  return '-'
}

const pickMetric = (...keys) => {
  for (const key of keys) {
    const value = patient.value[key]
    if (value !== undefined && value !== null && value !== '') return String(value)
  }
  return '-'
}

const healthTagType = computed(
  () => HEALTH_STATUS_TAG_TYPE[normalizeHealthStatus(patient.value.healthStatus)] || 'info'
)

const baseInfo = computed(() => [
  { key: 'age', label: '年龄', value: displayText(patient.value.age) },
  { key: 'phone', label: '电话', value: displayText(patient.value.phone) },
  { key: 'region', label: '区域', value: displayText(patient.value.region) },
  { key: 'hospital', label: '医院', value: pickText(patient.value.hospitalName, patient.value.hospital) },
  { key: 'department', label: '科室', value: pickText(patient.value.departmentName, patient.value.dept) },
  { key: 'disease', label: '疾病诊断', value: displayText(patient.value.diseaseIntro) },
  { key: 'health', label: '健康状态' },
  { key: 'insurance', label: '保险ID', value: displayText(patient.value.insuranceId) }
])

const metricList = computed(() => [
  { label: '体重', value: pickMetric('weightKg', 'weight') },
  { label: '血压', value: pickMetric('bloodPressure', 'bp') },
  { label: '血糖', value: pickMetric('bloodGlucose', 'glucose') },
  { label: '用药', value: pickMetric('medication', 'medicine') },
  { label: '睡眠 PSQI', value: pickMetric('sleepPsqi', 'psqi') },
  { label: '运动状态', value: pickMetric('exercise', 'sport') }
])

const latestRisk = computed(() => riskAlerts.value[0] || null)
const riskDescription = computed(() =>
  latestRisk.value ? latestRisk.value.content || latestRisk.value.title || '暂无风险描述' : '暂无待处理异常'
)

const currentRelation = computed(() => serviceRelations.value.current || {})
const doctorName = computed(() =>
  pickText(
    currentRelation.value.doctorName,
    currentRelation.value.attendingDoctorName,
    patient.value.attendingDoctorName,
    patient.value.doctorName
  )
)
const csName = computed(() =>
  pickText(currentRelation.value.csName, patient.value.csName, patient.value.serviceCsName)
)
const caregiverName = computed(() =>
  pickText(currentRelation.value.caregiverName, currentRelation.value.stationName, patient.value.caregiverName)
)
const remainingQuota = computed(() => {
  const quota = patient.value.escortQuota ?? currentRelation.value.escortQuota
  return Number.isFinite(Number(quota)) ? Number(quota) : 0
})
const changeLogCount = computed(() => serviceRelations.value.logs?.length ?? 0)

const latestCommunication = computed(() => communications.value[0] || null)
const unreadCount = computed(() => {
  const count = latestCommunication.value?.unreadCount ?? patient.value.unreadCount ?? 0
  return Number(count) || 0
})

// 电话回访卡片：无接口时展示标记
const latestCallRecord = computed(() => {
  if (callRecordUnSupport) return null
  return callRecordList.value[0] || null
})

// 陪诊服务卡片：无接口时展示标记
const latestEscortService = computed(() => {
  if (escortServiceUnSupport) return null
  return escortServiceList.value[0] || null
})

const resetAll = () => {
  riskAlerts.value = []
  communications.value = []
  serviceRelations.value = { current: null, logs: [] }
  quotaLogs.value = []
  callRecordList.value = []
  escortServiceList.value = []
  loading.value = {
    risk: false,
    metric: false,
    service: false,
    communication: false,
    callRecord: false,
    escortService: false
  }
}

const loadDetail = async () => {
  if (!patientId.value) {
    resetAll()
    return
  }
  loading.value = {
    risk: true,
    metric: true,
    service: true,
    communication: true,
    callRecord: false,
    escortService: false
  }
  const [riskRes, commRes, relationRes, quotaRes] = await Promise.allSettled([
    getRiskAlertPage({ status: 'PENDING', page: 1, pageSize: 20 }),
    getPatientCommunicationsById(patientId.value, { page: 1, pageSize: 5 }),
    getPatientServiceRelationsById(patientId.value),
    getEscortQuotaRecordsById(patientId.value, { page: 1, pageSize: 20 })
  ])
  riskAlerts.value =
    riskRes.status === 'fulfilled'
      ? toPage(riskRes.value).list.filter((item) => String(item.patientId) === patientId.value)
      : []
  communications.value = commRes.status === 'fulfilled' ? toPage(commRes.value).list : []
  serviceRelations.value =
    relationRes.status === 'fulfilled'
      ? { current: relationRes.value?.current ?? null, logs: relationRes.value?.logs ?? [] }
      : { current: null, logs: [] }
  quotaLogs.value = quotaRes.status === 'fulfilled' ? toPage(quotaRes.value).list : []

  loading.value = {
    risk: false,
    metric: false,
    service: false,
    communication: false,
    callRecord: false,
    escortService: false
  }
}

watch(patientId, loadDetail, { immediate: true })

const onEditQuota = () => emit('edit-quota', patient.value)
const onChangeLog = () =>
  emit('change-log', { record: patient.value, logs: serviceRelations.value.logs, quotaLogs: quotaLogs.value })
const onOpenCallRecord = () => emit('openCallRecord', patient.value)
const onOpenEscortServiceRecord = () => emit('openEscortServiceRecord', patient.value)

const footerActions = [
  { key: 'view-detail', label: '查看详情', icon: View },
  { key: 'edit-doctor', label: '修改绑定主治医生', icon: Edit },
  { key: 'group-manage', label: '健康管理群管理', icon: ChatDotRound },
  { key: 'service-relation', label: '服务关系', icon: Connection },
  { key: 'view-communications', label: '查看沟通记录', icon: ChatRound },
  { key: 'attachment-manage', label: '附件管理', icon: Folder }
]
const onFooter = (action) => emit(action.key, patient.value)
</script>

<template>
  <div class="customer-row-detail">
    <section class="detail-card">
      <h3 class="section-title">
        <el-icon>
          <UserFilled />
        </el-icon>
        基础信息
      </h3>
      <el-row :gutter="10" class="base-grid">
        <el-col v-for="item in baseInfo" :key="item.key" :span="6">
          <div class="info-item">
            <span class="info-label">{{ item.label }}</span>
            <template v-if="item.key === 'health'">
              <el-tag :type="healthTagType" effect="light" size="small">
                {{ healthStatusText(patient.healthStatus) }}
              </el-tag>
            </template>
            <span v-else class="info-value">{{ item.value }}</span>
          </div>
        </el-col>
      </el-row>
    </section>

    <section class="detail-card service-card" v-loading="loading.service || loading.communication">
      <el-row :gutter="16">
        <el-col :span="12">
          <div class="chat-panel">
            <h3 class="section-title">
              <el-icon>
                <Service />
              </el-icon>
              服务与沟通概况
            </h3>
            <ul class="service-list">
              <li>
                <span class="info-label">主治医生</span>
                <span class="info-value">{{ doctorName }}</span>
              </li>
              <li>
                <span class="info-label">服务客服</span>
                <span class="info-value">{{ csName }}</span>
              </li>
              <li>
                <span class="info-label">服务陪诊师</span>
                <span class="info-value">{{ caregiverName }}</span>
              </li>
              <li>
                <span class="info-label">剩余陪诊次数</span>
                <span class="info-value quota-value">{{ remainingQuota }} 次</span>
                <el-button link type="primary" size="small" @click="onEditQuota">修改</el-button>
              </li>
              <li>
                <span class="info-label">变更记录</span>
                <el-button link type="primary" size="small" @click="onChangeLog">
                  查看变更记录（{{ changeLogCount }}）
                  <el-icon class="link-icon">
                    <ArrowRight />
                  </el-icon>
                </el-button>
              </li>
            </ul>
          </div>
        </el-col>
        <el-col :span="12">
          <div class="chat-panel">
            <div class="chat-head">
              <span class="chat-title">
                <el-icon>
                  <Bell />
                </el-icon>
                最近沟通
              </span>
              <el-badge v-if="unreadCount > 0" :value="unreadCount" class="unread-badge" />
            </div>
            <template v-if="latestCommunication">
              <div class="chat-time">{{ formatTime(latestCommunication.time) }}</div>
              <div class="chat-operator">客服：{{ displayText(latestCommunication.operator) }}</div>
              <div class="chat-message">{{ displayText(latestCommunication.content || latestCommunication.title) }}
              </div>
            </template>
            <el-empty v-else description="暂无沟通记录" :image-size="56" />
          </div>
        </el-col>
      </el-row>
    </section>

    <!-- 电话回访记录卡片 -->
    <section class="detail-card">
      <div class="card-head-row">
        <h3 class="section-title">
          <el-icon><Phone /></el-icon>
          电话回访记录
        </h3>
        <el-button size="small" link @click="onOpenCallRecord">查看全部</el-button>
      </div>
      <div v-if="callRecordUnSupport" class="unsupport-tip">【接口未提供】</div>
      <div v-else-if="latestCallRecord" class="record-item">
        <div class="record-time">{{ formatTime(latestCallRecord.time) }}</div>
        <div class="record-content">{{ displayText(latestCallRecord.content) }}</div>
      </div>
      <div v-else class="empty-tip">暂无电话回访记录</div>
    </section>

    <!-- 驻点陪诊 / 上门服务卡片 -->
    <section class="detail-card">
      <div class="card-head-row">
        <h3 class="section-title">
          <el-icon><Location /></el-icon>
          驻点陪诊 / 上门服务
        </h3>
        <el-button size="small" link @click="onOpenEscortServiceRecord">查看全部</el-button>
      </div>
      <div v-if="escortServiceUnSupport" class="unsupport-tip">【接口未提供】</div>
      <div v-else-if="latestEscortService" class="record-item">
        <div class="record-time">最近一次：{{ formatTime(latestEscortService.serviceTime) }} · {{ latestEscortService.typeName }}
          <el-tag size="small" type="success">已完成</el-tag>
        </div>
        <div class="record-content">{{ displayText(latestEscortService.summary) }}</div>
      </div>
      <div v-else class="empty-tip">暂无服务记录</div>
    </section>

    <footer class="detail-footer">
      <el-button v-for="action in footerActions" :key="action.key"
        :type="action.key === 'view-detail' ? 'primary' : 'default'" plain @click="onFooter(action)">
        <el-icon>
          <component :is="action.icon" />
        </el-icon>
        {{ action.label }}
      </el-button>
    </footer>
  </div>
</template>

<style scoped>
.customer-row-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.detail-card {
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  background: #fff;
  padding: 14px 16px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: #111827;
}

.section-title .el-icon {
  color: #4f7cff;
}

.base-grid {
  row-gap: 10px;
}

.info-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 13px;
  line-height: 1.6;
}

.info-label {
  flex: 0 0 60px;
  color: #6b7280;
}

.info-value {
  color: #1f2937;
  word-break: break-all;
}

.service-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.service-list li {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.quota-value {
  font-weight: 700;
  color: #b45309;
}

.link-icon {
  margin-left: 2px;
}

.chat-panel {
  height: 100%;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #f9fafb;
  padding: 12px;
}

.chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.chat-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: #111827;
}

.unread-badge :deep(.el-badge__content) {
  background: #ef4444;
}

.chat-time {
  margin-top: 8px;
  font-size: 12px;
  color: #9ca3af;
}

.chat-operator {
  margin-top: 4px;
  font-size: 12px;
  color: #6b7280;
}

.chat-message {
  margin-top: 4px;
  font-size: 13px;
  color: #1f2937;
  line-height: 1.5;
  word-break: break-all;
}

.card-head-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.unsupport-tip {
  color: #999;
  font-size: 13px;
}
.empty-tip {
  color: #9ca3af;
  font-size: 13px;
}
.record-item {
  font-size: 13px;
}
.record-time {
  color: #6b7280;
  margin-bottom: 4px;
}
.record-content {
  color: #1f2937;
}

.detail-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 4px 2px;
}

.detail-footer .el-button .el-icon {
  margin-right: 4px;
}

@media (max-width: 900px) {
  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
