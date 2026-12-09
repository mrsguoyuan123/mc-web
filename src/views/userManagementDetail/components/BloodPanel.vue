<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import * as echarts from 'echarts'
import { getPatientHealthRecordsById } from '../../../api/index.js'
import { filterRecentChartData, formatDate, safeParseJson } from '../../../utils/index.js'

const props = defineProps({
  patientId: { type: [String, Number], default: '' }
})

const GLUCOSE_LOW = 3.9
const GLUCOSE_HIGH = 6.1
const COLOR_GLUCOSE = '#f59e0b'
const COLOR_SYSTOLIC = '#6366f1'
const COLOR_DIASTOLIC = '#10b981'

const loading = ref(false)
const glucoseRecords = ref([])
const pressureRecords = ref([])
const glucoseChartRef = ref(null)
const pressureChartRef = ref(null)

let glucoseChart = null
let pressureChart = null
const chartObservers = []

const glucoseChartRecords = computed(() => filterRecentChartData(glucoseRecords.value))
const pressureChartRecords = computed(() => filterRecentChartData(pressureRecords.value))
const latestGlucose = computed(() => glucoseRecords.value[glucoseRecords.value.length - 1] || null)
const latestPressure = computed(() => pressureRecords.value[pressureRecords.value.length - 1] || null)

