<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Camera,
  CircleCheckFilled,
  Location,
  Phone,
  WarningFilled
} from '@element-plus/icons-vue'
import {
  getPatientById,
  getPatientsServiceRecordsById,
  updatePatientById
} from '../../../api/index.js'
import {
  displayText,
  formatTime,
  normalizePhotoList,
  safeParseJson,
  toPage
} from '../../../utils/index.js'

const PAGE_SIZE = 20

const TASK_STATUS_TEXT = { COMPLETED: '已完成', INCOMPLETE: '未完成' }
const SERVICE_TYPE_TEXT = {
  HOSPITAL_ESCORT: '院内陪诊',
  FOLLOW_UP_ESCORT: '复诊陪诊',
  EXAM_ESCORT: '检查陪同',
  MEDICATION_PICKUP: '取药陪同',
  HOME_ASSIST: '上门协助健康管理',
  HOME_SERVICE: '上门服务'
}
const BOOKING_STATUS_TEXT = {
  WAIT_ACCEPT: '待接单',
  CONFIRMED: '已确认',
  IN_SERVICE: '服务中',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
}
const OTHER_SITUATION_TEXT = {
  NORMAL: '正常',
  EMPTY_NESTER: '空巢老人',
  MOBILITY_IMPAIRED: '行动不便',
  OTHER: '其他'
}
const SOURCE_TEXT = { PATIENT: '患者发起', ADMIN: '后台发起' }
const CHECKIN_TYPE_TEXT = {
  ARRIVE: '到达打卡',
  CHECK_IN: '到达打卡',
  FINISH: '完成打卡',
  CHECK_OUT: '完成打卡'
}


const props = defineProps({
  visible: { type: Boolean, default: false },
  record: { type: Object, default: () => ({}) }
})
const emit = defineEmits(['update:visible'])

const dialogVisible = computed({
  get: () => props.visible,
  set: (value) => emit('update:visible', value)
})

const patient = computed(() => props.record || {})
const patientId = computed(() => (patient.value.id ? String(patient.value.id) : ''))
const patientName = computed(() =>
  pickText(patient.value.name, patient.value.patientName, patient.value.userName)
)

const loading = ref(false)
const saving = ref(false)
const activeTab = ref('CALL')
const precautions = ref('')
const precautionsDraft = ref('')
const editing = ref(false)
const callPage = ref(createPage())
const visitPage = ref(createPage())
let requestSeq = 0

function createPage() {
  return { list: [], total: 0, page: 1, pageSize: PAGE_SIZE }
}

const isMissing = (value) => value === undefined || value === null || value === ''

function pickText(...values) {
  const value = values.find((item) => !isMissing(item))
  return isMissing(value) ? '-' : String(value)
}

const firstValue = (...values) => values.find((value) => !isMissing(value)) ?? ''

const enumText = (map, value, fallback = '') => {
  if (isMissing(value)) return '-'
  return map[value] || fallback || displayText(value)
}

const currentPage = computed(() =>
  activeTab.value === 'CALL' ? callPage.value : visitPage.value
)

function checkinsOf(item) {
  if (!item) return []
  let checkins = item.checkins
  if (typeof checkins === 'string') checkins = safeParseJson(checkins, [])

  let list = Array.isArray(checkins)
    ? checkins
    : checkins && typeof checkins === 'object'
      ? [checkins]
      : []

  list = list.filter(Boolean)
  if (!list.length && item.locationCheck) {
    list.push({
      type: item.locationCheck.checkOutAt ? 'FINISH' : 'ARRIVE',
      address: item.locationCheck.address,
      latitude: item.locationCheck.latitude,
      longitude: item.locationCheck.longitude,
      capturedAt: item.locationCheck.checkedAt || item.locationCheck.checkOutAt
    })
  }
  return list
}

function checkinTimeValue(checkin) {
  const raw = firstValue(
    checkin?.capturedAt,
    checkin?.createTime,
    checkin?.checkinTime,
    checkin?.checkedAt,
    checkin?.checkOutAt
  )
  if (!raw) return 0
  if (typeof raw === 'number') return raw
  const time = new Date(String(raw).replace(' ', 'T')).getTime()
  return Number.isFinite(time) ? time : 0
}

function latestCheckin(item) {
  const checkins = checkinsOf(item)
  if (!checkins.length) return null
  return [...checkins].sort((a, b) => checkinTimeValue(b) - checkinTimeValue(a))[0]
}

const checkinTypeText = (type) => enumText(CHECKIN_TYPE_TEXT, type, '现场打卡')

const checkinNeedText = (item) => {
  const latest = latestCheckin(item)
  return latest ? `打卡记录：${checkinTypeText(latest.type)}` : '打卡记录：无需现场打卡'
}

