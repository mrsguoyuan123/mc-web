<script setup>
import { computed, ref } from 'vue'
import { Warning, Location, ArrowDown, ArrowRight } from '@element-plus/icons-vue'
import { MISSING_TEXT, formatTime, displayText, isMissing } from '../../../utils/index.js'

// 接口 levelLabel：HIGH 为「异常」，MEDIUM/LOW 为「关注」；缺字段时按 level 兜底
const LEVEL_TAG_TEXT = {
  HIGH: '异常',
  MEDIUM: '关注',
  LOW: '关注'
}

const levelText = (item) =>
  item?.levelLabel || LEVEL_TAG_TEXT[item?.level] || MISSING_TEXT

const medicationLabel = (item) => {
  if (item?.medicationTodayStatusLabel) return item.medicationTodayStatusLabel
  const map = {
    TAKEN: '今日已确认',
    PENDING: '今日未确认',
    NO_DATA: '今日无用药计划'
  }
  return map[item?.medicationTodayStatus] || ''
}

const EMPTY_METRIC = '--'

const metricItems = (item) => {
  const bp = item?.bloodPressure
  const hasBp = !isMissing(bp?.systolic) && !isMissing(bp?.diastolic)
  return [
    {
      label: '体重',
      value: isMissing(item?.weightKg) ? EMPTY_METRIC : `${item.weightKg} kg`
    },
    {
      label: '血压',
      value: hasBp ? `${bp.systolic}/${bp.diastolic} mmHg` : EMPTY_METRIC
    },
    {
      label: '血糖',
      value: isMissing(item?.bloodGlucoseMmolL)
        ? EMPTY_METRIC
        : `${item.bloodGlucoseMmolL} mmol/L`
    },
    { label: '用药', value: medicationLabel(item) || EMPTY_METRIC }
  ]
}