watch(
  () => props.patientId,
  (value, oldValue) => {
    if (value && value !== oldValue) loadBloodRecords()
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

function getMetricValue(metrics, item, keys) {
  for (const key of keys) {
    if (metrics?.[key] !== undefined && metrics?.[key] !== null && metrics?.[key] !== '') return metrics[key]
    if (item?.[key] !== undefined && item?.[key] !== null && item?.[key] !== '') return item[key]
  }
  return ''
}

function toFiniteNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function normalizeGlucoseRecord(item, index) {
  if (!item || (item.type && String(item.type).toUpperCase() !== 'BLOOD_GLUCOSE')) return null
  const metrics = safeParseJson(item.metricsJson, {}) || {}
  const glucose = toFiniteNumber(
    getMetricValue(metrics, item, ['mmolL', 'bloodGlucose', 'glucose', 'glucoseValue', 'value'])
  )
  if (glucose === null || glucose <= 0) return null

  const timeText = item.recordDate || item.createTime || item.updateTime || ''
  return {
    id: String(item.id ?? `local-glucose-${index}`),
    index,
    glucose,
    recordDate: item.recordDate || (timeText ? String(timeText).slice(0, 10) : ''),
    timeText,
    day: getRecordDay(item),
    sortTime: getRecordTime(item),
    source: item.source || ''
  }
}

function parseCombinedPressure(value) {
  if (value === undefined || value === null || value === '') return {}
  if (typeof value === 'object') return value
  const matched = String(value).match(/(\d+(?:\.\d+)?)\s*[/-]\s*(\d+(?:\.\d+)?)/)
  if (!matched) return {}
  return { systolic: Number(matched[1]), diastolic: Number(matched[2]) }
}

function normalizePressureRecord(item, index) {
  if (!item || (item.type && String(item.type).toUpperCase() !== 'BLOOD_PRESSURE')) return null
  const metrics = safeParseJson(item.metricsJson, {}) || {}
  const combined = parseCombinedPressure(metrics.bloodPressure ?? item.bloodPressure ?? item.value)
  const systolic = toFiniteNumber(
    metrics.systolic ?? item.systolic ?? metrics.sbp ?? item.sbp ?? metrics.sys ?? item.sys
      ?? metrics.high ?? item.high ?? combined.systolic
  )
  const diastolic = toFiniteNumber(
    metrics.diastolic ?? item.diastolic ?? metrics.dbp ?? item.dbp ?? metrics.dia ?? item.dia
      ?? metrics.low ?? item.low ?? combined.diastolic
  )
  if (systolic === null || diastolic === null || systolic <= 0 || diastolic <= 0) return null

  const timeText = item.recordDate || item.createTime || item.updateTime || ''
  return {
    id: String(item.id ?? `local-pressure-${index}`),
    index,
    systolic,
    diastolic,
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

function normalizeRecords(response, normalizer) {
  return dedupeByDay(
    toArray(response).map((item, index) => normalizer(item, index)).filter(Boolean)
  )
}

function getMonthDay(item) {
  const datePart = String(item.recordDate || item.timeText || '').slice(0, 10)
  const parts = datePart.split('-')
  return parts.length === 3 ? `${parts[1]}-${parts[2]}` : datePart || '-'
}

function getAxisRange(values, padding) {
  const minValue = Math.min(...values)
  const maxValue = Math.max(...values)
  return { min: Math.floor(minValue - padding), max: Math.ceil(maxValue + padding) }
}

function observeChart(el, chart) {
  if (!el || !chart || typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(() => {
    if (el.offsetWidth && el.offsetHeight) chart.resize()
  })
  observer.observe(el)
  chartObservers.push(observer)
}

function disposeCharts() {
  chartObservers.splice(0).forEach((observer) => observer.disconnect())
  glucoseChart?.dispose()
  pressureChart?.dispose()
  glucoseChart = null
  pressureChart = null
}

function renderGlucoseChart() {
  if (!glucoseChartRef.value || !glucoseChartRecords.value.length) return
  glucoseChart?.dispose()
  glucoseChart = echarts.init(glucoseChartRef.value)
  const xData = glucoseChartRecords.value.map(getMonthDay)
  const yData = glucoseChartRecords.value.map((item) => item.glucose)
  const range = getAxisRange([...yData, GLUCOSE_LOW, GLUCOSE_HIGH], 0.4)

  glucoseChart.setOption({
    grid: { left: 42, right: 20, top: 34, bottom: 42 },
    tooltip: { trigger: 'axis', valueFormatter: (value) => `${value} mmol/L` },
    xAxis: {
      type: 'category',
      data: xData,
      axisLine: { lineStyle: { color: '#d8dee9' } },
      axisTick: { show: false },
      axisLabel: { color: '#8a94a6' }
    },
    yAxis: {
      type: 'value',
      min: range.min,
      max: range.max,
      axisLabel: { color: '#8a94a6' },
      splitLine: { lineStyle: { type: 'dashed', color: '#e5e7eb' } }
    },
    series: [{
      name: '血糖',
      type: 'line',
      symbol: 'circle',
      smooth: true, 
      symbolSize: 8,
      data: yData,
      itemStyle: { color: '#fff', borderColor: COLOR_GLUCOSE, borderWidth: 2 },
      lineStyle: { color: COLOR_GLUCOSE, width: 2 },
      markLine: {
        silent: true,
        symbol: 'none',
        label: { color: '#f97316', formatter: '{c}' },
        lineStyle: { type: 'dashed', color: '#fdba74', width: 1.5 },
        data: [{ yAxis: GLUCOSE_LOW }, { yAxis: GLUCOSE_HIGH }]
      }
    }]
  })
  observeChart(glucoseChartRef.value, glucoseChart)
}

function renderPressureChart() {
  if (!pressureChartRef.value || !pressureChartRecords.value.length) return
  pressureChart?.dispose()
  pressureChart = echarts.init(pressureChartRef.value)
  const xData = pressureChartRecords.value.map(getMonthDay)
  const systolicData = pressureChartRecords.value.map((item) => item.systolic)
  const diastolicData = pressureChartRecords.value.map((item) => item.diastolic)
  const range = getAxisRange([...systolicData, ...diastolicData], 4)

  pressureChart.setOption({
    grid: { left: 42, right: 20, top: 34, bottom: 58 },
    tooltip: { trigger: 'axis', valueFormatter: (value) => `${value} mmHg` },
    legend: { bottom: 8, itemWidth: 18, itemHeight: 10, textStyle: { color: '#6b7280' } },
    xAxis: {
      type: 'category',
      data: xData,
      axisLine: { lineStyle: { color: '#d8dee9' } },
      axisTick: { show: false },
      axisLabel: { color: '#8a94a6' }
    },
    yAxis: {
      type: 'value',
      min: range.min,
      max: range.max,
      axisLabel: { color: '#8a94a6' },
      splitLine: { lineStyle: { type: 'dashed', color: '#e5e7eb' } }
    },
    series: [
      {
        name: '收缩压',
        type: 'line',
        smooth: true, 
        symbol: 'circle',
        symbolSize: 8,
        data: systolicData,
        itemStyle: { color: '#fff', borderColor: COLOR_SYSTOLIC, borderWidth: 2 },
        lineStyle: { color: COLOR_SYSTOLIC, width: 2 }
      },
      {
        name: '舒张压',
        smooth: true, 
        type: 'line',
        symbol: 'circle',
        symbolSize: 8,
        data: diastolicData,
        itemStyle: { color: '#fff', borderColor: COLOR_DIASTOLIC, borderWidth: 2 },
        lineStyle: { color: COLOR_DIASTOLIC, width: 2 }
      }
    ]
  })
  observeChart(pressureChartRef.value, pressureChart)
}

async function renderCharts() {
  await nextTick()
  disposeCharts()
  renderGlucoseChart()
  renderPressureChart()
}

async function loadBloodRecords() {
  if (!props.patientId) {
    glucoseRecords.value = []
    pressureRecords.value = []
    disposeCharts()
    return
  }

  loading.value = true
  const patientId = String(props.patientId)
  try {
    const [glucoseResult, pressureResult] = await Promise.allSettled([
      getPatientHealthRecordsById(patientId, { type: 'BLOOD_GLUCOSE' }),
      getPatientHealthRecordsById(patientId, { type: 'BLOOD_PRESSURE' })
    ])

    if (glucoseResult.status === 'fulfilled') {
      glucoseRecords.value = normalizeRecords(glucoseResult.value, normalizeGlucoseRecord)
    } else {
      glucoseRecords.value = []
      ElMessage.error(glucoseResult.reason?.message || '血糖记录加载失败')
    }

    if (pressureResult.status === 'fulfilled') {
      pressureRecords.value = normalizeRecords(pressureResult.value, normalizePressureRecord)
    } else {
      pressureRecords.value = []
      ElMessage.error(pressureResult.reason?.message || '血压记录加载失败')
    }

    await renderCharts()
  } finally {
    loading.value = false
  }
}

onMounted(loadBloodRecords)

onBeforeUnmount(disposeCharts)
</script>

<template>
  <div v-loading="loading" class="blood-panel">
    <div class="summary-grid">
      <section class="panel-card summary-card">
        <h3 class="card-title">最近一次血糖记录</h3>
        <p class="record-date">
          记录日期：{{ latestGlucose ? formatDate(latestGlucose.recordDate || latestGlucose.timeText) : '-' }}
        </p>
        <div class="metric-block glucose-block">
          <template v-if="latestGlucose">
            <strong class="metric-value">{{ latestGlucose.glucose }}</strong>
            <span class="metric-unit">mmol/L</span>
          </template>
          <span v-else class="empty-text">暂无血糖记录</span>
        </div>
      </section>

      <section class="panel-card summary-card">
        <h3 class="card-title">最近一次血压记录</h3>
        <p class="record-date">
          记录日期：{{ latestPressure ? formatDate(latestPressure.recordDate || latestPressure.timeText) : '-' }}
        </p>
        <div class="metric-block pressure-block">
          <template v-if="latestPressure">
            <strong class="metric-value">{{ latestPressure.systolic }}/{{ latestPressure.diastolic }}</strong>
            <span class="metric-unit">mmHg（收缩压/舒张压）</span>
          </template>
          <span v-else class="empty-text">暂无血压记录</span>
        </div>
      </section>
    </div>

    <div class="chart-grid">
      <section class="panel-card chart-card">
        <h3 class="card-title">近7天血糖趋势（mmol/L）</h3>
        <div class="chart-body">
          <div v-if="glucoseChartRecords.length" ref="glucoseChartRef" class="chart" />
          <el-empty v-else description="暂无血糖趋势数据" :image-size="86" />
        </div>
      </section>

      <section class="panel-card chart-card">
        <h3 class="card-title">近7天血压趋势（mmHg）</h3>
        <div class="chart-body">
          <div v-if="pressureChartRecords.length" ref="pressureChartRef" class="chart" />
          <el-empty v-else description="暂无血压趋势数据" :image-size="86" />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.blood-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.summary-grid,
.chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.panel-card {
  min-width: 0;
  background: #fff;
  /* border: 1px solid #edf0f5;
  border-radius: 10px; */
  padding: 18px;
}

.card-title {
  margin: 0;
  font-size: 16px;
  line-height: 1.4;
  font-weight: 700;
  color: #111827;
}

.record-date {
  margin: 8px 0 14px;
  font-size: 13px;
  color: #6b7280;
}

.metric-block {
  /* min-height: 92px; */
  display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    border-radius: 10px;
    padding: 30px 20px;
}

.glucose-block {
  background: #fff4e5;
}

.pressure-block {
  background: #eef2ff;
}

.metric-value {
  font-size: 28px;
  line-height: 1;
  font-weight: 800;
}

.glucose-block .metric-value ,.glucose-block .metric-unit {
  color: #f59e0b;
}

.pressure-block .metric-value ,.pressure-block .metric-unit{
  color: #6366f1;
}

.metric-unit {
  /* margin-left: 8px; */
  font-size: 14px;
  /* color: #9ca3af; */
}

.empty-text {
  font-size: 14px;
  color: #9ca3af;
}

.chart-body {
  min-height: 286px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.chart {
  width: 100%;
  min-width: 0;
  height: 280px;
}
.card-title {
  margin: 0;
  font-size: 15px;
  font-weight: normal;
  color: #111827;
  position: relative;
  padding-left: 12px;
}

:deep(.card-title::before) {
  content: '';
  display: block;
  width: 3px;
  height: 15px;
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  /* 垂直居中 */
  background: #155dfc;
}
@media (max-width: 900px) {
  .summary-grid,
  .chart-grid {
    grid-template-columns: 1fr;
  }
}
</style>