const checkinTimeText = (item) => {
  const latest = latestCheckin(item)
  if (!latest) return ''
  return formatTime(firstValue(latest.capturedAt, latest.createTime, latest.checkedAt), true)
}

const callPhotos = (item) => normalizePhotoList({ checkins: checkinsOf(item) })
const visitPhotos = (item) => normalizePhotoList(item)
const recordNo = (item) => String(item.id ?? '-')
const callSummary = (item) =>
  pickText(
    item.recoveryDescription,
    item.recordRemark,
    item.followUpDemand,
    item.content,
    item.remark
  )
const callTime = (item) =>
  formatTime(firstValue(item.createTime, item.callTime, item.recoveryTime, item.updateTime))

const visitStatusText = (status) => TASK_STATUS_TEXT[status] || displayText(status)
const visitStatusType = (status) => {
  if (status === 'COMPLETED') return 'success'
  if (status === 'INCOMPLETE') return 'warning'
  return 'info'
}

const serviceTypeText = (item) => {
  const value = firstValue(
    item.serviceTypeText,
    item.serviceTypeLabel,
    item.booking?.serviceTypeLabel,
    item.booking?.serviceTypeText,
    item.serviceType,
    item.booking?.serviceType
  )
  return value === '' ? '-' : SERVICE_TYPE_TEXT[value] || String(value)
}

const visitCaregiver = (item) =>
  pickText(
    item.csName,
    item.caregiverName,
    item.operatorName,
    item.caregiverInfo?.name,
    item.caregiver?.name,
    item.booking?.caregiverName
  )

const visitLocation = (item) =>
  pickText(latestCheckin(item)?.address, item.locationCheck?.address)

const bookingStatusText = (item) =>
  enumText(BOOKING_STATUS_TEXT, firstValue(item.booking?.status, item.status))
const otherSituationText = (item) => enumText(OTHER_SITUATION_TEXT, item.otherSituation)
const sourceText = (item) => enumText(SOURCE_TEXT, firstValue(item.source, item.booking?.source))

const visitServiceTime = (item) => {
  const latest = latestCheckin(item)
  const date = firstValue(
    latest?.capturedAt,
    latest?.createTime,
    item.booking?.serviceDate,
    item.checkoutAt,
    item.createTime
  )
  return date ? formatTime(date, true) : '-'
}

const visitServiceContent = (item) =>
  pickText(
    item.recoveryDescription,
    item.serviceContent,
    item.content,
    item.specialFeedback,
    item.booking?.remark
  )

// 区分类型标签颜色
const tagTypeByRecord = (typeKey) => {
  if (typeKey === 'CALL') return 'success'
  if (typeKey === 'ESCORT') return 'primary'
  if (typeKey === 'HOME') return 'warning'
  return 'info'
}
const tagLabelByRecord = (item) => {
  if (item._isCall) return '电话回访'
  const st = serviceTypeText(item)
  if (st.includes('陪诊')) return '陪诊服务'
  return '上门服务'
}
const recordTypeKey = (item, isCall) => {
  if (isCall) return 'CALL'
  const st = serviceTypeText(item)
  if (st.includes('陪诊')) return 'ESCORT'
  return 'HOME'
}

async function loadPatientDetail(id) {
  try {
    const detail = await getPatientById(id)
    precautions.value = detail?.precautions || ''
    precautionsDraft.value = precautions.value
  } catch (err) {
    ElMessage.error(err?.message || '患者注意事项加载失败')
  }
}

async function loadRecords(page = 1) {
  if (!patientId.value) return
  const id = patientId.value
  const seq = ++requestSeq
  loading.value = true
  try {
    const res = await getPatientsServiceRecordsById(id, {
      type: 'ALL',
      page,
      pageSize: PAGE_SIZE
    })
    if (seq !== requestSeq || id !== patientId.value) return

    const callData = toPage(res?.callRecords)
    const visitData = toPage(res?.visitRecords)
    callPage.value = {
      list: callData.list.map(i => ({ ...i, _isCall: true })),
      total: callData.total,
      page: callData.page || page,
      pageSize: Number(callData.pageSize) || PAGE_SIZE
    }
    visitPage.value = {
      list: visitData.list,
      total: visitData.total,
      page: visitData.page || page,
      pageSize: Number(visitData.pageSize) || PAGE_SIZE
    }
  } catch (err) {
    if (seq === requestSeq && id === patientId.value) {
      callPage.value = createPage()
      visitPage.value = createPage()
      ElMessage.error(err?.message || '服务记录加载失败，请稍后重试')
    }
  } finally {
    if (seq === requestSeq && id === patientId.value) loading.value = false
  }
}

function startEdit() {
  precautionsDraft.value = precautions.value
  editing.value = true
}

