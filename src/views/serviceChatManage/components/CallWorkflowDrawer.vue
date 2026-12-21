<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  clearCsCallDraftById,
  createCsCallRecordById,
  getCsCallDraftById,
  getCsCallAssigneesById,
  saveCsCallDraftById
} from '../../../api/index.js'
import { fieldText } from '@/utils/index.js'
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
  STAFF_ROLE_MAP,
  SYMPTOM_OPTIONS,
  createDefaultWorkflow,
  ABNORMAL_EVENT_OPTIONS
} from './callWorkflowOptions.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  patientId: { type: [String, Number], default: '' },
  patientName: { type: String, default: '' },
  patientNo: { type: [String, Number], default: undefined },
  callId: { type: String, default: '' },
  virtualNumber: { type: String, default: '' }
})

const emit = defineEmits(['update:modelValue', 'success'])

const STEPS = [
  { title: '沟通', heading: '第一步：沟通结果', description: '确认接通情况并记录本次电话沟通类型' },
  { title: '信息记录', heading: '第二步：信息记录', description: '记录用户反馈，内容可在提交前继续修改' },
  { title: '服务反馈', heading: '第三步：服务反馈', description: '根据反馈生成后续动作并同步给协作角色' },
  { title: '满意度', heading: '第四步：满意度', description: '如用户未明确表达，请选择“未评价”' }
]
const STEP_FIELDS = {
  1: ['communication.callStatus', 'communication.communicationType'],
  2: [],
  3: [],
  4: []
}

// 通话方式枚举
const CALL_METHOD_OPTIONS = [
  { label: '本机电话', value: 'LOCAL' }
]

const formRef = ref(null)
const activeStep = ref(1)
const submitting = ref(false)
const savingDraft = ref(false)
const advancing = ref(false)
const draftLoading = ref(false)
const staffLoading = ref(false)
const staffOptions = ref([])
const durationText = ref('00:00')
const form = reactive(createDefaultWorkflow())
let loadRequestId = 0

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})
const patientNoText = computed(() => fieldText(props.patientNo))
const stepMeta = computed(() => STEPS[activeStep.value - 1])
const isFailedCall = computed(() => form.communication.callStatus === 'FAILED')
const busy = computed(() => submitting.value || savingDraft.value || advancing.value)
const currentActionText = computed(() =>
  FOLLOW_UP_ACTION_OPTIONS.find((item) => item.value === form.serviceFeedback.followUpAction)?.label ||
  '后续处理'
)

const callResult = computed({
  get: () => isFailedCall.value
    ? (form.communication.failReason || '')
    : 'SUCCESS',
  set: (value) => {
    if (value === 'SUCCESS') {
      form.communication.callStatus = 'SUCCESS'
      form.communication.failReason = ''
    } else {
      form.communication.callStatus = 'FAILED'
      form.communication.failReason = value
    }
  }
})

const rules = computed(() => ({
  'communication.callStatus': [{ required: true, message: '请选择沟通结果', trigger: 'change' }],
  'communication.communicationType': [{ required: true, message: '请选择沟通类型', trigger: 'change' }],
  'communication.failReason': isFailedCall.value
    ? [{ required: true, message: '请选择未接通原因', trigger: 'change' }]
    : []
}))

