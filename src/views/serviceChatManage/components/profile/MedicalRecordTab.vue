<script setup>
import { computed, ref, watch } from 'vue'
import { getPatientMedicalRecordById } from '../../../../api/index.js'
import {
  fieldText,
  isMissing,
  missingClass,
  resolveFileUrl,
  safeParseJson
} from '../../../../utils/index.js'

const props = defineProps({
  patientId: { type: [String, Number], default: '' }
})

const loading = ref(false)
const error = ref(false)
const record = ref(null)

const fetchData = async () => {
  if (!props.patientId) return
  loading.value = true
  error.value = false
  try {
    record.value = await getPatientMedicalRecordById(String(props.patientId))
  } catch {
    record.value = null
    error.value = true
  } finally {
    loading.value = false
  }
}

watch(
  () => props.patientId,
  () => fetchData(),
  { immediate: true }
)

const SOURCE_TEXT = { MANUAL: '手动录入', OCR: 'OCR 识别' }

// 既往史开关位：1 有 / 0 无（0 为有效值，不判缺失）
const historyFlags = computed(() => {
  const r = record.value || {}
  const flags = [
    ['hypertension', '高血压'],
    ['heartDisease', '心脏病'],
    ['diabetes', '糖尿病'],
    ['cerebrovascular', '脑血管病'],
    ['respiratory', '呼吸系统疾病'],
    ['kidneyDisease', '肾病'],
    ['liverDisease', '肝病'],
    ['surgeryHistory', '手术史'],
    ['bloodTransfusion', '输血史'],
    ['poisoningHistory', '中毒史'],
    ['infectiousHistory', '传染病史'],
    ['viralHepatitis', '病毒性肝炎']
  ]
  return flags
    .filter(([key]) => !isMissing(r[key]))
    .map(([key, label]) => ({ label, value: Number(r[key]) === 1 ? '有' : '无' }))
})

const gridCells = computed(() => {
  const r = record.value || {}
 const plain = JSON.parse(JSON.stringify(r))
console.log(4444,plain)
  return [
    { label: '医院', value: r.admissionDiagnosis },
    { label: '科室', value: r.dischargeDiagnosis },
    { label: '疾病诊断', value: r.diseaseIntro },
    { label: '手术类型', value: r.surgeryType },
    { label: '手术时间', value: r.surgeryDate },
    { label: '主治医生', value: r.surgeon },
    { label: '健康管理医生团队', value:r.lastCommunicationAt },
    { label: '最近沟通时间', value: r.lastCommunicationAt },

  ]
})

const textBlocks = computed(() => {
  const r = record.value || {}
  return [
    { title: '病例信息', value: r.diseaseIntro },
 
  ].filter((item) => !isMissing(item.value))
})

const rehabBlocks = computed(() => {
  const r = record.value || {}
  return [
    { title: '病史信息', value: r.medicalHistory },
   
  ].filter((item) => !isMissing(item.value))
})
const surgeryBlocks = computed(() => {
  const r = record.value || {}
  return [
    { title: '手术记录', value: r.surgeryHistoryDetail },
   
  ].filter((item) => !isMissing(item.value))
})

const attachments = computed(() => {
  const parsed = safeParseJson(record.value?.attachmentsJson, [])
  return Array.isArray(parsed) ? parsed : []
})
</script>

<template>
  <div v-loading="loading" class="tab-pane">
    <div v-if="error" class="block-error" @click="fetchData">加载失败，点击重试</div>

    <template v-else-if="record">
      <section class="info-section">
        <h4>就诊信息</h4>
        <div class="info-card grid">
          <div v-for="cell in gridCells" :key="cell.label" class="cell">
            <label>{{ cell.label }}</label>
            <p :class="missingClass(cell.value)">{{ fieldText(cell.value) }}</p>
          </div>
        </div>
      </section>

     
      <section v-if="textBlocks.length" class="info-section">
        <h4>病例信息</h4>
        <div class="info-card">
          <div v-for="item in textBlocks" :key="item.title" class="text-block">
            <label>{{ item.title }}</label>
            <p>{{ item.value }}</p>
          </div>
        </div>
      </section>

      <section v-if="rehabBlocks.length" class="info-section">
        <h4>病史</h4>
        <div class="info-card grid">
          <div v-for="item in rehabBlocks" :key="item.title" class="cell">
            <label>{{ item.title }}</label>
            <p>{{ item.value }}</p>
          </div>
        </div>
      </section>
<section v-if="rehabBlocks.length" class="info-section">
        <h4>手术史</h4>
        <div class="info-card grid">
          <div v-for="item in surgeryBlocks" :key="item.title" class="cell">
            <label>{{ item.title }}</label>
            <p>{{ item.value }}</p>
          </div>
        </div>
      </section>
      

      <el-empty
        v-if="!gridCells.some((c) => !isMissing(c.value)) && !historyFlags.length && !textBlocks.length && !rehabBlocks.length && !attachments.length"
        description="暂无医疗档案"
        :image-size="90"
      />
    </template>

    <el-empty v-else-if="!loading" description="暂无医疗档案" :image-size="90" />
  </div>
</template>

<style scoped>
.tab-pane {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.info-section h4 {
  margin: 0 0 12px;
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.info-card {
  padding: 20px 22px;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  background: #fff;
}

.info-card.grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px 24px;
}

.cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.cell label,
.text-block label {
  font-size: 12px;
  color: #94a3b8;
}

.cell p,
.text-block p {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: #1f2937;
  word-break: break-all;
}

.missing {
  color: #ef4444;
  font-size: 12px;
}

.text-green {
  color: #16a34a;
}

.text-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 0;
  border-bottom: 1px dashed #edf1f7;
}

.text-block:last-child {
  border-bottom: none;
}

.attach-link {
  display: block;
  padding: 8px 0;
  font-size: 13px;
  color: #2563eb;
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
  .info-card.grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