function cancelEdit() {
  precautionsDraft.value = precautions.value
  editing.value = false
}

async function savePrecautions() {
  if (!patientId.value) return
  saving.value = true
  try {
    await updatePatientById(patientId.value, { precautions: precautionsDraft.value || '' })
    precautions.value = precautionsDraft.value || ''
    editing.value = false
    ElMessage.success('注意事项已保存')
  } catch (err) {
    ElMessage.error(err?.message || '注意事项保存失败')
  } finally {
    saving.value = false
  }
}

function resetDialog() {
  activeTab.value = 'CALL'
  precautions.value = ''
  precautionsDraft.value = ''
  editing.value = false
  callPage.value = createPage()
  visitPage.value = createPage()
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible || !patientId.value) return
    resetDialog()
    requestSeq += 1
    loadPatientDetail(patientId.value)
    loadRecords(1)
  }
)
</script>

<template>
  <el-dialog v-model="dialogVisible" class="service-record-dialog visit-record-dialog"
    :title="`陪诊 / 上门服务记录 · ${patientName}`" width="620px" append-to-body @close="resetDialog">
    <div class="visit-notice">
      <div class="visit-notice-main">
        <el-icon class="notice-icon">
          <WarningFilled />
        </el-icon>
        <div class="notice-content">
          <h4>注意事项（陪诊 / 上门服务前必读）</h4>
          <el-input v-model="precautionsDraft" type="textarea" :rows="3" :disabled="!editing" maxlength="500"
            show-word-limit placeholder="请输入注意事项" />
        </div>
      </div>
      <div class="notice-actions">
        <template v-if="editing">
          <el-button size="small" @click="cancelEdit">取消</el-button>
          <el-button size="small" type="primary" :loading="saving" @click="savePrecautions">
            保存
          </el-button>
        </template>
        <el-button v-else size="small" type="primary" @click="startEdit">修改</el-button>
      </div>
    </div>

    <el-tabs v-model="activeTab" class="record-tabs">
      <el-tab-pane label="电话回访" name="CALL">
        <div class="visit-scroll" v-loading="loading">
          <article v-for="item in callPage.list" :key="`call-${String(item.id)}`" class="dialog-record-card">
            <div class="dialog-card-head">
              <div class="head-left">
                <el-tag :type="tagTypeByRecord(recordTypeKey(item, true))" size="small" effect="light">
                  {{ tagLabelByRecord(item) }}
                </el-tag>
                <span class="staff-name">{{ visitCaregiver(item) }}</span>
              </div>
              <el-tag type="success" effect="light" size="small">已完成</el-tag>
            </div>
            <p class="card-desc">{{ callSummary(item) }}</p>
            <div class="card-row">
              <span>{{ checkinNeedText(item) }}</span>
              <span>位置 / 结果：电话回访已记录</span>
            </div>
            <div class="card-row">
              <span>现场照片：{{ callPhotos(item).length }} 张留痕</span>
              <span>{{ callTime(item) }}</span>
            </div>
            <div class="card-footer">记录编号：{{ recordNo(item) }}</div>
          </article>

          <el-empty v-if="!callPage.list.length" description="暂无电话回访记录" :image-size="80" />
        </div>
      </el-tab-pane>

      <el-tab-pane label="陪诊 / 上门" name="VISIT">
        <div class="visit-scroll" v-loading="loading">
          <article v-for="item in visitPage.list" :key="`visit-${String(item.id)}`" class="dialog-record-card">
            <div class="dialog-card-head">
              
              <div class="head-left">
                <el-tag :type="tagTypeByRecord(recordTypeKey(item, false))" size="small" effect="light">
                  {{ tagLabelByRecord(item) }}
                </el-tag>
                <span class="staff-name">{{ visitCaregiver(item) }}</span>
              </div>
              <el-tag :type="visitStatusType(item.taskCompleted)" effect="light" size="small">
                {{ visitStatusText(item.taskCompleted) }}
              </el-tag>
            </div>
            <p class="card-desc">{{ visitServiceContent(item) }}</p>
            <div class="card-row">
              <span>{{ checkinNeedText(item) }} {{ checkinTimeText(item) }}</span>
              <span>位置 / 结果：{{ visitLocation(item) }}</span>
            </div>
            <div class="card-row">
              <span>现场照片：{{ visitPhotos(item).length }} 张留痕</span>
              <span>{{ visitServiceTime(item) }}</span>
            </div>
            <div  v-show="tagLabelByRecord(item)=='陪诊服务'">
              <div class="card-row" v-if="item.booking">
              <span>就诊科室：
                <el-tag type="primary" effect="light" size="small">
                  {{ item.booking.departmentName || '暂无' }}
                </el-tag>
              </span>
            </div>
            </div>
            <div class="flex-between" v-show="tagLabelByRecord(item)=='上门服务'">
               <div class="card-row" v-if="item.content">
              <span>辅导内容：
                <el-tag type="primary" effect="light" size="small">{{ item.content }}</el-tag>
              </span>
            </div>
            <div class="card-row" v-if="item.otherSituation">
              <span>现场情况：
                <el-tag type="primary" effect="light" size="small">
                  {{ OTHER_SITUATION_TEXT[item.otherSituation] ?? item.otherSituation }}
                </el-tag>
              </span>
            </div>
            </div>


            <!-- <div class="card-row" v-if="item.specialFeedback">
              <span>现场情况：
                <el-tag  type="primary" effect="light" size="small">{{ item.specialFeedback }}</el-tag>
              </span>
            </div> -->
            <div class="card-footer">记录编号：{{ recordNo(item) }}</div>
          </article>
          <el-empty v-if="!visitPage.list.length" description="暂无驻点陪诊 / 上门服务记录" :image-size="80" />
        </div>
      </el-tab-pane>
    </el-tabs>

    <template #footer>
      <div class="dialog-footer-bar">
        <el-pagination v-if="currentPage.total > currentPage.pageSize" small background
          layout="total, prev, pager, next" :total="currentPage.total" :current-page="currentPage.page"
          :page-size="currentPage.pageSize" :pager-count="5" @current-change="loadRecords" />
        <el-button @click="dialogVisible = false">关闭</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style>
