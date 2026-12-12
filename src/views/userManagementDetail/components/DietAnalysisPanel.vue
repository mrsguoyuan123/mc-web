<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'
import { ElMessage } from 'element-plus'
import { View, UploadFilled } from '@element-plus/icons-vue'
import {
  getPatientHealthSummaryById,
  getPatientHealthRecordsById,
  createPatientHealthRecordById,
  uploadFile
} from '../../../api/index.js'
import { BASE_URL } from '../../../api/frontApikit.js'
import { filterRecentChartData, formatTime, safeParseJson } from '../../../utils/index.js'

const props = defineProps({
  patientId: { type: [String, Number], default: '' }
})

const COLOR_ORANGE = '#f97316'
const COLOR_BLUE = '#6366f1'
const COLOR_GREEN = '#10b981'
const COLOR_AMBER = '#f59e0b'

const MEAL_TYPE_TEXT = {
  BREAKFAST: '早餐',
  LUNCH: '午餐',
  DINNER: '晚餐',
  SNACK: '加餐',
  MORNING: '早餐',
  NOON: '午餐',
  EVENING: '晚餐'
}

const loading = ref(false)
const latest = ref(null)
const trend = ref([])
const allPhotoList = ref([])
const photoVisible = ref(false)
const viewerVisible = ref(false)
const viewerIndex = ref(0)
const uploading = ref(false)
const uploadInput = ref(null)
const ALLOWED_IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp']
const MAX_SIZE = 20 * 1024 * 1024

const lineRef = ref(null)
const proteinRef = ref(null)
const fatRef = ref(null)
const vitaminRef = ref(null)
const chartRefs = { line: lineRef, protein: proteinRef, fat: fatRef, vitamin: vitaminRef }
const charts = {}
const observers = []

const barConfigs = [
  { key: 'protein', title: '近7天蛋白质(g)', color: COLOR_BLUE, unit: 'g' },
  { key: 'fat', title: '近7天脂肪(g)', color: COLOR_AMBER, unit: 'g' },
  { key: 'vitamin', title: '近7天维生素', color: COLOR_GREEN, unit: '' }
]

const isEmpty = (value) => value === undefined || value === null || value === ''

const metricValue = (value) => (isEmpty(value) ? '-' : value)
const mealText = (value) => MEAL_TYPE_TEXT[value] || value || ''

