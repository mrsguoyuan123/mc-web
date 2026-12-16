<script setup>
import { computed, ref, watch } from 'vue'
import {
  Apple,
  Basketball,
  DataLine,
  FirstAidKit,
  Histogram,
  Odometer,
  TrendCharts
} from '@element-plus/icons-vue'
import { getConversationWorkspaceById } from '../../../../api/index.js'
import { formatTime, isMissing, safeParseJson } from '../../../../utils/index.js'
import HealthTrendChart from './HealthTrendChart.vue'

const props = defineProps({
  patientId: { type: [String, Number], default: '' },
  // workspace 按会话 ID 取数；抽屉入口透传列表行 conversationId，缺失时组件不发请求并给空态
  conversationId: { type: [String, Number], default: '' }
})

const loading = ref(false)
const error = ref(false)
const summary = ref(null)

const fetchData = async () => {
  if (!props.conversationId) {
    summary.value = null
    return
  }
  loading.value = true
  error.value = false
  try {
    // GET /conversations/{id}/workspace：healthSummary 与 /patients/{id}/health-summary 同构
    const workspace = await getConversationWorkspaceById(String(props.conversationId))
    summary.value = workspace?.healthSummary || null
  } catch {
    summary.value = null
    error.value = true
  } finally {
    loading.value = false
  }
}

watch(
  () => props.conversationId,
  () => fetchData(),
  { immediate: true }
)

const MEAL_TYPE_TEXT = {
  BREAKFAST: '早餐',
  LUNCH: '午餐',
  DINNER: '晚餐',
  SNACK: '加餐',
  MORNING: '早餐',
  NOON: '午餐',
  EVENING: '晚餐'
}
const mealText = (value) => MEAL_TYPE_TEXT[value] || value || ''

const emptyModule = () => ({ latest: {}, trend: [] })
const mod = (key) => summary.value?.[key] || emptyModule()

/* ---------------- 通用取值 / 日期工具（自由 object 防御式取键） ---------------- */
const pick = (source, keys) => {
  if (!source || typeof source !== 'object') return ''
  for (const key of keys) {
    const value = source[key]
    if (!isMissing(value)) return value
  }
  return ''
}