.el-dialog.service-record-dialog.visit-record-dialog {
  border-radius: 12px;
  overflow: hidden;
}

.el-dialog.service-record-dialog.visit-record-dialog .el-dialog__header {
  margin-right: 0;
  border-bottom: 1px solid #e5e7eb;
}

.el-dialog.service-record-dialog.visit-record-dialog .el-dialog__title {
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}

.el-dialog.service-record-dialog.visit-record-dialog .el-dialog__body {
  padding: 16px 20px;
  color: #1f2937;
}

.el-dialog.service-record-dialog.visit-record-dialog .el-dialog__footer {
  padding: 12px 20px 18px;
  border-top: 1px solid #f3f4f6;
}

.service-record-dialog.visit-record-dialog .visit-notice {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  border: 1px solid #fde68a;
  border-radius: 10px;
  background: #fffbeb;
  padding: 12px 14px;
}

.service-record-dialog.visit-record-dialog .visit-notice-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.service-record-dialog.visit-record-dialog .notice-icon {
  flex: 0 0 auto;
  margin-top: 3px;
  color: #d97706;
  font-size: 18px;
}

.service-record-dialog.visit-record-dialog .notice-content {
  flex: 1;
  min-width: 0;
}

.service-record-dialog.visit-record-dialog .notice-content h4 {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 700;
  color: #92400e;
}

.service-record-dialog.visit-record-dialog .notice-actions {
  flex: 0 0 auto;
  padding-top: 24px;
}

.service-record-dialog.visit-record-dialog .record-tabs {
  margin-top: 12px;
}

.service-record-dialog.visit-record-dialog .record-tabs .el-tabs__content {
  min-height: 240px;
}

.service-record-dialog.visit-record-dialog .visit-scroll {
  max-height: 56vh;
  overflow-y: auto;
  padding-right: 4px;
}

.service-record-dialog.visit-record-dialog .dialog-record-card {
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
  padding: 16px;
}

.service-record-dialog.visit-record-dialog .dialog-record-card+.dialog-record-card {
  margin-top: 14px;
}

.service-record-dialog.visit-record-dialog .dialog-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.service-record-dialog.visit-record-dialog .head-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.service-record-dialog.visit-record-dialog .staff-name {
  font-weight: 500;
}

.service-record-dialog.visit-record-dialog .card-desc {
  margin: 0 0 10px;
  color: #333;
  line-height: 1.5;
}

.service-record-dialog.visit-record-dialog .card-row {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  color: #555;
  margin-bottom: 6px;
}

.service-record-dialog.visit-record-dialog .card-footer {
  margin-top: 10px;
  font-size: 13px;
  color: #888;
}

.service-record-dialog.visit-record-dialog .dialog-footer-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}

@media (max-width: 768px) {
  .el-dialog.service-record-dialog.visit-record-dialog {
    width: calc(100vw - 24px) !important;
  }

  .service-record-dialog.visit-record-dialog .visit-notice,
  .service-record-dialog.visit-record-dialog .dialog-footer-bar {
    flex-direction: column;
  }

  .service-record-dialog.visit-record-dialog .notice-actions {
    width: 100%;
    padding-top: 0;
  }

  .service-record-dialog.visit-record-dialog .card-row {
    flex-direction: column;
    gap: 4px;
  }
}
</style>