const resolveFileUrl = (url) => {
  if (!url) return ''
  if (/^https?:\/\//.test(url)) return url
  return `${BASE_URL}${url.startsWith('/') ? url : `/${url}`}`
}

const formatDateParam = (date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const shortDate = (value) => (value ? String(value).slice(5, 10) : '')
const dayText = (value) => {
  if (!value) return ''
  const d = new Date(value)
  if (isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const pick = (source, keys) => {
  for (const key of keys) {
    if (!isEmpty(source?.[key])) return source[key]
  }
  return ''
}

function normalizeTrendItem(raw = {}) {
  let metrics = {}
  let attachments = []
  try {
    metrics = JSON.parse(raw.metricsJson || '{}')
    attachments = JSON.parse(raw.attachmentsJson || '[]')
  } catch {
    metrics = {}
    attachments = []
  }
  const time = raw.createTime || ''
  return {
    date: raw.recordDate,
    axisDate: raw.recordDate ? raw.recordDate.slice(5) : '',
    calorie: metrics.calories ?? null,
    protein: metrics.protein ?? null,
    fat: metrics.fat ?? null,
    vitamin: metrics.vitamin ?? null,
    mealType: mealText(raw.mealType || ''),
    attachments,
    time,
    updateTime: raw.updateTime || '',
    dishText: raw.dishes || ''
  }
}

function normalizeLatest(raw = {}) {
  let metrics = {}
  try {
    metrics = JSON.parse(raw.metricsJson || '{}')
  } catch {
    metrics = {}
  }
  return {
    recordDate: dayText(pick(raw, ['recordDate', 'createTime'])),
    mealType: mealText(pick(raw, ['mealType'])),
    dishes: pick(raw, ['dishes', 'foodDesc']),
    createTime: pick(raw, ['createTime', 'recordTime']),
    updateTime: pick(raw, ['updateTime']),
    mealCalorie: pick(raw, ['mealCalorie']),
    calorie: metrics.calories ?? null,
    protein: metrics.protein ?? null,
    fat: metrics.fat ?? null,
    vitamin: metrics.vitamin ?? null
  }
}

const normalizePhoto = (raw, fallback = {}) => {
  // attachmentsJson 既可能是 URL 字符串，也可能是 { url } / { photoUrl } 对象
  if (typeof raw === 'string') {
    raw = { photoUrl: raw }
  }
  if (!raw || typeof raw !== 'object') return null
  const url = resolveFileUrl(pick(raw, ['photoUrl', 'imageUrl', 'url']))
  if (!url) return null
  const time = pick(raw, ['createTime', 'recordTime', 'time']) || fallback.createTime || ''
  const attachmentCalorie = pick(raw, ['mealCalorie', 'calorie', 'calories'])
  const recordCalorie = fallback.calorie ?? fallback.mealCalorie ?? ''
  return {
    url,
    mealType: mealText(pick(raw, ['mealType']) || fallback.mealType),
    dishes: pick(raw, ['dishes', 'foodDesc', 'description']) || fallback.dishes || '',
    time,
    date: dayText(time),
    calorie: attachmentCalorie !== '' ? attachmentCalorie : recordCalorie
  }
}

const normalizeDiet = (diet = {}) => {
  const latestRaw = diet.latest && Object.keys(diet.latest).length ? diet.latest : null
  let nextLatest = null

  if (latestRaw) {
    nextLatest = normalizeLatest(latestRaw)
  }

  const rawTrend = Array.isArray(diet.trend) ? diet.trend : []
  let nextTrend = rawTrend.map(normalizeTrendItem)
  // 趋势去重：同一天保留最新；照片走独立全量接口，与图表过滤完全隔离
  nextTrend.sort((a, b) => {
    const ta = new Date(a.time || 0)
    const tb = new Date(b.time || 0)
    return tb - ta
  })
  const dayMap = new Map()
  nextTrend.forEach(item => {
    const d = dayText(item.time) || item.date
    if (!d) return
    if (!dayMap.has(d)) dayMap.set(d, item)
  })
  nextTrend = Array.from(dayMap.values()).sort((a, b) => {
    const ta = new Date(a.time || 0)
    const tb = new Date(b.time || 0)
    return ta - tb
  })

  return { latest: nextLatest, trend: filterRecentChartData(nextTrend) }
}

// 从一条 NUTRITION 健康记录中提取照片（attachmentsJson 兼容字符串数组 / 对象数组 / 已解析数组）
const extractPhotosFromRecord = (record = {}) => {
  const attachments = safeParseJson(record.attachmentsJson, [])
  const list = Array.isArray(attachments) ? attachments : []
  const metrics = safeParseJson(record.metricsJson, {}) || {}
  const fallback = {
    mealType: record.mealType,
    dishes: record.dishes,
    createTime: record.createTime,
    mealCalorie: record.mealCalorie,
    calorie: metrics.calories ?? record.mealCalorie ?? ''
  }
  // console.log(fallback)
  const photos = []
  list.forEach((item) => {
    const photo = normalizePhoto(item, fallback)
    if (photo) photos.push(photo)
  })
  return photos
}

const normalizePhotoRecords = (response) => {
  const records = Array.isArray(response)
    ? response
    : Array.isArray(response?.list)
      ? response.list
      : Array.isArray(response?.records)
        ? response.records
        : []
  const photos = []
  records
    .filter((item) => !item?.type || String(item.type).toUpperCase() === 'NUTRITION')
    .forEach((item) => photos.push(...extractPhotosFromRecord(item)))
  // 按 url 去重，时间倒序
  const unique = Array.from(new Map(photos.map((photo) => [photo.url, photo])).values())
  unique.sort((a, b) => new Date(b.time || 0) - new Date(a.time || 0))
  return unique
}

const last3DayPhotoCount = computed(() => {
  const now = new Date()
  const threeDayAgo = new Date(now)
  threeDayAgo.setDate(now.getDate() - 3)
  return allPhotoList.value.filter(p => {
    const t = new Date(p.time || 0)
    return !isNaN(t.getTime()) && t >= threeDayAgo
  }).length
})

const photoList = computed(() => {
  return allPhotoList.value.slice(0, 4)
})

// 查看照片弹窗仅展示近 7 天（含今天，向前 6 天）的照片
const recentPhotoList = computed(() => {
  const now = new Date()
  const start = new Date(now)
  start.setDate(now.getDate() - 6)
  start.setHours(0, 0, 0, 0)
  return allPhotoList.value.filter((photo) => {
    const t = new Date(photo.time || 0)
    return !Number.isNaN(t.getTime()) && t >= start
  })
})

const metricCards = computed(() => {
  if (!latest.value) return []
  return [
    { label: '热量', value: metricValue(latest.value.calorie), unit: 'kcal', color: COLOR_ORANGE },
    { label: '蛋白质', value: metricValue(latest.value.protein), unit: 'g', color: COLOR_BLUE },
    { label: '脂肪', value: metricValue(latest.value.fat), unit: 'g', color: COLOR_AMBER },
    { label: '维生素', value: metricValue(latest.value.vitamin), unit: '', color: COLOR_GREEN }
  ]
})

const photoGroups = computed(() => {
  const map = new Map()
  recentPhotoList.value.forEach((photo) => {
    const key = photo.date || '未标注日期'
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(photo)
  })
  return Array.from(map.entries()).map(([date, items]) => ({ date, items }))
})

const viewerUrls = computed(() => recentPhotoList.value.map((item) => item.url))

const openPhoto = (index) => {
  viewerIndex.value = index
  viewerVisible.value = true
}

const buildWindow = () => {
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - 6)
  return { from: formatDateParam(from), to: formatDateParam(to) }
}

const fetchPhotos = async () => {
  // 照片走独立全量健康记录接口，不受 7 天图表窗口 / 按天去重影响
  const response = await getPatientHealthRecordsById(String(props.patientId), { type: 'NUTRITION' })
  return normalizePhotoRecords(response)
}

const fetchSummary = async () => {
  if (!props.patientId) {
    latest.value = null
    trend.value = []
    allPhotoList.value = []
    return
  }
  loading.value = true
  try {
    const { from, to } = buildWindow()
    const [summaryResult, photoResult] = await Promise.allSettled([
      getPatientHealthSummaryById(String(props.patientId), { from, to }),
      fetchPhotos()
    ])
    if (summaryResult.status === 'fulfilled') {
      const normalized = normalizeDiet(summaryResult.value?.diet || {})
      latest.value = normalized.latest
      trend.value = normalized.trend
    } else {
      latest.value = null
      trend.value = []
    }
    allPhotoList.value = photoResult.status === 'fulfilled' ? photoResult.value : []
  } catch (err) {
    console.error('fetch error', err)
    latest.value = null
    trend.value = []
    allPhotoList.value = []
  } finally {
    loading.value = false
    await nextTick()
    renderCharts()
  }
}

const triggerUpload = () => {
  uploadInput.value?.click()
}

const onUploadChange = (event) => {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  const ext = String(file.name || '').split('.').pop().toLowerCase()
  if (!ALLOWED_IMAGE_EXTS.includes(ext)) {
    ElMessage.error('仅支持 JPG、PNG、GIF、WEBP 图片')
    return
  }
  if (file.size > MAX_SIZE) {
    ElMessage.error('图片不能超过 20MB')
    return
  }
  uploadDietPhoto(file)
}

const uploadDietPhoto = async (file) => {
  if (uploading.value) return
  uploading.value = true
  try {
    // 先上传文件本体拿 URL，再以 NUTRITION 健康记录落库，附件随 attachmentsJson 持久化
    const url = await uploadFile(file, 'meal')
    const attachments = [{ url, fileName: file.name, photoUrl: url }]
    await createPatientHealthRecordById(String(props.patientId), {
      type: 'NUTRITION',
      recordDate: formatDateParam(new Date()),
      attachmentsJson: JSON.stringify(attachments)
    })
    ElMessage.success('饮食照片上传成功')
    allPhotoList.value = await fetchPhotos()
  } catch (err) {
    ElMessage.error(err?.message || '上传失败，请稍后重试')
  } finally {
    uploading.value = false
  }
}

const axisLabelStyle = { color: '#6b7280' }
const splitLine = { lineStyle: { type: 'dashed', color: '#eef0f4' } }

const renderLineChart = () => {
  const el = chartRefs.line.value
  if (!el || !trend.value.length) return
  charts.line?.dispose()
  charts.line = echarts.init(el)
  charts.line.setOption({
    grid: { left: 54, right: 22, top: 26, bottom: 34 },
    tooltip: { trigger: 'axis', valueFormatter: (value) => `${value ?? '-'} kcal` },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: trend.value.map((item) => item.axisDate),
      axisLine: { lineStyle: { color: '#d1d5db' } },
      axisTick: { show: false },
      axisLabel: { color: '#6b7280', fontSize: 11 }
    },
    yAxis: {
      type: 'value',
      scale: true,
      splitLine: { lineStyle: { type: 'dashed', color: '#f3f4f6' } },
       axisLine: { lineStyle: { color: '#d1d5db' } },
      axisTick: { show: false },
       axisLabel: { color: '#6b7280', fontSize: 11 }
    },
    series: [
      {
        name: '热量(kcal)',
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 7,
        connectNulls: false,
        data: trend.value.map((item) => item.calorie),
        itemStyle: { color: COLOR_ORANGE },
        lineStyle: { color: COLOR_ORANGE, width: 2.5 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(249,115,22,0.18)' },
            { offset: 1, color: 'rgba(249,115,22,0.02)' }
          ])
        }
      }
    ]
  })
}