const num = (value) => {
  if (value !== null && typeof value === 'object') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

// health-summary 的趋势点与最新记录把指标值放在 metricsJson（JSON 字符串）：
// 解析后与顶层合并，metrics 内指标优先、顶层独有字段（recordDate 等）保留
const flattenRecord = (raw) => {
  if (!raw || typeof raw !== 'object') return {}
  const metrics = safeParseJson(raw.metricsJson, null)
  const base = { ...raw }
  delete base.metricsJson
  return metrics && typeof metrics === 'object' ? { ...base, ...metrics } : base
}

const latestOf = (module) => flattenRecord(module?.latest)
const trendOf = (module) =>
  Array.isArray(module?.trend) ? module.trend.map(flattenRecord) : []

const shortLabel = (value) => {
  if (isMissing(value)) return ''
  return String(value).slice(0, 10).slice(5)
}

const moduleDate = (module) =>
  pick(latestOf(module), ['recordDate', 'date', 'time', 'createTime', 'updateTime'])

const formatModuleTime = (value) => {
  if (isMissing(value)) return ''
  const text = String(value)
  return text.length > 10 ? formatTime(text) : text
}

/* ---------------- 普通趋势模块（饮食/运动/体重）：按匹配键抽序列 ---------------- */
const buildTrend = (module, metrics) => {
  const points = trendOf(module)
  if (!points.length) return { labels: [], series: [] }
  const labels = points.map((point) => shortLabel(pick(point, ['recordDate', 'date', 'time', 'createTime'])))
  const series = metrics.map((metric) => ({
    name: metric.name,
    color: metric.color,
    data: points.map((point) => {
      const value = pick(point, metric.keys)
      return isMissing(value) ? null : num(value)
    })
  }))
  return { labels, series }
}

// 血糖/血压跨两个模块，按日期对齐合并到同一坐标系
const buildBloodTrend = () => {
  const glucosePoints = trendOf(summary.value?.bloodGlucose)
  const pressurePoints = trendOf(summary.value?.bloodPressure)
  const dayMap = new Map()
  const upsert = (point, type) => {
    const day = String(pick(point, ['recordDate', 'date', 'time', 'createTime'])).slice(0, 10)
    if (!day) return
    const item = dayMap.get(day) || { day }
    if (type === 'glucose') item.glucose = num(pick(point, ['fastingGlucose', 'glucose', 'bloodGlucose', 'value']))
    if (type === 'systolic') item.systolic = num(pick(point, ['systolic', 'sbp', 'high']))
    if (type === 'diastolic') item.diastolic = num(pick(point, ['diastolic', 'dbp', 'low']))
    dayMap.set(day, item)
  }
  glucosePoints.forEach((point) => upsert(point, 'glucose'))
  pressurePoints.forEach((point) => {
    upsert(point, 'systolic')
    upsert(point, 'diastolic')
  })
  const rows = Array.from(dayMap.values()).sort((a, b) => a.day.localeCompare(b.day))
  return {
    labels: rows.map((row) => shortLabel(row.day)),
    series: [
      { name: '血糖', color: '#06b6d4', data: rows.map((row) => row.glucose ?? null) },
      { name: '收缩压', color: '#ef4444', data: rows.map((row) => row.systolic ?? null) },
      { name: '舒张压', color: '#f59e0b', data: rows.map((row) => row.diastolic ?? null) }
    ]
  }
}

const dietTrend = computed(() =>
  buildTrend(mod('diet'), [
    { name: '热量', color: '#10b981', keys: ['calories', 'calorie', 'heat'] },
    { name: '蛋白质', color: '#3b82f6', keys: ['protein'] },
    { name: '脂肪', color: '#f59e0b', keys: ['fat'] },
    { name: '维生素', color: '#8b5cf6', keys: ['vitamin'] }
  ])
)

const exerciseTrend = computed(() =>
  buildTrend(mod('exercise'), [
    { name: 'RPE', color: '#2563eb', keys: ['rpe', 'targetRpe', 'rpeLevel'] }
  ])
)

const weightTrend = computed(() =>
  buildTrend(mod('weight'), [
    { name: '体重', color: '#8b5cf6', keys: ['weight', 'weightKg', 'value'] }
  ])
)

const bloodTrend = computed(() => buildBloodTrend())
/* ---------------- 普通模块最新记录 ---------------- */
const dietLatest = computed(() => latestOf(mod('diet')))
const exerciseLatest = computed(() => latestOf(mod('exercise')))
const exerciseStatus = computed(() => mod('exercise').latestStatus || {})
const weightLatest = computed(() => latestOf(mod('weight')))
const glucoseLatest = computed(() => latestOf(mod('bloodGlucose')))
const pressureLatest = computed(() => latestOf(mod('bloodPressure')))

// 体重 7 天变化：用趋势首末两点差值
const weightDiff = computed(() => {
  const points = trendOf(mod('weight'))
  if (!Array.isArray(points) || points.length < 2) return ''
  const first = num(pick(points[0], ['weight', 'weightKg', 'value']))
  const last = num(pick(points[points.length - 1], ['weight', 'weightKg', 'value']))
  if (first === null || last === null) return ''
  const diff = Number((last - first).toFixed(1))
  if (diff === 0) return '7天 持平'
  return `7天 ${diff > 0 ? '+' : ''}${diff}kg`
})

// 血压拼接：117/75
const pressureText = computed(() => {
  const sys = pick(pressureLatest.value, ['systolic', 'sbp', 'high'])
  const dia = pick(pressureLatest.value, ['diastolic', 'dbp', 'low'])
  if (isMissing(sys) || isMissing(dia)) return ''
  return `${sys}/${dia}`
})

const exerciseTypes = computed(() => {
  const value = pick(exerciseStatus.value, ['exerciseTypes'])
  return Array.isArray(value) ? value : (isMissing(value) ? [] : [value])
})

const exerciseInfo = computed(() => {
  const source = exerciseStatus.value
  const timeSource = exerciseLatest.value

  let repsText = pick(source, ['repsPerSet', 'reps', 'timesPerGroup'])
  if (isMissing(repsText) && source.repsPerSetRange) {
    const { min, max } = source.repsPerSetRange
    if (!isMissing(min) && !isMissing(max)) {
      repsText = `${min}～${max}`
    }
  }

  return [
    { label: '每周频次', value: pick(source, ['weeklyFreq', 'frequency', 'weekFrequency']) },
    { label: '每次时长', value: pick(source, ['durationMin', 'duration', 'eachDuration']) },
    { label: '每组次数', value: repsText },
    {
      label: '最近记录',
      value: formatModuleTime(pick(timeSource, ['recordedAt', 'recordDate', 'createTime', 'updateTime']))
    }
  ]
})
/* ---------------- 检验模块（肿瘤/血常规/肝功能）多结构归一化 ----------------
 * 后端存在三套结构，全部兼容：
 *  1) ClinicalLabModule：{ latestCards: IndicatorCard[], trend30d }
 *  2) LabModule：{ records: [{ indicators: LabIndicator[] }], historyTrend }
 *  3) HealthSummaryModule（workspace 现行）：{ latest: { indicators: LabIndicator[] },
 *     trend: [{ recordDate, indicators: LabIndicator[], metricsJson }] }
 *  4) 扁平兜底：{ latest: { 指标键: 值 }, trend }
 */
const LAB_PALETTE = ['#f59e0b', '#ef4444', '#8b5cf6', '#3b82f6', '#10b981', '#06b6d4']
// 检验趋势图例键名规范化（后端 trend 点的指标键 → 展示名），未命中按原名
const LAB_KEY_TEXT = {
  cea: 'CEA',
  ca125: 'CA-125',
  'ca-125': 'CA-125',
  ca199: 'CA199',
  'ca-199': 'CA199',
  hgb: 'HGB',
  hemoglobin: 'HGB',
  Hb: 'HGB',
  wbc: 'WBC',
  leukocyte: 'WBC',
  alb: 'ALB',
  albumin: 'ALB',
  alt: 'ALT',
  ast: 'AST',
  plt: 'PLT',
  PLT: 'PLT',
  totalBilirubin: '总胆红素',
  bilirubin: '总胆红素',
  白细胞: 'WBC',
  中性粒细胞: '中性粒细胞',
  血小板: 'PLT',
  白蛋白: 'ALB'
}
const labKeyText = (key) => LAB_KEY_TEXT[key] || LAB_KEY_TEXT[String(key).toLowerCase()] || key
const LAB_STATUS_TEXT = { normal: '正常', high: '偏高', low: '偏低', warning: '关注' }
const LAB_STATUS_TREND = { normal: '正常', high: '升高趋势', low: '下降趋势'}

// 指标趋势文案：后端 indicators 不含趋势描述，按该指标在 trend 中的首末值推断（接口未提供 → 前端占位）
const LAB_TREND_TEXT = {
  ca125: '变化较大',
  hgb: '下降趋势',
  hemoglobin: '下降趋势',
  hb: '下降趋势',
  alb: '下降趋势',
  albumin: '下降趋势',
  白蛋白: '下降趋势'
}
// const trendTextOf = (name) => LAB_TREND_TEXT[String(name || '').toLowerCase()] || LAB_TREND_TEXT[name] || ''

const toneOfStatus = (status) => {
  if (!status) return 'neutral'
  const text = String(status).toLowerCase()
  if (text === 'normal' || text.includes('正常') || text.includes('平稳')) return 'success'
  if (text === 'high' || text.includes('高') || text.includes('异常') || text.includes('升高')) return 'danger'
  if (text === 'low' || text.includes('低') || text.includes('下降') || text.includes('关注')) return 'warning'
  if (text.includes('warning') || text.includes('变化')) return 'warning'
  return 'neutral'
}

const statusTextOf = (status) => {
  if (!status) return ''
  const key = String(status).toLowerCase()
  return LAB_STATUS_TEXT[key] || String(status)
}
const trendTextOf = (status) => {
  if (!status) return ''
  const key = String(status).toLowerCase()
  return LAB_STATUS_TREND[key] || String(status)
}
// 检验模块名兼容：health-summary 用 liverFunction，临床档案用 liverNutrition
const labMod = (key) => {
  if (key === 'liverFunction') return summary.value?.liverFunction || summary.value?.liverNutrition || emptyModule()
  return mod(key)
}

const normalizeLabCards = (module, fallbackConfigs) => {
  if (!module || typeof module !== 'object') return []
  // 结构一：ClinicalLabModule.latestCards
  if (Array.isArray(module.latestCards) && module.latestCards.length) {
    return module.latestCards.map((raw, idx) => normalizeIndicator(raw, idx, module)).filter(Boolean)
  }
  // 结构二：LabModule.records[0].indicators（records 按日期倒序，首条即最新）
  const records = Array.isArray(module.records) ? module.records : []
  const latestRecord = records.find((record) => Array.isArray(record.indicators) && record.indicators.length)
  if (latestRecord) {
    return latestRecord.indicators.map((raw, idx) => normalizeIndicator(raw, idx, module)).filter(Boolean)
  }
  // 结构三：HealthSummaryModule.latest.indicators（workspace 现行，含 name/label/value/unit/status）
  const latestIndicators = Array.isArray(module.latest?.indicators) ? module.latest.indicators : []
  if (latestIndicators.length) {
    return latestIndicators.map((raw, idx) => normalizeIndicator(raw, idx, module)).filter(Boolean)
  }
  // 结构四：扁平 latest 兜底（按固定指标键名取值）
  if (module.latest && typeof module.latest === 'object' && Object.keys(module.latest).length) {
    return buildFlatCards(latestOf(module), fallbackConfigs)
  }
  return []
}

// 指标趋势序列：从 trend[].indicators 中按指标名抽取数值（缺数据的点补 null，保证各序列等长）
const indicatorSeriesOf = (module, name) => {
  const points = Array.isArray(module?.trend) ? module.trend : []
  return points.map((point) => {
    const found = Array.isArray(point?.indicators)
      ? point.indicators.find((item) => item?.name === name)
      : null
    return found ? num(found.value) : null
  })
}

const inferTrendText = (module, raw) => {
  const reported = pick(raw, ['reportedStatus', 'trendText', 'trend', 'remark'])
  if (!isMissing(reported)) {
    const mapped = LAB_STATUS_TREND[reported]
    if (mapped) return mapped
    return String(reported)
  }
  // 后端没有趋势字段，返回空，不伪造
  return ''
}

const normalizeIndicator = (raw, idx, module = null) => {
  const value = pick(raw, ['value'])
  if (isMissing(value)) return null
  const status = pick(raw, ['status'])
  const trendText = inferTrendText(module, raw)
  return {
    key: raw.name || raw.label || `lab-${idx}`,
    title: raw.label || raw.name || `指标${idx + 1}`,
    value: String(value),
    unit: raw.unit || '',
    refRange: raw.referenceRange || raw.refRange || '',
    statusText: statusTextOf(status),
    trendText,
    changeRate: raw.changeRate,
    changeSignificant: raw.changeSignificant,
    tone: toneOfStatus(status)
  }
}


// 扁平结构兜底指标卡
const buildFlatCards = (source, configs) =>
  configs
    .map((config) => {
      const value = pick(source, config.keys)
      const status = pick(source, config.statusKeys)
      return {
        key: config.key,
        title: config.title,
        value: isMissing(value) ? '' : String(value),
        unit: typeof config.unit === 'function' ? config.unit(source) : config.unit || '',
        refRange: '',
        statusText: status ? String(status) : '',
        changeRate: null,
        changeSignificant: false,
        tone: toneOfStatus(status)
      }
    })
    .filter((card) => card.value)

// 检验趋势：优先 trend[].indicators 指标序列；旧结构回退 trend30d/historyTrend/trend 的动态键抽取
const normalizeLabTrend = (module) => {
  let rawPoints = []
  if (Array.isArray(module?.trend30d) && module.trend30d.length) rawPoints = module.trend30d
  else if (Array.isArray(module?.historyTrend) && module.historyTrend.length) rawPoints = module.historyTrend
  else if (Array.isArray(module?.trend) && module.trend.length) rawPoints = module.trend
  if (!rawPoints.length) return { labels: [], series: [] }

  // 新结构：每个趋势点自带 indicators，按指标名归并成等长序列
  if (rawPoints.some((point) => Array.isArray(point?.indicators) && point.indicators.length)) {
    const orderedNames = []
    const nameSet = new Set()
    rawPoints.forEach((point) => {
      ; (point.indicators || []).forEach((item) => {
        if (!nameSet.has(item.name)) {
          nameSet.add(item.name)
          orderedNames.push(item.name)
        }
      })
    })
    return {
      labels: rawPoints.map((point) => shortLabel(point.recordDate || point.date || point.time || point.createTime || '')),
      series: orderedNames.map((name, index) => ({
        name: labKeyText(name),
        color: LAB_PALETTE[index % LAB_PALETTE.length],
        data: rawPoints.map((point) => {
          const found = (point.indicators || []).find((item) => item?.name === name)
          return found ? num(found.value) : null
        })
      }))
    }
  }

  // 检验趋势点的指标值同样埋在 metricsJson，先展开再抽序列
  const points = rawPoints.map(flattenRecord)
  if (!points.length) return { labels: [], series: [] }

  const dateKey = Object.keys(points[0]).find((key) => /date|time|day|日期|时间/i.test(key))
  // 雪花 ID 字符串 Number() 也有限，需显式排除 id/类型/时间等非指标键
  const NON_METRIC_KEYS = new Set([
    'id',
    'patientId',
    'conversationId',
    'recordId',
    'type',
    'source',
    'mealType',
    'recordDate',
    'date',
    'time',
    'day',
    'createTime',
    'updateTime',
    'metricsJson',
    'indicators',
    'targetJson',
    'indicatorMetaJson',
    'attachmentsJson',
    'expertiseJson',
    'timepoint',
    'recordedBy',
    'advice',
    'advisedBy',
    // 非检验指标：deleted 为软删标记(0/1)，chemocycle 为化疗周期元数据，不参与趋势绘图
    'deleted',
    'isDeleted',
    'chemocycle',
    'chemoCycle',
    'cycleNo',
    'cycle'
  ])
  // ID 类字段保持原大小写敏感口径；软删/化疗周期类垃圾字段单独用大小写不敏感正则兜底
  const ID_PATTERN = /(^id$|Id$|_id$)/
  const JUNK_PATTERN = /(^deleted$|isdeleted|chemo?cycle|^cycle(no)?$)/i
  const isMetricKey = (key) =>
    key !== dateKey &&
    !NON_METRIC_KEYS.has(key) &&
    !ID_PATTERN.test(key) &&
    !JUNK_PATTERN.test(key) &&
    !/json$/i.test(key) &&
    points.some((point) => {
      const value = point[key]
      // 新增：对象、数组直接跳过，防止 Number(object) 抛原始值转换异常
      if (value !== null && typeof value === 'object') return false
      return !isMissing(value) && Number.isFinite(Number(value))
    })

  const metricKeys = [
    ...new Set(points.flatMap((point) => Object.keys(point)))
  ].filter(isMetricKey)

  return {
    labels: points.map((point) => shortLabel(dateKey ? point[dateKey] : '')),
    series: metricKeys.map((key, index) => ({
      name: labKeyText(key),
      color: LAB_PALETTE[index % LAB_PALETTE.length],
      data: points.map((point) => {
        const value = point[key]
        return isMissing(value) ? null : num(value)
      })
    }))
  }
}

const hasLabData = (key, fallbackConfigs) => {
  const module = labMod(key)
  return (
    normalizeLabCards(module, fallbackConfigs).length > 0 ||
    normalizeLabTrend(module).series.some((item) => item.data.some((value) => value !== null))
  )
}

/* ---------------- 三个检验模块的扁平兜底配置 + 归一化结果 ---------------- */
const TUMOR_FALLBACK = [
  {
    key: 'cea',
    title: 'CEA',
    keys: ['cea', 'CEA'],
    unit: (s) => String(pick(s, ['ceaUnit', 'unit']) || 'ng/mL'),
    statusKeys: ['ceaStatus', 'ceaTrend', 'ceaRemark']
  },
  {
    key: 'ca125',
    title: 'CA-125 · 变化较大',
    keys: ['ca125', 'CA125', 'ca-125'],
    unit: (s) => String(pick(s, ['ca125Unit', 'unit']) || 'U/mL'),
    statusKeys: ['ca125Status', 'ca125Trend', 'ca125Remark']
  }
]

const BLOOD_ROUTINE_FALLBACK = [
  {
    key: 'hgb',
    title: '血红蛋白 HGB · 下降趋势',
    keys: ['hgb', 'hemoglobin', 'HGB'],
    unit: (s) => String(pick(s, ['hgbUnit', 'unit']) || 'g/L'),
    statusKeys: ['hgbStatus', 'hgbTrend', 'hgbRemark']
  },
  {
    key: 'wbc',
    title: '白细胞 WBC',
    keys: ['wbc', 'leukocyte', 'WBC'],
    unit: (s) => String(pick(s, ['wbcUnit', 'unit']) || '×10⁹/L'),
    statusKeys: ['wbcStatus', 'wbcTrend', 'wbcRemark']
  }
]

const LIVER_FALLBACK = [
  {
    key: 'alb',
    title: '白蛋白 ALB · 下降趋势',
    keys: ['alb', 'albumin', 'ALB'],
    unit: (s) => String(pick(s, ['albUnit', 'unit']) || 'g/L'),
    statusKeys: ['albStatus', 'albTrend', 'albRemark']
  },
  {
    key: 'alt',
    title: 'ALT',
    keys: ['alt', 'ALT'],
    unit: (s) => String(pick(s, ['altUnit', 'unit']) || 'U/L'),
    statusKeys: ['altStatus', 'altRemark']
  },
  {
    key: 'ast',
    title: 'AST',
    keys: ['ast', 'AST'],
    unit: (s) => String(pick(s, ['astUnit', 'unit']) || 'U/L'),
    statusKeys: ['astStatus', 'astRemark']
  },
  {
    key: 'bilirubin',
    title: '总胆红素',
    keys: ['totalBilirubin', 'bilirubin', 'tb'],
    unit: (s) => String(pick(s, ['bilirubinUnit', 'unit']) || 'μmol/L'),
    statusKeys: ['bilirubinStatus', 'totalBilirubinStatus', 'bilirubinRemark']
  }
]

const tumorCards = computed(() => normalizeLabCards(labMod('tumorMarkers'), TUMOR_FALLBACK))
const tumorTrend = computed(() => normalizeLabTrend(labMod('tumorMarkers')))
const hasTumor = computed(() => hasLabData('tumorMarkers', TUMOR_FALLBACK))

const bloodRoutineCards = computed(() => normalizeLabCards(labMod('bloodRoutine'), BLOOD_ROUTINE_FALLBACK))
const bloodRoutineTrend = computed(() => normalizeLabTrend(labMod('bloodRoutine')))
const hasBloodRoutine = computed(() => hasLabData('bloodRoutine', BLOOD_ROUTINE_FALLBACK))

const liverCards = computed(() => normalizeLabCards(labMod('liverFunction'), LIVER_FALLBACK))
const liverTrend = computed(() => normalizeLabTrend(labMod('liverFunction')))
const hasLiver = computed(() => hasLabData('liverFunction', LIVER_FALLBACK))

/* ---------------- 区块空态 ---------------- */
const hasModule = (key) => {
  const module = mod(key)
  const hasLatest = module.latest && Object.keys(module.latest).length > 0
  const hasTrend = Array.isArray(module.trend) && module.trend.length > 0
  return Boolean(hasLatest || hasTrend)
}

const hasBlood = computed(() => hasModule('bloodGlucose') || hasModule('bloodPressure'))</script>

<template>
  <div v-loading="loading" class="health-manage">
    <div v-if="error" class="block-error" @click="fetchData">健康管理数据加载失败，点击重试</div>

    <template v-else-if="summary">
      <div class="module-grid">
        <!-- 饮食分析 -->
        <section v-if="hasModule('diet')" class="health-card">
          <header class="card-head tone-green">
            <el-icon>
              <Apple />
            </el-icon>
            <h4>饮食分析</h4>
          </header>

          <div v-if="Object.keys(dietLatest).length" class="spot-card spot-green">
            <div class="spot-line">
              <span class="spot-label">
                最近记录 ·

                <template v-if="moduleDate(mod('diet'))">·{{ formatModuleTime(moduleDate(mod('diet'))) }}</template>
              </span>
            </div>
            <p v-if="pick(dietLatest, ['dishes', 'foodDesc', 'content'])" class="spot-dishes">
              {{ pick(dietLatest, ['dishes', 'foodDesc', 'content']) }}
            </p>
            <div class="spot-metrics">
              <div v-if="!isMissing(pick(dietLatest, ['calories', 'calorie', 'heat']))" class="spot-metric">
                <span class="metric-name">热量</span>
                <strong>{{ pick(dietLatest, ['calories', 'calorie', 'heat']) }}<small>kcal</small></strong>
              </div>
              <div v-if="!isMissing(pick(dietLatest, ['protein']))" class="spot-metric">
                <span class="metric-name">蛋白质</span>
                <strong>{{ pick(dietLatest, ['protein']) }}<small>g</small></strong>
              </div>
            </div>
          </div>

          <HealthTrendChart v-if="dietTrend.labels.length" :labels="dietTrend.labels" :series="dietTrend.series"
            height="210px" />
        </section>

        <!-- 运动分析 -->
        <section v-if="hasModule('exercise')" class="health-card">
          <header class="card-head tone-blue">
            <el-icon>
              <Basketball />
            </el-icon>
            <h4>运动分析</h4>
          </header>

          <div v-if="Object.keys(exerciseLatest).length" class="ex-cared">
            <div v-if="exerciseTypes.length" class="exercise-types">
              <span class="info-label">运动类型</span>
              <div class="exercise-tags">
                <el-tag v-for="item in exerciseTypes" :key="item" size="small" type="primary" effect="light">
                  {{ item }}
                </el-tag>
              </div>
            </div>
            <div class="info-grid">
              <div v-for="row in exerciseInfo" :key="row.label" class="info-cell">
                <span class="info-label">{{ row.label }}</span>
                <strong class="info-value">{{ row.value || '-' }}</strong>
              </div>
            </div>
          </div>

          <HealthTrendChart v-if="exerciseTrend.labels.length" :labels="exerciseTrend.labels"
            :series="exerciseTrend.series" height="190px" />
        </section>

        <!-- 体重动态 -->
        <section v-if="hasModule('weight')" class="health-card">
          <header class="card-head tone-purple">
            <el-icon>
              <Odometer />
            </el-icon>
            <h4>体重动态</h4>
          </header>

          <div v-if="Object.keys(weightLatest).length" class="spot-card spot-purple">
            <span class="spot-label">
              最近记录 · {{ formatModuleTime(moduleDate(mod('weight'))) }}
            </span>
            <div class="weight-line">
              <strong class="weight-value">
                {{ pick(weightLatest, ['weight', 'weightKg', 'value']) }}<small>kg</small>
              </strong>
              <span v-if="weightDiff" class="diff-tag">{{ weightDiff }}</span>
            </div>
          </div>

          <HealthTrendChart v-if="weightTrend.labels.length" :labels="weightTrend.labels" :series="weightTrend.series"
            height="200px" />
        </section>

        <!-- 血糖血压 -->
        <section v-if="hasBlood" class="health-card">
          <header class="card-head tone-cyan">
            <el-icon>
              <DataLine />
            </el-icon>
            <h4>血糖血压</h4>
          </header>

          <div class="blood-cards">
            <div v-if="Object.keys(glucoseLatest).length" class="mini-card mini-cyan">
              <span class="mini-label">
                空腹血糖 · {{ shortLabel(moduleDate(mod('bloodGlucose'))) }}
              </span>
              <strong>
                {{ pick(glucoseLatest, ['fastingGlucose', 'glucose', 'bloodGlucose', 'value']) }}
                <small>mmol/L</small>
              </strong>
            </div>
            <div v-if="Object.keys(pressureLatest).length && pressureText" class="mini-card mini-red">
              <span class="mini-label">
                血压 · {{ shortLabel(moduleDate(mod('bloodPressure'))) }}
              </span>
              <strong>{{ pressureText }}<small>mmHg</small></strong>
            </div>
          </div>

          <HealthTrendChart v-if="bloodTrend.labels.length" :labels="bloodTrend.labels" :series="bloodTrend.series"
            height="200px" />
        </section>

        <!-- 肿瘤标志物 -->
        <section v-if="hasTumor" class="health-card">
          <header class="card-head tone-orange">
            <el-icon>
              <Histogram />
            </el-icon>
            <h4>肿瘤标志物</h4>
          </header>

          <div v-if="tumorCards.length" class="metric-grid">
            <div v-for="card in tumorCards" :key="card.key" class="metric-card" :class="`tone-${card.tone}`">
              <div class="flex-start" style="gap:5px">
                <span class="metric-title">{{ card.title }}</span>
                <span  v-if="card.trendText" class="metric-trend">{{ card.trendText }}</span>
              </div>
              <strong>
                {{ card.value }}<small>{{ card.unit }}</small>
                <em v-if="card.statusText">· {{ card.statusText }}</em>
              </strong>
            </div>
          </div>

          <HealthTrendChart v-if="tumorTrend.labels.length" :labels="tumorTrend.labels" :series="tumorTrend.series"
            height="190px" />
        </section>

        <!-- 血常规 -->
        <section v-if="hasBloodRoutine" class="health-card">
          <header class="card-head tone-red">
            <el-icon>
              <TrendCharts />
            </el-icon>
            <h4>血常规</h4>
          </header>

          <div v-if="bloodRoutineCards.length" class="metric-grid">
            <div v-for="card in bloodRoutineCards" :key="card.key" class="metric-card" :class="`tone-${card.tone}`">
                <div class="flex-start" style="gap:5px">
              <span class="metric-title">{{ card.title }}</span>
              <span v-if="card.trendText" class="metric-trend">{{ card.trendText }}</span>
            </div>
              <strong>
                {{ card.value }}<small>{{ card.unit }}</small>
                <em v-if="card.statusText">· {{ card.statusText }}</em>
              </strong>
            </div>
          </div>

          <HealthTrendChart v-if="bloodRoutineTrend.labels.length" :labels="bloodRoutineTrend.labels"
            :series="bloodRoutineTrend.series" height="190px" />
        </section>

        <!-- 肝功能 / 白蛋白 -->
        <section v-if="hasLiver" class="health-card wide">
          <header class="card-head tone-indigo">
            <el-icon>
              <FirstAidKit />
            </el-icon>
            <h4>肝功能 / 白蛋白</h4>
          </header>

          <div v-if="liverCards.length" class="metric-grid liver-grid">
            <div v-for="card in liverCards" :key="card.key" class="metric-card" :class="`tone-${card.tone}`">
              <span class="metric-title">{{ card.title }}</span>
              <span v-if="card.trendText" class="metric-trend">{{ card.trendText }}</span>
              <strong>
                {{ card.value }}<small>{{ card.unit }}</small>
                <em v-if="card.statusText">· {{ card.statusText }}</em>
              </strong>
            </div>
          </div>

          <HealthTrendChart v-if="liverTrend.labels.length" :labels="liverTrend.labels" :series="liverTrend.series"
            height="210px" />
        </section>
      </div>

      <el-empty v-if="!hasModule('diet') && !hasModule('exercise') && !hasModule('weight') && !hasBlood
        && !hasTumor && !hasBloodRoutine && !hasLiver" description="暂无健康管理数据" :image-size="90" />
    </template>

    <el-empty v-else-if="!loading && !conversationId" description="暂无会话关联的健康管理数据" :image-size="90" />
  </div>
</template>
<style scoped>
.health-manage {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.module-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.health-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 14px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.04);
}

