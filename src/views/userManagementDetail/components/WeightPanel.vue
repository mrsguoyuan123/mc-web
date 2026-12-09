<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import * as echarts from 'echarts'
import { getPatientHealthRecordsById } from '../../../api/index.js'
import { filterRecentChartData, formatDate, safeParseJson } from '../../../utils/index.js'

const props = defineProps({
  patientId: { type: [String, Number], default: '' }
})

const loading = ref(false)
const weightRecords = ref([])
const chartRef = ref(null)

let chartInstance = null
let resizeObserver = null

const chartRecords = computed(() => filterRecentChartData(weightRecords.value))
const latestRecord = computed(() => weightRecords.value[weightRecords.value.length - 1] || null)
const latestWeightText = computed(() => formatWeight(latestRecord.value?.weight))
const latestDateText = computed(() => {
  if (!latestRecord.value) return '-'
  return formatDate(latestRecord.value.recordDate || latestRecord.value.timeText)
})
const weightDiffText = computed(() => {
  const list = chartRecords.value
  if (list.length < 2) return '-'
  const diff = Number((list[list.length - 1].weight - list[0].weight).toFixed(2))
  const sign = diff > 0 ? '+' : ''
  return `${sign}${formatWeight(diff)} kg`
})

watch(
  () => props.patientId,
  (value, oldValue) => {
    if (value && value !== oldValue) loadWeightRecords()
  }
)

function toArray(response) {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.list)) return response.list
  if (Array.isArray(response?.records)) return response.records
  if (Array.isArray(response?.rows)) return response.rows
  if (Array.isArray(response?.data)) return response.data
  if (response?.data && typeof response.data === 'object') return toArray(response.data)
  return []
}

function formatWeight(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '-'
  return String(Number(number.toFixed(2)))
}

function getMonthDay(dateText) {
  const datePart = String(dateText || '').slice(0, 10)
  const parts = datePart.split('-')
  return parts.length === 3 ? `${parts[1]}-${parts[2]}` : datePart || '-'
}

function getRecordTime(item) {
  const raw = item?.updateTime || item?.createTime || item?.recordDate || ''
  if (!raw) return 0
  if (typeof raw === 'number') return raw
  const parsed = new Date(String(raw).replace(' ', 'T')).getTime()
  return Number.isFinite(parsed) ? parsed : 0
}

function getRecordDay(item) {
  return String(item?.recordDate || item?.createTime || item?.updateTime || '').slice(0, 10)
}

function normalizeWeightRecord(item, index) {
  if (!item || (item.type && String(item.type).toUpperCase() !== 'WEIGHT')) return null

  const metrics = safeParseJson(item.metricsJson, {}) || {}
  const rawWeight = metrics.weightKg ?? metrics.weight ?? metrics.value
    ?? item.weightKg ?? item.weight ?? item.value
  const weight = Number(rawWeight)
  if (!Number.isFinite(weight) || weight <= 0) return null

  const timeText = item.recordDate || item.createTime || item.updateTime || ''
  return {
    id: String(item.id ?? `local-weight-${index}`),
    index,
    weight,
    recordDate: item.recordDate || (timeText ? String(timeText).slice(0, 10) : ''),
    timeText,
    day: getRecordDay(item),
    sortTime: getRecordTime(item),
    source: item.source || ''
  }
}

function dedupeByDay(records) {
  const dayMap = new Map()
  records.forEach((item) => {
    if (!item.day) return
    const current = dayMap.get(item.day)
    if (!current || item.sortTime > current.sortTime
      || (item.sortTime === current.sortTime && item.index > current.index)) {
      dayMap.set(item.day, item)
    }
  })

  return Array.from(dayMap.values()).sort((a, b) => {
    if (a.sortTime !== b.sortTime) return a.sortTime - b.sortTime
    return String(a.day).localeCompare(String(b.day))
  })
}

function normalizeWeightRecords(response) {
  return dedupeByDay(
    toArray(response).map((item, index) => normalizeWeightRecord(item, index)).filter(Boolean)
  )
}

function disposeChart() {
  resizeObserver?.disconnect()
  resizeObserver = null
  chartInstance?.dispose()
  chartInstance = null
}