const renderBarChart = (key, color, unit) => {
  const el = chartRefs[key].value
  if (!el || !trend.value.length) return
  charts[key]?.dispose()
  charts[key] = echarts.init(el)
  charts[key].setOption({
    grid: { left: 46, right: 14, top: 22, bottom: 30 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (value) => `${value ?? '-'} ${unit}`
    },
    xAxis: {
      type: 'category',
      data: trend.value.map((item) => item.axisDate),
      axisLine: { lineStyle: { color: '#d1d5db' } },
      axisTick: { show: false },
      axisLabel: axisLabelStyle
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine,
      axisLabel: axisLabelStyle
    },
    series: [
      {
        type: 'bar',
        barWidth: 25,
        data: trend.value.map((item) => item[key]),
        itemStyle: { color, borderRadius: [4, 4, 0, 0] }
      }
    ]
  })
}

const renderCharts = () => {
  if (!trend.value.length) {
    Object.values(charts).forEach((chart) => chart?.dispose())
    Object.keys(charts).forEach((key) => delete charts[key])
    return
  }
  renderLineChart()
  barConfigs.forEach((config) => renderBarChart(config.key, config.color, config.unit))
  observers.splice(0).forEach((observer) => observer.disconnect())
  Object.keys(chartRefs).forEach(observeChart)
}