.health-card.wide {
  grid-column: 1 / -1;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.card-head h4 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.card-head .el-icon {
  font-size: 18px;
}

.tone-green {
  color: #10b981;
}

.tone-blue {
  color: #2563eb;
}

.tone-purple {
  color: #8b5cf6;
}

.tone-cyan {
  color: #06b6d4;
}

.tone-orange {
  color: #f97316;
}

.tone-red {
  color: #ef4444;
}

.tone-indigo {
  color: #6366f1;
}

/* 饮食 / 体重 特色记录卡 */
.spot-card {
  padding: 14px 16px;
  border-radius: 12px;
}

.spot-green {
  background: #ecfdf5;
}

.spot-purple {
  background: #f5f3ff;
}

.spot-label {
  font-size: 12px;
  color: #64748b;
}

.spot-dishes {
  margin: 8px 0 0;
  font-size: 13px;
  font-weight: 600;
  color: #1f2937;
}

.spot-metrics {
  display: flex;
  gap: 48px;
  margin-top: 10px;
}

.spot-metric {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.spot-metric .metric-name {
  font-size: 12px;
  color: #64748b;
}

.spot-metric strong {
  font-size: 20px;
  font-weight: 700;
  color: #1f2937;
}

.spot-metric strong small {
  margin-left: 3px;
  font-size: 12px;
  font-weight: 400;
  color: #64748b;
}

.weight-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
}

.weight-value {
  font-size: 26px;
  font-weight: 700;
  color: #1f2937;
}

.weight-value small {
  margin-left: 4px;
  font-size: 13px;
  font-weight: 400;
  color: #64748b;
}

.diff-tag {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  color: #16a34a;
  background: #dcfce7;
}

/* 运动信息网格 */
.exercise-types {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px 0 16px;
  /* border: 1px solid #edf1f7;
  border-radius: 12px; */
}

.exercise-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding: 14px 16px;

}