const props = defineProps({
  loading: { type: Boolean, default: false },
  // RiskAlert 分页列表（仅取待处理 PENDING 作为异常提醒）
  alerts: { type: Array, default: () => [] },
  // 风险统计 { pending, high, medium, low }
  summary: { type: Object, default: () => ({}) },
  // patientId -> PatientView，用于补全姓名/医院/科室
  patientMap: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['locate'])

const collapsed = ref(true)

const abnormalList = computed(() => props.alerts.filter((item) => item.level === 'HIGH'))
const attentionList = computed(() => props.alerts.filter((item) => item.level !== 'HIGH'))

const patientOf = (patientId) => props.patientMap[String(patientId)] || {}

const patientField = (item, key) => item?.[key] || patientOf(item.patientId)?.[key]

const sourceText = (source) => {
  const map = {
    AI_CHAT: 'AI 对话',
    HEALTH_DATA: '健康数据',
    CONVERSATION_URGENT: '会话紧急',
    MANUAL: '人工上报'
  }
  return map[source] || source || '未知来源'
}

const onLocate = (patientId) => emit('locate', String(patientId))
</script>

<template>
  <div class="alert-panel" shadow="never">
    <div class="alert-header" @click="collapsed = !collapsed">
      <div class="alert-title">
        <div class="title-bold">
          <el-icon class="warn-icon">
            <Warning />
          </el-icon>
          <span class="title-text">异常数据提醒</span>
        </div>

        <span class="title-desc">
          共 {{ summary.pending ?? 0 }} 位用户需要优先处理，折叠后仍会在用户列表姓名旁显示风险标签。
        </span>
      </div>
      <div class="alert-actions">
        <el-tag type="danger" effect="light" size="small">{{ summary.high ?? 0 }} 异常</el-tag>
        <el-tag type="warning" effect="light" size="small">{{ (summary.medium ?? 0) + (summary.low ?? 0) }} 关注</el-tag>
        <el-icon class="collapse-icon">
          <ArrowDown v-if="!collapsed" />
          <ArrowRight v-else />
        </el-icon>
      </div>
    </div>

    <div v-show="!collapsed" v-loading="loading" class="alert-body">
      <el-empty v-if="!loading && alerts.length === 0" description="暂无待处理的异常数据提醒" :image-size="70" />
      <div v-else class="alert-grid">
        <div v-for="item in abnormalList" :key="item.id" class="alert-card alert-card--danger">
          <div class="card-top">
            <div class="name-line">
              <span class="name">{{ displayText(patientField(item, 'patientName')) }}</span>
              <el-tag type="danger" size="small">{{ levelText(item) }}</el-tag>
            </div>
            <el-button type="danger" plain size="small" @click="onLocate(item.patientId)">
              <el-icon>
                <Location />
              </el-icon>定位用户
            </el-button>
          </div>
          <div class="hospital-line">
            {{ displayText(patientField(item, 'hospitalName')) }}
            {{ displayText(patientField(item, 'departmentName')) }}
          </div>
          <div class="risk-desc">
            {{ item.title }}
            <!-- {{ item.title || levelText(item) }}：{{ item.content || '暂无风险描述' }} -->
          </div>
          <div class="metric-grid">
            <div v-for="metric in metricItems(item)" :key="metric.label" class="metric-cell">
              <span class="metric-label">{{ metric.label }}</span>
              <span class="metric-value" :class="{ empty: metric.value === EMPTY_METRIC }">{{ metric.value }}</span>
            </div>
          </div>
          <div class="metric-tags">
            <el-tag size="small" effect="plain">{{ sourceText(item.source) }}</el-tag>
          </div>
          <div class="card-time">{{ formatTime(item.createTime) }}</div>
        </div>
        <div v-for="item in attentionList" :key="item.id" class="alert-card alert-card--warning">
          <div class="card-top">
            <div class="name-line">
              <span class="name">{{ displayText(patientField(item, 'patientName')) }}</span>
              <el-tag type="warning" size="small">{{ levelText(item) }}</el-tag>
            </div>
            <el-button type="warning" plain size="small" @click="onLocate(item.patientId)">
              <el-icon>
                <Location />
              </el-icon>定位用户
            </el-button>
          </div>
          <div class="hospital-line">
            {{ displayText(patientField(item, 'hospitalName')) }}
            {{ displayText(patientField(item, 'departmentName')) }}
          </div>
          <div class="risk-desc">{{ item.title || levelText(item) }}：{{ item.content || '暂无风险描述' }}</div>
          <div class="metric-grid">
            <div v-for="metric in metricItems(item)" :key="metric.label" class="metric-cell">
              <span class="metric-label">{{ metric.label }}</span>
              <span class="metric-value" :class="{ empty: metric.value === EMPTY_METRIC }">{{ metric.value }}</span>
            </div>
          </div>
          <div class="metric-tags">
            <el-tag size="small" effect="plain">{{ sourceText(item.source) }}</el-tag>
          </div>
          <div class="card-time">{{ formatTime(item.createTime) }}</div>
        </div>
      </div>
    </div>
    
  </div>
</template>

<style scoped>
.alert-panel {
  border-radius: 10px;
  /* border: 1px solid #fecaca; */
  background: #fff;
}

.alert-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  user-select: none;
  
  border-radius: 10px;
  padding: 16px 20px;
  background: #ffffff;
 
}

.alert-title {
  display: flex;
  align-items: flex-start;
  flex-direction: column;
  gap: 8px;
}

.warn-icon {
  color: #ef4444;
  font-size: 18px;
}

.title-text {
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}

.title-desc {
  font-size: 12px;
  color: #9ca3af;
}

.alert-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.collapse-icon {
  color: #6b7280;
}

.alert-body {
  margin-top: 14px;
}

.alert-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.alert-card {
  border-radius: 10px;
  padding: 14px;
  border: 1px solid transparent;
}

.alert-card--danger {
  background: #fef2f2;
  border-color: #fecaca;
}

.alert-card--warning {
  background: #fffbeb;
  border-color: #fde68a;
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.name-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.name {
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}

.hospital-line {
  margin-top: 8px;
  font-size: 12px;
  color: #6b7280;
}

.risk-desc {
  margin-top: 8px;
  font-size: 13px;
  color: #b91c1c;
  line-height: 1.5;
}

.alert-card--warning .risk-desc {
  color: #b45309;
}

.metric-tags {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.metric-grid {
  margin-top: 12px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.metric-cell {
  min-height: 72px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  background: #fff;
  border-radius: 8px;
}

.metric-label {
  font-size: 12px;
  color: #6b7280;
}

.metric-value {
  font-size: 14px;
  font-weight: 600;
  color: #374151;
  line-height: 1.4;
}

.metric-value.empty {
  color: #b6bcc6;
  font-weight: 500;
}

.card-time {
  margin-top: 8px;
  font-size: 12px;
  color: #9ca3af;
}

.title-bold {
  display: flex;
  align-items: center;
  /* flex-direction: column; */
  gap: 5px;
}

@media (max-width: 1100px) {
  .alert-grid {
    grid-template-columns: 1fr;
  }

  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