const formatDuration = (seconds) => {
  const value = Math.max(0, Number(seconds) || 0)
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(Math.floor(value % 60)).padStart(2, '0')}`
}

const syncDuration = () => {
  const text = String(durationText.value || '').trim()
  let seconds = 0
  if (text) {
    const parts = text.split(':')
    if (parts.length === 1 && /^\d+$/.test(parts[0])) {
      seconds = Number(parts[0])
    } else if (
      parts.length !== 2 ||
      !/^\d+$/.test(parts[0]) ||
      !/^\d{1,2}$/.test(parts[1]) ||
      Number(parts[1]) >= 60
    ) {
      ElMessage.warning('通话时长请按 mm:ss 填写，例如 03:20')
      return false
    } else {
      seconds = Number(parts[0]) * 60 + Number(parts[1])
    }
  }
  form.communication.durationSec = seconds
  durationText.value = formatDuration(seconds)
  return true
}

const staffRoleOf = (staff) => {
  if (STAFF_ROLE_MAP[staff.personType]) return STAFF_ROLE_MAP[staff.personType]
  const assignments = staff.roleAssignments || []
  const primary = assignments.find((item) => item.primaryFlag) || assignments[0]
  return STAFF_ROLE_MAP[staff.role] || STAFF_ROLE_MAP[primary?.roleCode] ||
    STAFF_ROLE_MAP[primary?.baseRole] || ''
}

const loadStaffOptions = async (patientId) => {
  if (!patientId) return
  if (staffLoading.value || staffOptions.value.length) return
  staffLoading.value = true
  try {
    const result = await getCsCallAssigneesById(patientId)
    console.log(result)
    const list = Array.isArray(result) ? result : (result?.list || [])
    staffOptions.value = list.map((staff) => ({
      id: String(staff.id),
      role: staffRoleOf(staff),
      label: staff.name || staff.username || staff.realName || `员工 ${staff.id}`,
      detail: [staff.department, staff.jobTitle].filter(Boolean).join(' · ')
    })).filter((item) => item.role)
  } catch (err) {
    console.error(err)
    staffOptions.value = []
  } finally {
    staffLoading.value = false
  }
}


const assigneeId = computed({
  get: () => form.serviceFeedback.assignee.id ? String(form.serviceFeedback.assignee.id) : '',
  set: (id) => {
    const staff = staffOptions.value.find((item) => item.id === id)
    form.serviceFeedback.assignee.id = id ? String(id) : ''
    form.serviceFeedback.assignee.role = staff?.role || ''
  }
})

const handleOverallChange = (value) => {
  form.satisfaction.rating = SATISFACTION_OPTIONS.find((item) => item.value === value)?.rating || 0
}

const mergeWorkflow = (source) => {
  if (!source || typeof source !== 'object') return
  const savedForm = source.form?.workflow ?? source.form ?? source.workflow ?? source

  Object.keys(form).forEach((section) => {
    const saved = savedForm[section]
    if (!saved || typeof saved !== 'object') return
    Object.keys(form[section]).forEach((key) => {
      if (saved[key] === undefined) return
      if (section === 'information' && key === 'symptoms') {
        form.information.symptoms = Array.isArray(saved[key]) ? [...saved[key]] : []
      } else if (section === 'serviceFeedback' && key === 'assignee') {
        form.serviceFeedback.assignee = {
          role: saved.assignee?.role || '',
          id: saved.assignee?.id === undefined || saved.assignee?.id === null ? '' : String(saved.assignee.id)
        }
      } else {
        form[section][key] = saved[key]
      }
    })
  })

  const sf = savedForm.serviceFeedback || {}
  form.serviceFeedback.doctorNeeded = sf.doctorNeeded ?? false
  form.serviceFeedback.recheckNeeded = sf.recheckNeeded ?? false
  form.serviceFeedback.escortNeeded = sf.escortNeeded ?? false
  form.serviceFeedback.stationHelpNeeded = sf.stationHelpNeeded ?? false

  if (sf.riskLevel !== undefined) form.serviceFeedback.riskLevel = sf.riskLevel
  if (sf.interventionReason !== undefined) form.serviceFeedback.interventionReason = sf.interventionReason
  if (sf.followUpAction !== undefined) form.serviceFeedback.followUpAction = sf.followUpAction
  if (sf.dueAt !== undefined) form.serviceFeedback.dueAt = sf.dueAt
  form.serviceFeedback.internalNote = sf.internalNote ?? sf.internalRemark ?? ''

  const rating = Number(form.satisfaction.rating) || 0
  const overall = SATISFACTION_OPTIONS.find((item) => item.rating === rating)
  if (overall) form.satisfaction.overall = overall.value
}

const loadDraft = async () => {
  const patientId = String(props.patientId || '')
  const requestId = ++loadRequestId
  if (!patientId) return
  draftLoading.value = true
  try {
    const draft = await getCsCallDraftById(patientId)
    if (requestId !== loadRequestId || !visible.value) return
    mergeWorkflow(draft)
    const step = Number(draft?.step)
    if (step >= 1 && step <= 4) activeStep.value = step
    durationText.value = formatDuration(form.communication.durationSec)
  } catch {
    // 无草稿或草稿读取失败，保留标准空白表单
  } finally {
    if (requestId === loadRequestId) draftLoading.value = false
  }
}

const resetForm = () => {
  // 直接重置为标准模板，删掉旧 callMethod 兜底
  Object.assign(form, createDefaultWorkflow())
  activeStep.value = 1
  durationText.value = '00:00'
  nextTick(() => formRef.value?.clearValidate())
}

watch(visible, (open) => {
  if (!open) {
    loadRequestId += 1
    return
  }
  resetForm()
  loadStaffOptions(props.patientId)
  loadDraft()
})

watch(() => props.patientId, (id, oldId) => {
  if (id !== oldId && visible.value) visible.value = false
})

const buildWorkflow = () => {
  const communication = { ...form.communication }
  if (communication.callStatus !== 'FAILED') delete communication.failReason

  const information = { ...form.information, symptoms: [...form.information.symptoms] }
    ;['medicationStatus', 'recoveryStatus', 'nextFollowUpAt'].forEach((key) => {
      if (!information[key]) delete information[key]
    })

  const serviceFeedback = { ...form.serviceFeedback }
  if (!serviceFeedback.followUpAction) delete serviceFeedback.followUpAction
  if (!serviceFeedback.dueAt) delete serviceFeedback.dueAt
  if (!serviceFeedback.internalNote) delete serviceFeedback.internalNote
  if (!serviceFeedback.assignee.id || !serviceFeedback.assignee.role) {
    delete serviceFeedback.assignee
  } else {
    serviceFeedback.assignee = {
      role: serviceFeedback.assignee.role,
      id: String(serviceFeedback.assignee.id)
    }
  }

  const satisfaction = { ...form.satisfaction }
  delete satisfaction.overall
  if (!satisfaction.resolution) delete satisfaction.resolution
  if (!satisfaction.responseSpeed) delete satisfaction.responseSpeed
  if (!satisfaction.explanationClarity) delete satisfaction.explanationClarity

  return { communication, information, serviceFeedback, satisfaction }
}

const saveDraft = async (step = activeStep.value, showMessage = true) => {
  if (!props.patientId) {
    ElMessage.warning('缺少患者信息，无法保存草稿')
    return false
  }
  if (step === 1 && !syncDuration()) return false
  savingDraft.value = true
  try {
    await saveCsCallDraftById(String(props.patientId), {
      step,
      form: buildWorkflow()
    })
    if (showMessage) ElMessage.success(`第 ${step} 步草稿已保存`)
    return true
  } catch {
    return false
  } finally {
    savingDraft.value = false
  }
}

const validateStep = async (step) => {
  if (step === 1 && !syncDuration()) return false
  const fields = [...STEP_FIELDS[step]]
  if (step === 1 && isFailedCall.value) fields.push('communication.failReason')
  if (!fields.length) return true
  try {
    await formRef.value?.validateField(fields)
    return true
  } catch {
    return false
  }
}

const goNext = async () => {
  if (activeStep.value >= 4 || advancing.value) return
  const valid = await validateStep(activeStep.value)
  if (!valid) return
  advancing.value = true
  try {
    const saved = await saveDraft(activeStep.value, false)
    if (!saved) return
    activeStep.value += 1
    nextTick(() => formRef.value?.clearValidate())
  } finally {
    advancing.value = false
  }
}

const goPrev = () => {
  if (activeStep.value <= 1) return
  activeStep.value -= 1
  durationText.value = formatDuration(form.communication.durationSec)
  nextTick(() => formRef.value?.clearValidate())
}

const submit = async () => {
  if (!props.patientId) {
    ElMessage.warning('缺少患者信息，无法提交沟通记录')
    return
  }
  if (!syncDuration()) return
  try {
    await formRef.value?.validate()
  } catch {
    activeStep.value = 1
    return
  }
  submitting.value = true
  try {
    const payload = { pushToGroup: false, workflow: buildWorkflow() }
    if (props.callId) payload.callId = String(props.callId)
    if (props.virtualNumber) payload.virtualNumber = props.virtualNumber
    const patientId = String(props.patientId)
    const result = await createCsCallRecordById(patientId, payload)
    await clearCsCallDraftById(patientId).catch(() => null)
    ElMessage.success('电话回访记录已提交')
    emit('success', result)
    visible.value = false
  } catch {
    // 业务错误交给接口层提示，保留表单
  } finally {
    submitting.value = false
  }
}
</script>



<template>
  <el-drawer v-model="visible" size="680px" append-to-body :close-on-click-modal="false" class="call-workflow-drawer">
    <template #header>
      <div class="drawer-heading">
        <h2>电话回访工作流</h2>
        <p>当前关联：{{ patientName || '当前患者' }}（{{ patientId }}）</p>
      </div>
    </template>

    <el-empty v-if="draftLoading" description="正在恢复草稿" :image-size="80" />

    <el-form label-position="top" ref="formRef" :model="form" :rules="rules" label-width="110px" v-else>
<el-steps :active="activeStep" class="step-nav" simple>
  <el-step v-for="(s, idx) in STEPS" :key="s.title" :title="s.title">
    <template #icon>
      <span
        class="step-num"
        :class="{
          blue: idx < activeStep
        }"
      >
        {{ idx + 1 }}
      </span>
    </template>
  </el-step>
</el-steps>





      <div class="step-panel">
        <div class="step-title">
          <h3>{{ stepMeta.heading }}</h3>
          <p class="tip">{{ stepMeta.description }}</p>
        </div>

        <!-- 第一步：沟通结果 -->
        <div v-if="activeStep === 1" class="step-body">
          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="通话方式" prop="communication.channel">
                <el-select disabled v-model="form.communication.channel" placeholder="请选择">
                  <el-option label="本机电话" value="LOCAL" />
                </el-select>
              </el-form-item>


            </el-col>
            <el-col :span="12">
              <el-form-item label="通话时长">
                <el-input v-model="durationText" placeholder="00:00" @blur="syncDuration" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-form-item label="沟通结果" prop="communication.callStatus">
            <el-select v-model="callResult" placeholder="请选择沟通结果">
              <el-option v-for="o in CALL_RESULT_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="沟通类型" prop="communication.communicationType">
            <el-select v-model="form.communication.communicationType" placeholder="请选择沟通类型">
              <el-option v-for="o in COMMUNICATION_TYPE_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
            </el-select>
          </el-form-item>
          <!-- <el-form-item v-if="isFailedCall" label="未接通原因" prop="communication.failReason">
            <el-select v-model="form.communication.failReason" placeholder="请选择">
              <el-option v-for="o in CALL_RESULT_OPTIONS.filter(x => x.value !== 'SUCCESS')" :key="o.value" :label="o.label" :value="o.value" />
            </el-select>
          </el-form-item> -->
          <el-form-item label="备注">
            <el-input v-model="form.communication.note" type="textarea" rows="3" placeholder="记录沟通备注" />
          </el-form-item>
          <!-- <el-form-item label="通话录音与转写">
            <div class="recording-row">
              <span>{{ form.communication.transcriptStatus === 'PROCESSING' ? '录音已生成，AI 转写处理中' : '等待录音' }}</span>
              <el-tag v-if="form.communication.transcriptStatus === 'PROCESSING'" type="info">处理中</el-tag>
            </div>
          </el-form-item> -->
        </div>

        <!-- 第二步：信息记录 -->
        <div v-if="activeStep === 2" class="step-body">
          <!-- <div class="ai-summary-block">
            <div class="ai-summary-head">
              <span>AI 沟通摘要</span>
              <div class="action-links">
                <el-button type="text" @click="form.information.aiSummary = ''">重新生成</el-button>
                <el-button type="text">编辑</el-button>
              </div>
            </div>
            <el-input v-model="form.information.aiSummary" type="textarea" rows="4" />
          </div> -->

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="用药情况">
                <el-select v-model="form.information.medicationStatus" placeholder="请选择">
                  <el-option v-for="o in MEDICATION_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="身体恢复情况">
                <el-select v-model="form.information.recoveryStatus" placeholder="请选择">
                  <el-option v-for="o in RECOVERY_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>

          <el-form-item label="本次反馈症状">
            <el-checkbox-group v-model="form.information.symptoms">
              <el-checkbox-button v-for="s in SYMPTOM_OPTIONS" :key="s.value" :label="s.value">{{ s.label
                }}</el-checkbox-button>
            </el-checkbox-group>
          </el-form-item>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="进食与营养情况">
                <el-input v-model="form.information.nutrition" placeholder="记录饮食营养" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="运动与康复执行">
                <el-input v-model="form.information.rehabilitation" placeholder="记录运动康复情况" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="异常事件">
                <el-select v-model="form.information.abnormalEvent" placeholder="请选择">
                  <el-option v-for="item in ABNORMAL_EVENT_OPTIONS" :key="item.value" :label="item.label"
                    :value="item.value" />
                </el-select>
              </el-form-item>

            </el-col>
            <el-col :span="12">
              <el-form-item label="下次回访时间">
                <el-date-picker v-model="form.information.nextFollowUpAt" type="datetime" placeholder="选择时间" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-form-item label="客服备注">
            <el-input v-model="form.information.csRemark" type="textarea" rows="3" placeholder="客服补充备注" />
          </el-form-item>
        </div>

        <!-- 第三步：服务反馈 -->
        <div v-if="activeStep === 3" class="step-body">
          <el-form-item label="风险等级">
            <el-radio-group v-model="form.serviceFeedback.riskLevel">
              <el-radio-button v-for="r in RISK_OPTIONS" :key="r.value" :label="r.value">{{ r.label }}</el-radio-button>
            </el-radio-group>
          </el-form-item>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item class="form-border" label-position="left" label="需要医生介入">
                <el-switch v-model="form.serviceFeedback.doctorNeeded" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item class="form-border"  label-position="left"  label="需要安排复诊">
                <el-switch v-model="form.serviceFeedback.recheckNeeded" />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item class="form-border"  label-position="left"  label="需要陪诊服务">
                <el-switch v-model="form.serviceFeedback.escortNeeded" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item class="form-border"  label-position="left"  label="需要驻点协助">
                <el-switch v-model="form.serviceFeedback.stationHelpNeeded" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-form-item label="后续处理方式">
            <el-select v-model="form.serviceFeedback.followUpAction" placeholder="请选择">
              <el-option v-for="o in FOLLOW_UP_ACTION_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
            </el-select>
          </el-form-item>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="指定负责人">
                <el-select v-model="assigneeId" placeholder="选择负责人">
                  <el-option v-for="s in staffOptions" :key="s.id" :label="s.label" :value="s.id" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="处理期限">
                <el-date-picker v-model="form.serviceFeedback.dueAt" type="datetime" placeholder="选择截止时间" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-form-item label="内部反馈说明">
            <el-input v-model="form.serviceFeedback.internalNote" type="textarea" rows="3" placeholder="内部处理说明" />
          </el-form-item>
        </div>

        <!-- 第四步：满意度 -->
        <div v-if="activeStep === 4" class="step-body">
          <el-form-item label="本次服务满意度">
            <el-select v-model="form.satisfaction.overall" @change="handleOverallChange" placeholder="请选择">
              <el-option v-for="o in SATISFACTION_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
            </el-select>
          </el-form-item>
          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="问题是否解决">
                <el-select v-model="form.satisfaction.resolution" placeholder="请选择">
                  <el-option v-for="o in RESOLUTION_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="是否需要再次回访">
                <el-select v-model="form.satisfaction.needsFollowUp" placeholder="请选择">
                  <el-option label="需要" value=true />
                  <el-option label="不需要" value=false />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="响应速度评价">
                <el-select v-model="form.satisfaction.responseSpeed" placeholder="请选择">
                  <el-option v-for="o in EVALUATION_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="讲解清晰度评价">
                <el-select v-model="form.satisfaction.explanationClarity" placeholder="请选择">
                  <el-option v-for="o in EVALUATION_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>
          <el-form-item label="用户意见或补充说明">
            <el-input v-model="form.satisfaction.comment" type="textarea" rows="3" placeholder="记录用户的补充意见" />
          </el-form-item>
          <div class="tip-notice">
            提交后将生成电话回访沟通记录，并创建“客服再次回访”任务。
          </div>
        </div>
      </div>

      <div class="footer-actions">
        <el-button @click="saveDraft()" :disabled="busy">保存草稿</el-button>
        <div class="right-actions">
          <el-button v-if="activeStep > 1" @click="goPrev" :disabled="busy">上一步</el-button>
          <el-button v-if="activeStep < 4" type="primary" @click="goNext" :loading="advancing"
            :disabled="busy">下一步</el-button>
          <el-button v-if="activeStep === 4" type="primary" @click="submit" :loading="submitting"
            :disabled="busy">提交并完成</el-button>
        </div>
      </div>
    </el-form>
  </el-drawer>
</template>

<style scoped>
.drawer-heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-bottom:10px;
}

.drawer-heading h2 {
  margin: 0;
  font-size: 18px;
}

.drawer-heading p {
  margin: 0;
  color: #666;
  font-size: 13px;
}

.step-nav {
  margin-bottom: 16px;
}

.step-panel {
  padding: 4px 0;
}

.step-title h3 {
  margin: 0 0 4px;
  font-size: 16px;
}

.tip {
  color: #666;
  margin: 0 0 16px;
  font-size: 13px;
}

.step-body {
  padding-bottom: 12px;
}

.ai-summary-block {
  background: #f7f2ff;
  border-radius: 6px;
  padding: 12px;
  margin-bottom: 16px;
}

.ai-summary-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.action-links {
  display: flex;
  gap: 8px;
}

.recording-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.tip-notice {
  color: #409eff;
  font-size: 13px;
  margin-top: 8px;
}

.footer-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid #eee;
  position: absolute;
  bottom: 20px;
  left: 20px;
  right: 20px;
}

.right-actions {
  display: flex;
  gap: 10px;
}

:deep(.step-num) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 13px;
  flex-shrink: 0 !important;
  box-sizing: border-box;
  background: #e5e7eb;
  color: #666;
}
:deep(.step-num.blue) {
  background: #165cf5;
  color: #ffffff;
}
/* 连接线：已走过的线变蓝色，匹配截图 */
:deep(.el-steps--simple .el-step__line-inner) {
  background-color: #e5e7eb;
}
:deep(.el-steps--simple .el-step.is-process .el-step__line-inner),
:deep(.el-steps--simple .el-step.is-finish .el-step__line-inner) {
  background-color: #165cf5;
}


.step-panel{
  padding:0 20px
}
.form-border{

}
</style>
<style>
.call-workflow-drawer .el-drawer__body {
  padding: 0 !important;

}
.call-workflow-drawer  .el-step.is-simple .el-step__arrow{
  display: none!important;
}
</style>
