<script setup>
import { computed, ref, watch } from 'vue'
import {
  getPatientMedicalRecordById,
  getCsPatientById,
  getDictDepartments,
  getPatientsProfileById,
  getConversationWorkspaceById
} from '../../../../api/index.js'
import {
  fieldText,
  formatFieldText,
  formatTime,
  isMissing,
  missingClass,
  safeParseJson
} from '../../../../utils/index.js'
import CsDoctors from '../CsDoctors.vue'
const props = defineProps({
  patientId: { type: [String, Number], default: '' },
  // 会话 ID 由抽屉透传；缺失时退回患者档案 serviceRelations.conversationId 兜底
  conversationId: { type: [String, Number], default: '' }
})

const loading = ref(false)
const error = ref(false)
const record = ref(null)
// 科室字典：departmentId（字符串）-> 科室名称
const departmentMap = ref(new Map())
// 健康管理医生团队（workspace.doctorTeam）；undefined=接口未返回，[]=后端明确为空团队
const doctorTeam = ref(undefined)

// 兼容 serviceRelations 两种下发形态：{ current: {...} } 或直接平铺 {...}
const pickServiceRelation = (profile) => {
  const relations = profile?.serviceRelations
  return relations?.current || relations || {}
}

const fetchData = async () => {
  if (!props.patientId) return
  loading.value = true
  error.value = false
  doctorTeam.value = undefined
  try {
    const pid = String(props.patientId)
    const [resRecord, resPatient] = await Promise.all([
      getPatientMedicalRecordById(pid),
      getCsPatientById(pid)
    ])
    // 合并：病历数据在后，但不允许病历里的 undefined 覆盖患者基础信息（如 departmentId）
    const merged = { ...resPatient, ...resRecord }
    if (isMissing(merged.departmentId) && !isMissing(resPatient?.departmentId)) {
      merged.departmentId = resPatient.departmentId
    }
    record.value = merged

    // 辅助信息（科室字典 / 会话档案 / 医生团队）失败静默降级，不阻塞病历主数据与重试
    const [deptResult, profileResult] = await Promise.allSettled([
      getDictDepartments(),
      // 仅在未透传会话 ID 时才请求档案兜底，减少冗余调用
      props.conversationId ? Promise.resolve(null) : getPatientsProfileById(pid)
    ])

    if (deptResult.status === 'fulfilled') {
      const deptList = Array.isArray(deptResult.value)
        ? deptResult.value
        : Array.isArray(deptResult.value?.list)
          ? deptResult.value.list
          : []
      departmentMap.value = new Map(deptList.map((dept) => [String(dept.id), dept.name]))
    }

    const relation = profileResult.status === 'fulfilled'
      ? pickServiceRelation(profileResult.value)
      : {}
    const cid = !isMissing(props.conversationId)
      ? String(props.conversationId)
      : !isMissing(relation.conversationId)
        ? String(relation.conversationId)
        : ''
    // 团队人数：GET /conversations/{id}/workspace 的 doctorTeam 数组长度
    if (cid) {
      const workspaceResult = await getConversationWorkspaceById(cid)
        .then((value) => ({ status: 'fulfilled', value }))
        .catch(() => ({ status: 'rejected' }))
      if (workspaceResult.status === 'fulfilled') {
        const team = workspaceResult.value?.doctorTeam
        doctorTeam.value = Array.isArray(team) ? team : []
      }
    }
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

// 科室：后端若直接给名称优先用名称；否则用 departmentId 经字典解析，字典未命中降级展示原始 ID
const resolveDepartment = (value) => {
  const r = record.value || {}
  const direct = r.departmentName || r.department
  if (!isMissing(direct)) return String(direct)
  if (isMissing(value)) return '-'
  const key = String(value)
  return departmentMap.value.get(key) || key
}

// 时间格式化：兼容时间戳（数字 / 纯数字字符串，毫秒或秒）与 ISO、yyyy-MM-dd HH:mm:ss 等字符串
const formatDateTime = (value) => {
  if (isMissing(value)) return '-'
  if (typeof value === 'number' || /^\d+$/.test(String(value).trim())) {
    let millis = Number(value)
    // 10 位秒级时间戳补成毫秒
    if (String(Math.trunc(millis)).length === 10) millis *= 1000
    const date = new Date(millis)
    if (Number.isNaN(date.getTime())) return '-'
    const pad = (n) => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  return formatTime(value)
}

const gridCells = computed(() => {
  const r = record.value || {}
  return [
    { label: '医院', value: r.hospitalName },
    { label: '科室', value: r.departmentId, formatter: resolveDepartment },
    { label: '疾病诊断', value: r.diseaseIntro },
    { label: '手术类型', value: r.surgeryType },
    { label: '手术时间', value: r.surgeryDate },
    { label: '主治医生', value: r.surgeon },
    {
      label: '健康管理医生团队',
      value: doctorTeam.value,
      formatter: (team) => `${team.length}人`
    },
    {
      label: '最近沟通时间',
      value: r.lastCommunicationAt,
      formatter: formatDateTime
    }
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
            <p :class="missingClass(cell.value)">
              {{ cell.formatter ? formatFieldText(cell.value, cell.formatter) : fieldText(cell.value) }}
            </p>
          </div>
        </div>
      </section>

      <section class="info-section">
        <h4>健康管理医生团队</h4>
        <CsDoctors :patient-id="patientId" />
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
      <section v-if="surgeryBlocks.length" class="info-section">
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
        description="暂无医疗档案" :image-size="90" />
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

.team-head {
  display: none
}

.team-wrapper {
  display: none
}

.team-list {
  display: flex;
  flex-direction: row;
  justify-content: flex-start;
}

@media (max-width: 1200px) {
  .info-card.grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>