const observeChart = (key) => {
  const el = chartRefs[key].value
  if (!el) return
  const observer = new ResizeObserver(() => charts[key]?.resize())
  observer.observe(el)
  observers.push(observer)
}

watch(
  () => props.patientId,
  () => fetchSummary()
)

onMounted(() => {
  fetchSummary()
})

onBeforeUnmount(() => {
  observers.forEach((observer) => observer.disconnect())
  Object.values(charts).forEach((chart) => chart?.dispose())
})
</script>

<template>
  <div v-loading="loading" class="diet-panel">
    <div class="flex-between">
      <div class="title-wrap">
        <div class="panel-title">最近饮食照片</div>
        <div class="panel-sub">近 3 天 · 共 {{ last3DayPhotoCount }} 张 · 展示最近 4 张</div>
      </div>
      <div class="btn-group">
        <el-button :icon="UploadFilled" plain :loading="uploading" @click="triggerUpload">
          上传饮食照片
        </el-button>
        <el-button plain type="primary" :icon="View" @click="photoVisible = true">
          查看饮食照片
        </el-button>
      </div>
    </div>
    <input ref="uploadInput" type="file" accept="image/*" class="hidden-input" @change="onUploadChange">
    <el-empty v-if="!allPhotoList.length" description="暂无饮食照片" :image-size="80" />

    <div v-else class="photo-card-wrap">


      <div v-for="(item, idx) in photoList" :key="idx" class="photo-card">
        <img :src="item.url" alt="" class="photo-img" />
        <!-- <span class="meal-tag">{{ item.mealType }}</span> -->
        <div class="desc">{{ item.dishes }}</div>
        <div class="cal-text">{{ item.calorie ?? '-' }} kcal</div>
        <div class="font-info">{{ item.time ? formatTime(item.time) : '-' }}</div>
      </div>

    </div>

    <div class="metric-grid">
      <div v-for="metric in metricCards" :key="metric.label" class="metric-block">
        <div class="metric-label">{{ metric.label }}</div>
        <div class="metric-value" :style="{ color: metric.color }">
          {{ metric.value }}
          <small v-if="metric.unit"> {{ metric.unit }}</small>
        </div>
      </div>
    </div>

    <section class="panel-card">
      <h2 class="card-title">近7天热量趋势</h2>
      <el-empty v-if="!loading && !trend.length" description="暂无热量趋势数据" :image-size="80" />
      <div v-else ref="lineRef" class="chart chart-line"></div>
    </section>

    <div class="bar-grid">
      <section v-for="config in barConfigs" :key="config.key" class="panel-card">
        <h2 class="card-title">{{ config.title }}</h2>
        <el-empty v-if="!loading && !trend.length" description="暂无数据" :image-size="70" />
        <div v-else :ref="(el) => (chartRefs[config.key].value = el)" class="chart chart-bar"></div>
      </section>
    </div>

    <el-dialog v-model="photoVisible" title="饮食照片记录" width="640px" append-to-body destroy-on-close>
      <p class="dialog-sub">近 7 天照片，按时间倒序展示，共 {{ recentPhotoList.length }} 张</p>
      <el-empty v-if="!recentPhotoList.length" description="近 7 天暂无饮食照片" :image-size="80" />
      <div v-else class="photo-groups">
        <div v-for="group in photoGroups" :key="group.date" class="photo-group">
          <div class="date-divider">{{ group.date }}</div>
          <div class="photo-grid">
            <div v-for="(photo, idx) in group.items" :key="idx" class="photo-card"
              :style="{ backgroundImage: `url(${photo.url})` }" @click="openPhoto(recentPhotoList.indexOf(photo))">
              <span v-if="photo.mealType" class="meal-tag">{{ photo.mealType }}</span>
              <div class="photo-mask">
                <div class="photo-dishes">{{ photo.dishes || '-' }}</div>
                <div class="photo-bottom">
                  <span>{{ photo.time ? formatTime(photo.time) : '-' }}</span>
                  <span v-if="photo.calorie" class="photo-calorie">{{ photo.calorie }} kcal</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </el-dialog>

    <el-image-viewer v-if="viewerVisible" :url-list="viewerUrls" :initial-index="viewerIndex" hide-on-click-modal
      teleported @close="viewerVisible = false" />
  </div>
