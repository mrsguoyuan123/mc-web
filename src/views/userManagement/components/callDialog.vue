<script setup>
import { computed, ref, watch } from 'vue'
import { Phone } from '@element-plus/icons-vue'
import { getCsCallRecordById } from '../../../api/index.js'
import { toPage } from '../../../utils/index.js'
import {
  CALL_RESULT_OPTIONS,
  COMMUNICATION_TYPE_OPTIONS,
  EVALUATION_OPTIONS,
  FOLLOW_UP_ACTION_OPTIONS,
  MEDICATION_OPTIONS,
  RECOVERY_OPTIONS,
  RESOLUTION_OPTIONS,
  RISK_OPTIONS,
  SATISFACTION_OPTIONS,
  SYMPTOM_OPTIONS
} from '../../serviceChatManage/components/callWorkflowOptions.js'

const props = defineProps({
  visible: { type: Boolean, default: false },
  patientId: { type: [String, Number], default: '' },
  patientName: { type: String, default: '' },
  patientNo: { type: [String, Number], default: '' },
  recordId: { type: [String, Number], default: '' },
  initialRecord: { type: Object, default: null },
  csName: { type: String, default: '' }
})

const emit = defineEmits(['update:visible', 'close'])

const PAGE_SIZE = 20
const loading = ref(false)
const recordList = ref([])
const total = ref(0)
const page = ref(1)
const activeRecord = ref(null)
const preferredRecord = ref(null)
let requestSeq = 0