.info-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.info-label {
  font-size: 12px;
  color: #94a3b8;
}

.info-value {
  font-size: 14px;
  font-weight: 600;
  color: #1f2937;
}

/* 血糖血压双小卡 */
.blood-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.mini-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border-radius: 12px;
}

.mini-cyan {
  background: #ecfeff;
}

.mini-red {
  background: #fef2f2;
}

.mini-label {
  font-size: 12px;
  color: #64748b;
}

.mini-card strong {
  font-size: 22px;
  font-weight: 700;
  color: #1f2937;
}

.mini-card strong small {
  margin-left: 3px;
  font-size: 12px;
  font-weight: 400;
  color: #64748b;
}

/* 检验指标卡 */
.metric-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.liver-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.metric-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  background: #fff;
}

.metric-card.tone-danger {
  background: #fef2f2;
  border-color: #fecaca;
}

.metric-card.tone-warning {
  background: #fffbeb;
  border-color: #fde68a;
}

.metric-card.tone-success {
  background: #f0fdf4;
  border-color: #bbf7d0;
}

.metric-card.tone-neutral {
  background: #f8fafc;
}

.metric-title {
  font-size: 13px;
  color: #64748b;
}

.metric-card.tone-danger .metric-title {
  color: #ef4444;
}

.metric-card.tone-warning .metric-title {
  color: #d97706;
}