</template>

<style scoped>
.diet-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.hidden-input {
  display: none;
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

.flex-between {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.btn-group {
  display: flex;
  gap: 8px;
}

.title-wrap .title {
  font-size: 14px;
}

.title-wrap .sub-title {
  font-size: 12px;
  color: #9ca3af;
}

.photo-card-wrap {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  min-height: 120px;
  align-items: center;
  justify-items: center;
}

.photo-card {
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  width: 100%;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}

.photo-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.photo-card .meal-tag {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 2;
  padding: 3px 10px;
  border-radius: 999px;
  background: #f97316;
  color: #fff;
  font-size: 12px;
  font-weight: 600;
}

.photo-card .desc,
.photo-card .cal-text,
.photo-card .font-info {
  position: absolute;
  left: 12px;
  color: #fff;
  font-size: 12px;
}

.photo-card .desc {
  bottom: 44px;
}

.photo-card .cal-text {
  bottom: 24px;
  color: rgb(249, 115, 22);
  font-weight: 700;
}

.photo-card .font-info {
  bottom: 8px;
  color: #e5e7eb;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}

.metric-block {
  padding: 14px 10px;
  border-radius: 10px;
  background: #f9fafb;
  text-align: center;
}

.metric-label {
  font-size: 12px;
  color: #9ca3af;
}

.metric-value {
  margin-top: 6px;
  font-size: 18px;
  font-weight: 700;
}

.metric-value small {
  margin-left: 2px;
  font-size: 12px;
  font-weight: 400;
}

.chart {
  width: 100%;
}

.chart-line {
  height: 280px;
}

.chart-bar {
  height: 240px;
}

.bar-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.dialog-sub {
  margin: 0 0 14px;
  font-size: 13px;
  color: #9ca3af;
}

.date-divider {
  text-align: center;
  font-size: 13px;
  color: #6b7280;
  margin-bottom: 12px;
}

.photo-group+.photo-group {
  margin-top: 16px;
}

.photo-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.photo-mask {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 22px 10px 8px;
  background: linear-gradient(180deg, rgba(17, 24, 39, 0) 0%, rgba(17, 24, 39, 0.72) 100%);
  color: #fff;
  font-size: 12px;
}

.photo-dishes {
  font-weight: 600;
  margin-bottom: 4px;
}

.photo-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  color: #e5e7eb;
}

.photo-calorie {
  color: #f97316;
  font-weight: 700;
}

.panel-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: #111827;
}

.panel-sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: #9ca3af;
}

@media (max-width: 900px) {
  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .bar-grid {
    grid-template-columns: 1fr;
  }

  .photo-card-wrap {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
