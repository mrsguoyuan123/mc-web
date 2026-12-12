<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'

const props = defineProps({
  labels: { type: Array, default: () => [] },
  // series：[{ name, color, data: (number|null)[] }]
  series: { type: Array, default: () => [] },
  height: { type: String, default: '190px' },
  yMin: { type: [Number, String], default: null }
})

const chartRef = ref(null)
let chart = null
let observer = null

const render = async () => {
  await nextTick()
  const el = chartRef.value
  if (!el) return
  if (!props.labels.length || !props.series.length) {
    chart?.dispose()
    chart = null
    return
  }
  // 容器宽高为 0（抽屉动画/隐藏中）时跳过，等 ResizeObserver 或下次 watch 再渲染
  if (el.clientWidth === 0 || el.clientHeight === 0) return
  if (!chart) chart = echarts.init(el)
  chart.setOption(
    {
      color: props.series.map((item) => item.color),
      grid: { left: 42, right: 16, top: props.series.length > 1 ? 30 : 18, bottom: 28 },
      tooltip: { trigger: 'axis' },
      legend: {
        show: props.series.length > 1,
        top: 0,
        icon: 'circle',
        itemWidth: 12,
        itemHeight: 8,
        textStyle: { fontSize: 11, color: '#64748b' }
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: props.labels,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisLabel: { color: '#94a3b8', fontSize: 10 }
      },
      yAxis: {
        type: 'value',
        min: props.yMin === null || props.yMin === '' ? undefined : Number(props.yMin),
        splitLine: { lineStyle: { type: 'dashed', color: 'rgba(148,163,184,0.25)' } },
        axisLabel: { color: '#94a3b8', fontSize: 10 }
      },
      series: props.series.map((item) => ({
        name: item.name,
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 6,
        data: item.data,
        lineStyle: { width: 2 }
      }))
    },
    true
  )
  observer?.disconnect()
  observer = new ResizeObserver(() => {
    if (chart) chart.resize()
    else render()
  })
  observer.observe(el)
}

// 组件经 v-if 在数据就绪后才挂载，props 挂载后不再变化，必须在 mounted 主动渲染一次
onMounted(render)

// 同实例存活期间数据切换（切换会话/患者）时重绘
watch(() => [props.labels, props.series, props.yMin], render, { deep: true, flush: 'post' })

onBeforeUnmount(() => {
  observer?.disconnect()
  chart?.dispose()
  chart = null
})
</script>

<template>
  <div ref="chartRef" class="health-trend-chart" :style="{ height }"></div>
</template>

<style scoped>
.health-trend-chart {
  width: 100%;
  min-height: 120px;
}
</style>