const hasValue = (value) => value !== undefined && value !== null && value !== ''
const firstValue = (...values) => values.find(hasValue)
const text = (value) => hasValue(value) ? String(value) : '--'
const boolText = (value) => hasValue(value) ? (value ? '是' : '否') : '--'
const optionText = (options, value) => {
  if (!hasValue(value)) return '--'
  return options.find((item) => item.value === value)?.label || text(value)
}
const formatDateTime = (value) => {
  if (!value) return '--'
  return String(value).replace('T', ' ').slice(0, 19)
}
const formatDuration = (value) => {
  if (!hasValue(value)) return '--'
  const seconds = Math.max(0, Number(value) || 0)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

const medicationOptions = [
  ...MEDICATION_OPTIONS,
  { value: 'OCCASIONAL_MISS', label: '偶漏' },
  { value: 'STOPPED', label: '已停药' },
  { value: 'SELF_ADJUSTED', label: '自行调整' },
  { value: 'FULL', label: '规律服药' },
  { value: 'PARTIAL', label: '部分服药' },
  { value: 'NONE', label: '未用药' }
]
const recoveryOptions = [
  ...RECOVERY_OPTIONS,
  { value: 'GOOD', label: '恢复良好' },
  { value: 'FAIR', label: '恢复一般' },
  { value: 'POOR', label: '恢复较差' }
]
const legacySatisfactionOptions = {
  1: '非常不满意',
  2: '不满意',
  3: '一般',
  4: '满意',
  5: '非常满意'
}

const workflowOf = (record) => {
  const workflow = record?.workflow
  return workflow && typeof workflow === 'object' ? workflow : {}
}

const satisfactionText = (record, satisfaction) => {
  const overall = satisfaction.overall
  if (hasValue(overall) && overall !== 'NOT_RATED') {
    return optionText(SATISFACTION_OPTIONS, overall)
  }
  const rating = Number(satisfaction.rating)
  if (rating > 0) {
    const matched = SATISFACTION_OPTIONS.find((item) => item.rating === rating)
    if (matched) return matched.label
  }
  const legacy = firstValue(record.ivrSatisfaction, record.satisfaction)
  if (hasValue(legacy)) {
    if (legacySatisfactionOptions[legacy]) return legacySatisfactionOptions[legacy]
    return optionText(SATISFACTION_OPTIONS, legacy)
  }
  return overall === 'NOT_RATED' ? '未评价' : '--'
}

const viewModel = computed(() => {
  const record = activeRecord.value || {}
  const workflow = workflowOf(record)
  const communication = workflow.communication || {}
  const information = workflow.information || {}
  const feedback = workflow.serviceFeedback || {}
  const satisfaction = workflow.satisfaction || {}
  const assignee = feedback.assignee
  const symptoms = Array.isArray(information.symptoms)
    ? information.symptoms.map((item) => optionText(SYMPTOM_OPTIONS, item)).join('、')
    : information.symptoms
  const abnormalEvent = information.abnormalEvent ||
    (information.hasAbnormalEvent === false ? '无' : information.hasAbnormalEvent === true ? '有异常事件' : '')
  const assigneeName = assignee && typeof assignee === 'object'
    ? firstValue(assignee.name, assignee.staffName, assignee.label, assignee.id)
    : firstValue(assignee, record.assigneeName)

  return {
    record,
    communication: {
      channel: optionText([{ value: 'LOCAL', label: '本机电话' }], firstValue(communication.channel, record.channel, 'LOCAL')),
      duration: formatDuration(firstValue(communication.durationSec, record.durationSec)),
      result: optionText(CALL_RESULT_OPTIONS, firstValue(communication.callStatus, record.callStatus)) +
        (firstValue(communication.callStatus, record.callStatus) === 'FAILED' && firstValue(communication.failReason, record.failReason)
          ? `（${optionText(CALL_RESULT_OPTIONS, firstValue(communication.failReason, record.failReason))}）`
          : ''),
      type: optionText(COMMUNICATION_TYPE_OPTIONS, firstValue(communication.communicationType, record.communicationType)),
      transcribe: text(firstValue(record.transcribeStatus, record.recordingStatus, communication.transcribeStatus)),
      note: text(firstValue(communication.note, record.recordRemark))
    },
    information: {
      aiSummary: text(firstValue(information.aiSummary, record.aiSummary)),
      medication: optionText(medicationOptions, firstValue(information.medicationStatus, record.medicationStatus)),
      recovery: optionText(recoveryOptions, firstValue(information.recoveryStatus, record.recoveryStatus)),
      symptoms: text(symptoms),
      nutrition: text(firstValue(information.nutrition, record.nutrition)),
      rehabilitation: text(firstValue(information.rehabilitation, record.rehabilitation, record.coreElements)),
      abnormal: text(abnormalEvent),
      nextFollowUp: formatDateTime(firstValue(information.nextFollowUpAt, record.nextFollowDate, record.nextFollowTime)),
      csRemark: text(firstValue(information.csRemark, record.csRemark))
    },
    feedback: {
      risk: optionText(RISK_OPTIONS, feedback.riskLevel),
      doctorNeeded: boolText(feedback.doctorNeeded),
      recheckNeeded: boolText(feedback.recheckNeeded),
      escortNeeded: boolText(feedback.escortNeeded),
      stationHelpNeeded: boolText(feedback.stationHelpNeeded),
      action: optionText(FOLLOW_UP_ACTION_OPTIONS, feedback.followUpAction),
      assignee: text(assigneeName),
      dueAt: formatDateTime(feedback.dueAt),
      internalNote: text(firstValue(feedback.internalNote, feedback.internalRemark, record.internalNote)),
      followUpNote: text(firstValue(feedback.followUpNote, feedback.keyFollowNote, feedback.interventionReason, record.followUpNote))
    },
    satisfaction: {
      overall: satisfactionText(record, satisfaction),
      resolution: optionText(RESOLUTION_OPTIONS, firstValue(satisfaction.resolution, record.resolution)),
      needsFollowUp: boolText(firstValue(satisfaction.needsFollowUp, record.needsFollowUp)),
      responseSpeed: optionText(EVALUATION_OPTIONS, firstValue(satisfaction.responseSpeed, record.responseSpeed)),
      clarity: optionText(EVALUATION_OPTIONS, firstValue(satisfaction.explanationClarity, record.explanationClarity)),
      comment: text(firstValue(satisfaction.comment, record.improvementSuggestion, record.suggestion, record.otherDemand))
    }
  }
})

const sections = computed(() => {
  const data = viewModel.value
  return [
    {
      title: '沟通', description: '确认接通情况并记录本次电话沟通类型。',
      fields: [
        { label: '通话方式', value: data.communication.channel },
        { label: '通话时长', value: data.communication.duration },
        { label: '沟通结果', value: data.communication.result },
        { label: '沟通类型', value: data.communication.type },
        { label: '通话录音与转写', value: data.communication.transcribe },
        { label: '备注', value: data.communication.note, wide: true }
      ]
    },
    {
      title: '信息记录', description: '记录用户反馈、身体状态和后续回访安排。',
      fields: [
        { label: 'AI 沟通摘要', value: data.information.aiSummary, wide: true },
        { label: '用药情况', value: data.information.medication },
        { label: '身体恢复情况', value: data.information.recovery },
        { label: '本次反馈症状', value: data.information.symptoms },
        { label: '进食与营养情况', value: data.information.nutrition },
        { label: '运动与康复执行', value: data.information.rehabilitation },
        { label: '异常事件', value: data.information.abnormal },
        { label: '下次回访时间', value: data.information.nextFollowUp },
        { label: '客服备注', value: data.information.csRemark, wide: true }
      ]
    },
    {
      title: '服务反馈', description: '根据反馈生成后续动作并同步给协作角色。',
      fields: [
        { label: '风险等级', value: data.feedback.risk },
        { label: '需要医生介入', value: data.feedback.doctorNeeded },
        { label: '需要安排复诊', value: data.feedback.recheckNeeded },
        { label: '需要陪诊服务', value: data.feedback.escortNeeded },
        { label: '需要驻点协助', value: data.feedback.stationHelpNeeded },
        { label: '后续处理方式', value: data.feedback.action },
        { label: '指定负责人', value: data.feedback.assignee },
        { label: '处理期限', value: data.feedback.dueAt },
        { label: '内部反馈说明', value: data.feedback.internalNote, wide: true },
        { label: '重点跟进说明', value: data.feedback.followUpNote, wide: true }
      ]
    },
    {
      title: '满意度', description: '记录用户对本次服务的评价与补充意见。',
      fields: [
        { label: '本次服务满意度', value: data.satisfaction.overall },
        { label: '问题是否解决', value: data.satisfaction.resolution },
        { label: '是否需要再次回访', value: data.satisfaction.needsFollowUp },
        { label: '响应速度评价', value: data.satisfaction.responseSpeed },
        { label: '讲解清晰度评价', value: data.satisfaction.clarity },
        { label: '用户意见或补充说明', value: data.satisfaction.comment, wide: true }
      ]
    }
  ]
})

const headerMeta = computed(() => {
  const record = activeRecord.value || {}
  const name = firstValue(props.patientName, record.patientName, record.name, '患者')
  const number = firstValue(props.patientNo, record.patientNo, record.medicalRecordNo)
  const numberText = number ? `（${number}）` : props.patientId ? `（ID: ${props.patientId}）` : ''
  const csName = firstValue(
    record.csName,
    record.operatorName,
    props.csName,
    props.initialRecord?.csName,
    '暂无'
  )
  return `${name}${numberText} · ${formatDateTime(record.createTime)} · 记录客服：${csName}`
})

const loadRecords = async (targetPage = 1) => {
  if (!props.patientId) return
  const seq = ++requestSeq
  loading.value = true
  try {
    const result = toPage(await getCsCallRecordById(String(props.patientId), {
      page: targetPage,
      pageSize: PAGE_SIZE
    }))
    if (seq !== requestSeq || !props.visible) return
    recordList.value = result.list
    total.value = result.total
    page.value = result.page || targetPage
    const preferredId = String(firstValue(props.recordId, preferredRecord.value?.id) || '')
    const matchedRecord = preferredId
      ? result.list.find((item) => String(item.id) === preferredId)
      : null
    activeRecord.value = matchedRecord || preferredRecord.value || result.list[0] || null
  } catch {
    if (seq === requestSeq) {
      recordList.value = []
      total.value = 0
      activeRecord.value = preferredRecord.value || null
    }
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

const handlePageChange = (nextPage) => {
  preferredRecord.value = null
  loadRecords(nextPage)
}

const closeDialog = () => {
  emit('update:visible', false)
  emit('close')
}

const openDialog = (record = null) => {
  if (record) preferredRecord.value = record
  emit('update:visible', true)
}

watch(() => props.visible, (visible) => {
  if (!visible) {
    requestSeq += 1
    return
  }
  page.value = 1
  recordList.value = []
  total.value = 0
  preferredRecord.value = props.initialRecord
  activeRecord.value = preferredRecord.value
  loadRecords(1)
})

defineExpose({ openDialog })
</script>

<template>
  <el-dialog
    :model-value="visible"
    width="940px"
    top="4vh"
    append-to-body
    destroy-on-close
    class="call-workflow-dialog"
    :close-on-click-modal="false"
    @update:model-value="emit('update:visible', $event)"
    @close="closeDialog"
  >
    <template #header>
      <div class="dialog-heading">
        <span class="heading-icon"><el-icon><Phone /></el-icon></span>
        <div>
          <h2>电话回访完整工作流</h2>
          <p>{{ headerMeta }}</p>
        </div>
      </div>
    </template>

    <div v-loading="loading" class="workflow-scroll">
      <el-empty v-if="!loading && !activeRecord" description="暂无电话回访记录" :image-size="90" />
      <section v-for="(section, sectionIndex) in sections" v-else :key="section.title" class="step-card">
        <div class="step-heading">
          <span class="step-badge">{{ sectionIndex + 1 }}</span>
          <div>
            <h3>{{ section.title }}</h3>
            <p>{{ section.description }}</p>
          </div>
        </div>
        <div class="field-grid">
          <div
            v-for="field in section.fields"
            :key="field.label"
            class="field-cell"
            :class="{ 'is-wide': field.wide }"
          >
            <span class="field-label">{{ field.label }}</span>
            <span class="field-value">{{ field.value }}</span>
          </div>
        </div>
      </section>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <el-pagination
          v-if="total > PAGE_SIZE"
          small
          background
          layout="total, prev, pager, next"
          :total="total"
          :current-page="page"
          :page-size="PAGE_SIZE"
          @current-change="handlePageChange"
        />
        <el-button @click="closeDialog">关闭</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.dialog-heading {
  display: flex;
  align-items: center;
  gap: 12px;
}

.heading-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  color: #0891b2;
  background: #ecfeff;
  font-size: 22px;
}

.dialog-heading h2 {
  margin: 0;
  color: #172033;
  font-size: 17px;
  font-weight: 700;
}

.dialog-heading p {
  margin: 7px 0 0;
  color: #8b95a7;
  font-size: 13px;
}

.workflow-scroll {
  max-height: 72vh;
  overflow-y: auto;
  padding: 2px 6px 2px 2px;
}

.step-card {
  padding: 20px;
  margin-bottom: 18px;
  border: 1px solid #e5eaf2;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 2px 5px rgba(15, 23, 42, 0.025);
}

.step-card:last-child {
  margin-bottom: 0;
}

.step-heading {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 17px;
}

.step-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 30px;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  color: #fff;
  background: #0891b2;
  font-size: 15px;
  font-weight: 600;
}

.step-heading h3 {
  margin: 0;
  color: #1f2937;
  font-size: 15px;
  font-weight: 500;
}

.step-heading p {
  margin: 5px 0 0;
  color: #9aa4b5;
  font-size: 13px;
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.field-cell {
  /* min-height: 76px; */
  padding: 10px 16px;
  border: 1px solid #e8edf4;
  border-radius: 5px;
  background: #fff;
  box-sizing: border-box;
}

.field-cell.is-wide {
  grid-column: 1 / -1;
  min-height: 66px;
}

.field-label {
  display: block;
  margin-bottom: 5px;
  color: #9aa4b5;
  font-size: 13px;
}

.field-value {
  display: block;
  color: #374151;
  font-size: 15px;
  /* line-height: 1.65; */
  white-space: pre-wrap;
  word-break: break-word;
}

.dialog-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
}

@media (max-width: 760px) {
  .field-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>

<style>
.call-workflow-dialog .el-dialog__header {
  padding: 22px 26px 18px;
  margin-right: 0;
  border-bottom: 1px solid #edf1f6;
}

.call-workflow-dialog .el-dialog__body {
  padding: 20px 24px 8px;
  background: #f8fafc;
}

.call-workflow-dialog .el-dialog__footer {
  padding: 16px 24px;
  border-top: 1px solid #edf1f6;
  background: #fff;
}
.workflow-scroll::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.workflow-scroll::-webkit-scrollbar-track {
  background: transparent;
  border-radius: 3px;
}

.workflow-scroll::-webkit-scrollbar-thumb {
  background: #d8dee8;
  border-radius: 3px;
}

.workflow-scroll::-webkit-scrollbar-thumb:hover {
  background: #b6bcc8;
}


</style>
