<script setup>
import { onMounted, ref } from 'vue'
import { Bell, CircleCheckFilled, FirstAidKit, User, WarningFilled } from '@element-plus/icons-vue'
import { getPatientsHealthOverview } from '../../../api/index.js'
import { MISSING_TEXT } from '../../../utils/index.js'
import CsAlertList from './CsAlertList.vue'

const emit = defineEmits(['enter-session'])

const overview = ref(null)
const loading = ref(false)
const error = ref(false)

// 四卡配置：key 对齐 PatientHealthOverview 字段 total/abnormal/attention/normal
const cards = [
  { key: 'total', label: '负责用户', icon: User, tone: 'blue', sub: '当前客服服务范围' },
  { key: 'abnormal', label: '数据异常', icon: WarningFilled, tone: 'red', sub: '需要优先回访' },
  { key: 'attention', label: '需要关注', icon: Bell, tone: 'orange', sub: '用药或训练待确认' },
  { key: 'normal', label: '数据正常', icon: CircleCheckFilled, tone: 'green', sub: '近期数据平稳' }
]

// 计数类字段：0 为有效值正常展示；字段缺失或请求失败返回 null，按「接口未提供」红色兜底
const countValue = (key) => {
  const raw = overview.value?.[key]
  if (raw === undefined || raw === null || raw === '') return null
  const num = Number(raw)
  return Number.isFinite(num) ? num : null
}

const fetchOverview = async () => {
  loading.value = true
  error.value = false
  try {
    // GET /patients/health-overview：按当前账号数据范围统计（CS 仅本人可访问患者）
    overview.value = await getPatientsHealthOverview()
  } catch {
    overview.value = null
    error.value = true
  } finally {
    loading.value = false
  }
}

onMounted(fetchOverview)
</script>

<template>
  <section v-loading="loading" class="health-panel">
    <div class="health-header">
      <div class="health-titles">
        <h2>
          <el-icon class="heart-icon"><FirstAidKit /></el-icon>
          负责用户健康数据总览
        </h2>
        <p>仅统计当前客服负责的用户，异常数据可直接进入对应会话跟进。</p>
      </div>
      <!-- 负责用户总数取健康总览 total；未加载/失败显示红色「接口未提供」 -->
      <span class="owner-tag">
        负责用户
        <em v-if="countValue('total') !== null">{{ countValue('total') }}</em>
        <em v-else class="missing">{{ MISSING_TEXT }}</em>
        人
      </span>
    </div>

    <div v-if="error" class="overview-error" @click="fetchOverview">
      健康总览加载失败，点击重试
    </div>

    <div class="health-cards">
      <div v-for="card in cards" :key="card.key" class="health-card">
        <div class="health-card-head">
          <span class="health-label">{{ card.label }}</span>
          <el-icon class="health-icon" :class="`tone-${card.tone}`">
            <component :is="card.icon" />
          </el-icon>
        </div>
        <strong v-if="countValue(card.key) !== null" class="health-value">
          {{ countValue(card.key) }}
        </strong>
        <strong v-else class="health-value missing">{{ MISSING_TEXT }}</strong>
        <span class="health-sub">{{ card.sub }}</span>
      </div>
    </div>

    <!-- pendingAlerts 同来自健康总览端点，透传给提醒区做待跟进人数 -->
    <CsAlertList
      :pending-count="countValue('pendingAlerts')"
      @enter-session="(row) => emit('enter-session', row)"
    />
  </section>
</template>

<style scoped>
.health-panel {
  padding: 18px 20px;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
}

.health-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.health-titles h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: #1f2937;
}

.heart-icon {
  color: #ef4444;
}

.health-titles p {
  margin: 6px 0 0;
  font-size: 12px;
  color: #94a3b8;
}

.owner-tag {
  padding: 5px 12px;
  border: 1px solid #bfdbfe;
  border-radius: 8px;
  font-size: 12px;
  color: #2563eb;
  background: #eff6ff;
  white-space: nowrap;
}

.overview-error {
  margin-top: 14px;
  padding: 10px 14px;
  border: 1px solid #fecaca;
  border-radius: 8px;
  font-size: 13px;
  color: #ef4444;
  background: #fef2f2;
  cursor: pointer;
}

.health-cards {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-top: 16px;
}

.health-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 18px;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  background: #fbfcfe;
}

.health-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.health-label {
  font-size: 13px;
  color: #64748b;
}

.health-icon {
  font-size: 18px;
}

.health-value {
  font-size: 28px;
  font-weight: 800;
  line-height: 1.1;
}

.health-value.missing {
  font-size: 13px;
  font-weight: 500;
}

.health-sub {
  font-size: 12px;
  color: #94a3b8;
}

.tone-blue {
  color: #2563eb;
}

.tone-red {
  color: #ef4444;
}

.tone-orange {
  color: #f59e0b;
}

.tone-green {
  color: #16a34a;
}

.missing {
  color: #ef4444;
  font-style: normal;
}

@media (max-width: 1440px) {
  .health-cards {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .health-cards {
    grid-template-columns: 1fr;
  }
}
</style>
