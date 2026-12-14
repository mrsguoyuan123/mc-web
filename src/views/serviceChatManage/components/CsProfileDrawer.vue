<script setup>
import { computed, ref, watch } from 'vue'
import { Close } from '@element-plus/icons-vue'
import { getCsPatientById, getDictDepartments } from '../../../api/index.js'
import {
  HEALTH_STATUS_TAG,
  MISSING_TEXT,
  fieldText,
  formatFieldText,
  healthStatusText,
  isEmptyValue,
  isFieldMissing,
  isMissing
} from '../../../utils/index.js'
import { avatarColor, maskPhone } from '../utils.js'
import BasicInfoTab from './profile/BasicInfoTab.vue'
import MedicalRecordTab from './profile/MedicalRecordTab.vue'
import HealthManageTab from './profile/HealthManageTab.vue'
import ServiceRelationTab from './profile/ServiceRelationTab.vue'
import CommunicationTab from './profile/CommunicationTab.vue'
import AttachmentTab from './profile/AttachmentTab.vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  patientId: { type: [String, Number], default: '' },
  conversationId: { type: [String, Number], default: '' },
  patient: { type: Object, default: null }
})

const emit = defineEmits(['update:modelValue'])

const detail = ref(null)
const loading = ref(false)
const activeTab = ref('basic')
const loadedTabs = ref(['basic'])

// 科室字典 map
const departmentMap = ref(new Map())

const tabs = [
  { key: 'basic', label: '基本信息' },
  { key: 'medical', label: '医疗档案' },
  { key: 'health', label: '健康管理' },
  { key: 'relation', label: '服务关系' },
  { key: 'communication', label: '沟通记录' },
  { key: 'attachment', label: '附件资料' }
]
const serviceStatusEnum = {
  IN_SERVICE: '服务中',
  EXPIRED_ARCHIVED: '超期已归档'
}
const summary = computed(() => detail.value || props.patient || {})

// 科室转换函数，和你之前保持一致
const resolveDepartment = (value) => {
  const r = summary.value
  // 优先直接返回已有科室名称字段
  const direct = r.departmentName || r.department
  if (!isMissing(direct)) return String(direct)
  if (isMissing(value)) return MISSING_TEXT
  const key = String(value)
  return departmentMap.value.get(key) || key
}

const fetchDetail = async () => {
  if (!props.patientId) return
  loading.value = true
  try {
    detail.value = await getCsPatientById(String(props.patientId))
    // 拉科室字典，静默失败不影响主流程
    getDictDepartments().then(res => {
      const deptList = Array.isArray(res) ? res : Array.isArray(res?.list) ? res.list : []
      departmentMap.value = new Map(deptList.map(dept => [String(dept.id), dept.name]))
    }).catch(() => { })
  } catch {
    detail.value = null
  } finally {
    loading.value = false
  }
}

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) {
      activeTab.value = 'basic'
      loadedTabs.value = ['basic']
      fetchDetail()
    } else {
      detail.value = null
      activeTab.value = 'basic'
      loadedTabs.value = ['basic']
    }
  }
)

const closeDrawer = () => emit('update:modelValue', false)

const handleTabChange = (key) => {
  if (!loadedTabs.value.includes(key)) loadedTabs.value.push(key)
}

const genderAge = computed(() => {
  const gender = fieldText(summary.value.gender)
  const age = isFieldMissing(summary.value.age)
    ? MISSING_TEXT
    : isEmptyValue(summary.value.age)
      ? '-'
      : `${summary.value.age}岁`
  return `${gender} / ${age}`
})

</script>