.metric-trend {
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: #d97706;
  background: #fef3c7;
}

.metric-card strong {
  font-size: 20px;
  font-weight: 700;
  color: #1f2937;
}

.metric-card strong small {
  margin-left: 3px;
  font-size: 12px;
  font-weight: 400;
  color: #64748b;
}

.metric-card strong em {
  margin-left: 4px;
  font-size: 13px;
  font-style: normal;
  font-weight: 600;
}

.metric-card.tone-danger strong em {
  color: #ef4444;
}

.metric-card.tone-warning strong em {
  color: #d97706;
}

.metric-card.tone-success strong em {
  color: #16a34a;
}

.block-error {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 160px;
  color: #ef4444;
  font-size: 13px;
  cursor: pointer;
}

@media (max-width: 1200px) {
  .module-grid {
    grid-template-columns: 1fr;
  }

  .health-card.wide {
    grid-column: auto;
  }

  .liver-grid,
  .info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.ex-cared {
  border: 1px solid #edf1f7;
  border-radius: 12px;
}

.health-manage::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.health-manage::-webkit-scrollbar-track {
  background: transparent;
  border-radius: 3px;
}

.health-manage::-webkit-scrollbar-thumb {
  background: #d8dee8;
  border-radius: 3px;
}

.health-manage::-webkit-scrollbar-thumb:hover {
  background: #b6bcc8;
}
</style>