function observeChart() {
  if (!chartRef.value || !chartInstance || typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(() => {
    if (chartRef.value?.offsetWidth && chartRef.value?.offsetHeight) {
      chartInstance?.resize()
    }
  })
  resizeObserver.observe(chartRef.value)
}

function renderChart() {
  if (!chartRef.value || !chartRecords.value.length) return

  disposeChart()
  chartInstance = echarts.init(chartRef.value)

  const xData = chartRecords.value.map((item) => getMonthDay(item.recordDate || item.timeText))
  const yData = chartRecords.value.map((item) => item.weight)
  const minValue = Math.min(...yData)
  const maxValue = Math.max(...yData)
  const padding = minValue === maxValue ? 1 : Math.max(0.5, (maxValue - minValue) * 0.2)
  const min = Math.floor((minValue - padding) * 10) / 10
  const max = Math.ceil((maxValue + padding) * 10) / 10

  chartInstance.setOption({
    grid: { left: 40, right: 20, top: 30, bottom: 40 },
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value) => `${formatWeight(value)} kg`
    },
    xAxis: {
      type: 'category',
      data: xData,
      axisLine: { lineStyle: { color: '#d8dee9' } },
      axisTick: { show: false },
      axisLabel: { color: '#8a94a6' }
    },
    yAxis: {
      type: 'value',
      min,
      max,
      axisLabel: { color: '#8a94a6' },
      splitLine: { lineStyle: { type: 'dashed', color: '#e5e7eb' } }
    },
    
    series: [{
      name: '体重',
      type: 'line',
      smooth: true, 
      symbol: 'circle',
      symbolSize: 8,
      itemStyle: { color: '#fff', borderColor: '#4080ff', borderWidth: 2 },
      lineStyle: { color: '#4080ff', width: 2 },
      areaStyle: {
    color: new echarts.graphic.LinearGradient(0,0,0,1,[
      { offset: 0, color: 'rgba(22, 92, 245, 0.14)' },
      { offset: 1, color: 'rgba(22, 92, 245, 0.01)' }
    ])
  },
      data: yData
    }]
  })

  observeChart()
}

async function loadWeightRecords() {
  if (!props.patientId) {
    weightRecords.value = []
    disposeChart()
    return
  }

  loading.value = true
  try {
    const response = await getPatientHealthRecordsById(String(props.patientId), { type: 'WEIGHT' })
    weightRecords.value = normalizeWeightRecords(response)
    await nextTick()
    if (chartRecords.value.length) {
      renderChart()
    } else {
      disposeChart()
    }
  } catch (error) {
    weightRecords.value = []
    disposeChart()
    ElMessage.error(error?.message || '体重记录加载失败')
  } finally {
    loading.value = false
  }
}

function resizeHandler() {
  chartInstance?.resize()
}

onMounted(() => {
  loadWeightRecords()
  window.addEventListener('resize', resizeHandler)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resizeHandler)
  disposeChart()
})
</script>

<template>
  <div v-loading="loading" class="weight-card-wrap">
    <div class="weight-top-card">
      <div class="title-row">
        <div class="main-title">最近一次体重记录</div>
        <div class="record-date">记录日期：{{ latestDateText }}</div>
      </div>
      <div class="weight-info">
        <div class="weight-val">
          <span class="num">{{ latestWeightText }}</span>
          <span class="unit">kg</span>
        </div>
        <div class="diff-text">较7天前变化：{{ weightDiffText }}</div>
      </div>
    </div>

    <div class="chart-card">
      <div class="chart-title">近7天体重变化趋势</div>
      <div class="chart-body">
        <div v-if="chartRecords.length" ref="chartRef" class="chart" />
        <el-empty v-else description="暂无体重趋势数据" :image-size="90" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.weight-card-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.weight-top-card,
.chart-card {
  background: #fff;
  border: 1px solid #f3f4f6;
  border-radius: 10px;
  padding: 20px;
}

.title-row {
  margin-bottom: 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.main-title {
     font-size: 15px;
    line-height: 1.35;
    font-weight: normal;
    color: #111827;
}

.record-date {
  margin-top: 4px;
  font-size: 13px;
  color: #6b7280;
}

.weight-info {
  display: flex;
  align-items: center;
  gap: 24px;
}

.weight-val {
  display: flex;
  align-items: baseline;
  padding: 12px 16px;
  background: #e8f1ff;
  border-radius: 12px;
}

.num {
  font-size: 36px;
  font-weight: 700;
  color: #2563eb;
}

.unit {
  margin-left: 4px;
  font-size: 16px;
  color: #607dbb;
}

.diff-text {
  font-size: 15px;
  color: #4b5563;
}

.chart-title {
  margin-bottom: 12px;
  font-size: 16px;
  font-weight: 600;
  color: #111827;
}

.chart-body {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 320px;
}

.chart {
  width: 100%;
  min-width: 0;
  height: 320px;
}
</style>