<template>
  <el-drawer :model-value="modelValue" direction="rtl" size="88%" :with-header="false" class="profile-drawer"
    @update:model-value="emit('update:modelValue', $event)">
    <div class="drawer-shell">
      <header class="drawer-header">
        <div class="header-main">
          <div class="title-row">
            <h3>用户完整资料</h3>
            <el-tag size="small" type="primary" effect="plain">数据来源：用户管理仓</el-tag>
          </div>
          <!-- 接口未提供：Patient/CsPatientDetail 均无用户编号字段，待后端补 patientCode -->
          <p class="title-sub">
            {{ fieldText(summary.name) }}
            · 用户编号
            <span>{{ summary.id }}</span>
          </p>
        </div>
        <div class="header-actions">
          <el-button @click="closeDrawer">返回聊天</el-button>
          <button type="button" class="close-btn" aria-label="关闭" @click="closeDrawer">
            <el-icon>
              <Close />
            </el-icon>
          </button>
        </div>
      </header>

      <div v-loading="loading" class="summary-bar">
        <div class="summary-left">
          <span class="avatar" :style="{ background: avatarColor(summary.name) }">
            {{ isMissing(summary.name) ? '?' : String(summary.name).slice(0, 1) }}
          </span>
          <div class="summary-user">
            <strong :class="{ missing: isFieldMissing(summary.name) }">{{ fieldText(summary.name) }}</strong>
            <span class="sub-line">{{ genderAge }}</span>
            <span class="sub-line">
              {{ formatFieldText(summary.phone, maskPhone) }}
            </span>
          </div>
        </div>

        <div class="summary-block">
          <label>医院</label>
          <p :class="{ missing: isFieldMissing(summary.hospitalName) }">{{ fieldText(summary.hospitalName) }}</p>
        </div>
        <div class="summary-block">
          <!-- 接口未提供：CsPatientDetail 仅回传 departmentId，无科室名称 -->
          <label>科室</label>
          <p :class="{ missing: isFieldMissing(summary.departmentId) && isMissing(summary.departmentName) }">
            {{ resolveDepartment(summary.departmentId) }}
          </p>
        </div>
        <div class="summary-block">
          <label>健康状态</label>
          <el-tag v-if="!isFieldMissing(summary.healthStatus) && !isEmptyValue(summary.healthStatus)" size="small"
            :type="HEALTH_STATUS_TAG[summary.healthStatus] || 'info'">
            {{ healthStatusText(summary.healthStatus) }}
          </el-tag>
          <p v-else-if="isFieldMissing(summary.healthStatus)" class="missing">{{ MISSING_TEXT }}</p>
          <p v-else>-</p>
        </div>

        <div class="summary-status">
          <label>当前服务状态</label>
          <!-- 接口未提供：服务状态枚举未在 CsPatientDetail 下发 -->
          <p class="missing">{{ serviceStatusEnum[summary.serviceStatus] || summary.serviceStatus || '-' }}</p>
        </div>
      </div>

      <el-tabs v-model="activeTab" class="drawer-tabs" @tab-change="handleTabChange">
        <el-tab-pane v-for="tab in tabs" :key="tab.key" :name="tab.key" :label="tab.label">
          <BasicInfoTab v-if="loadedTabs.includes('basic') && tab.key === 'basic'" :patient-id="patientId" />
          <MedicalRecordTab v-if="loadedTabs.includes('medical') && tab.key === 'medical'" :patient-id="patientId"
            :conversation-id="conversationId" />
          <HealthManageTab v-if="loadedTabs.includes('health') && tab.key === 'health'" :patient-id="patientId"
            :conversation-id="conversationId" />
          <ServiceRelationTab v-if="loadedTabs.includes('relation') && tab.key === 'relation'"
            :patient-id="patientId" />
          <CommunicationTab v-if="loadedTabs.includes('communication') && tab.key === 'communication'"
            :patient-id="patientId" />
          <AttachmentTab v-if="loadedTabs.includes('attachment') && tab.key === 'attachment'" :patient-id="patientId" />
        </el-tab-pane>
      </el-tabs>
    </div>
  </el-drawer>
</template>

<style scoped>
.drawer-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #f8fafc;
}

.drawer-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 28px 16px;
  background: #fff;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.title-row h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: #111827;
}

.title-sub {
  margin: 8px 0 0;
  font-size: 13px;
  color: #64748b;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: #64748b;
  font-size: 18px;
  cursor: pointer;
}

.close-btn:hover {
  background: #f1f5f9;
  color: #1f2937;
}

.summary-bar {
  display: flex;
  align-items: center;
  gap: 48px;
  margin: 16px 28px 0;
  padding: 18px 24px;
  border: 1px solid #edf1f7;
  border-radius: 14px;
  background: #fff;
}

.summary-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  border-radius: 50%;
  color: #fff;
  font-size: 22px;
  font-weight: 700;
}

.summary-user {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.summary-user strong {
  font-size: 16px;
  color: #1f2937;
}

.sub-line {
  font-size: 12px;
  color: #94a3b8;
}

.summary-block,
.summary-status {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.summary-block label,
.summary-status label {
  font-size: 12px;
  color: #94a3b8;
}

.summary-block p,
.summary-status p {
  margin: 0;
  font-size: 13px;
  color: #1f2937;
}

.summary-status {
  margin-left: auto;
  align-items: flex-end;
}

.missing {
  color: #ef4444;
  font-size: 12px;
}

.drawer-tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  margin: 16px 28px 28px;
  padding: 0 20px 20px;
  border-radius: 14px;
  background: #fff;
}

.drawer-tabs :deep(.el-tabs__header) {
  margin-bottom: 18px;
}

.drawer-tabs :deep(.el-tabs__nav-wrap::after) {
  height: 1px;
}

.drawer-tabs :deep(.el-tab-pane) {
  min-height: 300px;
}

.drawer-tabs :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
</style>
<style>
.profile-drawer .el-drawer__body {
  padding: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
</style>
