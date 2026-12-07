<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Camera,
  CircleCheckFilled,
  Location,
  WarningFilled
} from '@element-plus/icons-vue'
import { getPatientsServiceRecordsById } from '../../../api/index.js'
import {
  displayText,
  formatTime,
  resolveFileUrl,
  toPage
} from '../../../utils/index.js'

const DIALOG_PAGE_SIZE = 5

const TASK_STATUS_TEXT = {
  COMPLETED: '已完成',
  INCOMPLETE: '未完成'
}

const SERVICE_TYPE_TEXT = {
  HOSPITAL_ESCORT: '院内陪诊',
  FOLLOW_UP_ESCORT: '复诊陪诊',
  EXAM_ESCORT: '检查陪同',
  MEDICATION_PICKUP: '取药陪同',
  HOME_ASSIST: '上门协助健康管理'
}

const PERIOD_TEXT = {
  MORNING: '上午',
  AFTERNOON: '下午',
  FULLDAY: '全天'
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

const SOURCE_TEXT = {
  PATIENT: '患者发起',
  ADMIN: '后台发起'
}

const CHECKIN_TYPE_TEXT = {
  ARRIVE: '到达打卡',
  FINISH: '完成打卡'
}

const props = defineProps({
  visible: { type: Boolean, default: false },
  record: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['update:visible'])

const patient = computed(() => props.record || {})
const patientId = computed(() => (patient.value.id ? String(patient.value.id) : ''))
const patientName = computed(() =>
  pickText(patient.value.name, patient.value.patientName, patient.value.userName)
)

const loading = ref(false)
const recordPage = ref(createRecordPage())
const recordList = computed(() => recordPage.value.list)
const recordTotal = computed(() => recordPage.value.total)

const dialogVisible = computed({
  get: () => props.visible,
  set: (value) => emit('update:visible', value)
})

function createRecordPage() {
  return { list: [], total: 0, page: 1, pageSize: DIALOG_PAGE_SIZE }
}

const isMissing = (value) => value === undefined || value === null || value === ''

function pickText(...values) {
  for (const value of values) {
    if (!isMissing(value)) return String(value)
  }
  return '-'
}

const firstValue = (...values) => values.find((value) => !isMissing(value)) ?? ''

const enumText = (map, value, fallbackText = '') => {
  if (isMissing(value)) return '-'
  return map[value] || fallbackText || displayText(value)
}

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
    item.caregiverName,
    item.operatorName,
    item.caregiverInfo?.name,
    item.caregiver?.name,
    item.booking?.caregiverName
  )

const visitLocation = (item) =>
  pickText(
    item.hospitalName,
    item.serviceAreaName,
    item.departmentName,
    item.booking?.hospitalName,
    item.booking?.serviceAreaName,
    item.booking?.departmentName,
    item.locationCheck?.address,
    item.checkins?.[0]?.address
  )

const visitCheckinCount = (item) =>
  Array.isArray(item.checkins) ? item.checkins.length : item.locationCheck ? 1 : 0

const bookingStatusText = (item) =>
  enumText(BOOKING_STATUS_TEXT, firstValue(item.booking?.status, item.status))

const otherSituationText = (item) =>
  enumText(OTHER_SITUATION_TEXT, item.otherSituation)

const sourceText = (item) =>
  enumText(SOURCE_TEXT, firstValue(item.source, item.booking?.source))

const checkinTypeText = (type) => enumText(CHECKIN_TYPE_TEXT, type)

const normalizePhoto = (photo) => {
  if (isMissing(photo)) return ''
  const url = typeof photo === 'string' ? photo : photo?.url || photo?.path || photo?.fileUrl
  return url ? resolveFileUrl(url) : ''
}

const toPhotoArray = (value) => {
  if (isMissing(value)) return []
  return (Array.isArray(value) ? value : [value]).map(normalizePhoto).filter(Boolean)
}

const visitPhotos = (item) => {
  const photos = [
    ...toPhotoArray(item.photoCheck?.photos),
    ...toPhotoArray(item.photos),
    ...(Array.isArray(item.checkins)
      ? item.checkins.flatMap((checkin) => toPhotoArray(checkin.photos))
      : [])
  ]
  return Array.from(new Set(photos))
}

const visitCheckins = (item) => {
  const checkins = Array.isArray(item.checkins) ? [...item.checkins] : []
  if (!checkins.length && item.locationCheck) {
    checkins.push({
      type: item.locationCheck.checkOutAt ? 'FINISH' : 'ARRIVE',
      address: item.locationCheck.address,
      latitude: item.locationCheck.latitude,
      longitude: item.locationCheck.longitude,
      createTime: item.locationCheck.checkedAt || item.locationCheck.checkOutAt,
      capturedAt: item.locationCheck.capturedAt
    })
  }
  return checkins
}

const checkinLocation = (checkin) =>
  pickText(
    checkin.address,
    checkin.latitude !== undefined && checkin.longitude !== undefined
      ? `${checkin.latitude}, ${checkin.longitude}`
      : ''
  )

const visitServiceTime = (item) => {
  const booking = item.booking || {}
  const date = firstValue(booking.serviceDate, item.checkoutAt, item.createTime)
  if (isMissing(date)) return '-'
  const period = PERIOD_TEXT[booking.period]
  const startTime = firstValue(booking.startTime)
  const endTime = firstValue(booking.endTime)
  const range = startTime && endTime ? `${startTime}-${endTime}` : ''
  return [formatTime(date), period, range].filter(Boolean).join(' ')
}

const visitServiceContent = (item) =>
  pickText(
    item.serviceContent,
    item.content,
    item.recoveryDescription,
    item.specialFeedback,
    item.booking?.remark
  )

const visitRecordNo = (item) =>
  pickText(item.recordNo, item.serviceRecordNo, item.recordCode, item.id)

const visitNoticeText = computed(() =>
  pickText(patient.value.precautions, patient.value.specialNotes, patient.value.attentionNotes)
)

const loadPage = async (page = 1) => {
  if (!patientId.value) {
    recordPage.value = createRecordPage()
    return
  }
  const currentId = patientId.value
  loading.value = true
  try {
    const res = await getPatientsServiceRecordsById(currentId, {
      type: 'VISIT',
      page,
      pageSize: DIALOG_PAGE_SIZE
    })
    if (currentId !== patientId.value) return
    const pageData = toPage(res?.visitRecords ?? res)
    recordPage.value = {
      list: pageData.list,
      total: pageData.total,
      page: pageData.page,
      pageSize: Number(pageData.pageSize) || DIALOG_PAGE_SIZE
    }
  } catch (err) {
    if (currentId === patientId.value) recordPage.value = createRecordPage()
    ElMessage.error(err?.message || '服务记录加载失败，请稍后重试')
  } finally {
    if (currentId === patientId.value) loading.value = false
  }
}

const onPageChange = (page) => loadPage(page)

const onDialogClose = () => {
  recordPage.value = createRecordPage()
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    recordPage.value = createRecordPage()
    loadPage(1)
  }
)
</script>

<template>
  <el-dialog
    v-model="dialogVisible"
    class="service-record-dialog visit-record-dialog"
    :title="`陪诊 / 上门服务记录 · ${patientName}`"
    width="500px"
    append-to-body
    @close="onDialogClose"
  >
    <p class="dialog-intro">
      与小程序驻点端同步的打卡、拍照和自定义服务字段，管理员、客服、驻点均可查看。
    </p>
    <div class="visit-dialog-content" v-loading="loading">
      <div class="visit-notice">
        <div class="visit-notice-main">
          <el-icon class="notice-icon">
            <WarningFilled />
          </el-icon>
          <div>
            <h4>注意事项</h4>
            <div>修改后会同步到小程序驻点服务页，驻点在陪诊或上门前可直接查看。</div>
            <p>{{ visitNoticeText }}</p>
          </div>
        </div>
        <el-tooltip content="注意事项修改接口未提供，暂不可编辑" placement="top">
          <span>
            <el-button size="small" disabled>修改</el-button>
          </span>
        </el-tooltip>
      </div>

      <div class="visit-scroll">
        <template v-if="recordList.length">
          <article
            v-for="item in recordList"
            :key="String(item.id)"
            class="dialog-record-card visit-dialog-card"
          >
            <div class="dialog-card-head">
              <div class="dialog-title-wrap">
                <el-icon class="dialog-title-icon visit-icon">
                  <Location />
                </el-icon>
                <div>
                  <h4>{{ serviceTypeText(item) }}</h4>
                  <p>{{ visitServiceTime(item) }}</p>
                </div>
              </div>
              <el-tag :type="visitStatusType(item.taskCompleted)" effect="light" size="small">
                {{ visitStatusText(item.taskCompleted) }}
              </el-tag>
            </div>

            <div class="visit-info-grid">
              <div><span>服务人员</span><strong>{{ visitCaregiver(item) }}</strong></div>
              <div><span>服务地点</span><strong>{{ visitLocation(item) }}</strong></div>
              <div><span>服务时间</span><strong>{{ visitServiceTime(item) }}</strong></div>
              <div><span>订单状态</span><strong>{{ bookingStatusText(item) }}</strong></div>
            </div>

            <div class="visit-section">
              <h5>服务内容</h5>
              <p>{{ visitServiceContent(item) }}</p>
            </div>

            <div class="visit-section">
              <h5>打卡记录</h5>
              <div v-if="visitCheckins(item).length" class="checkin-list">
                <div
                  v-for="(checkin, index) in visitCheckins(item)"
                  :key="String(checkin.id || index)"
                  class="checkin-row"
                >
                  <el-icon class="checkin-icon">
                    <CircleCheckFilled />
                  </el-icon>
                  <div>
                    <strong>{{ checkinTypeText(checkin.type) }}</strong>
                    <span>{{ formatTime(checkin.capturedAt || checkin.createTime, true) }}</span>
                    <p>{{ checkinLocation(checkin) }}</p>
                  </div>
                </div>
              </div>
              <p v-else class="sub-empty">暂无打卡记录</p>
            </div>

            <div class="visit-section">
              <h5>
                <el-icon class="section-mini-icon">
                  <Camera />
                </el-icon>
                现场照片（{{ visitPhotos(item).length }} 张）
              </h5>
              <div v-if="visitPhotos(item).length" class="visit-photo-grid">
                <el-image
                  v-for="(photo, index) in visitPhotos(item)"
                  :key="`${String(item.id)}-${index}`"
                  :src="photo"
                  fit="cover"
                  class="visit-photo"
                  :preview-src-list="visitPhotos(item)"
                  :initial-index="index"
                  preview-teleported
                />
              </div>
              <p v-else class="sub-empty">无</p>
            </div>

            <div class="visit-section">
              <h5>反馈信息</h5>
              <div class="visit-feedback-grid">
                <div>
                  <span>身体恢复情况</span>
                  <strong>{{ displayText(item.recoveryDescription) }}</strong>
                </div>
                <div><span>其他情况</span><strong>{{ otherSituationText(item) }}</strong></div>
                <div>
                  <span>特殊情况反馈</span>
                  <strong>{{ displayText(item.specialFeedback) }}</strong>
                </div>
                <div><span>来源</span><strong>{{ sourceText(item) }}</strong></div>
              </div>
            </div>

            <div class="visit-tags">
              <el-tag size="small" effect="plain" :type="item.traceComplete ? 'success' : 'info'">
                {{ item.traceComplete ? '留痕完整' : '留痕不完整' }}
              </el-tag>
              <el-tag size="small" effect="plain" type="warning">
                打卡 {{ visitCheckinCount(item) }} 次
              </el-tag>
              <el-tag size="small" effect="plain" type="primary">
                照片 {{ visitPhotos(item).length }} 张
              </el-tag>
            </div>

            <div class="visit-record-no">记录编号：{{ visitRecordNo(item) }}</div>
          </article>
        </template>
        <el-empty v-else description="暂无驻点陪诊 / 上门服务记录" :image-size="80" />
      </div>
    </div>
    <template #footer>
      <div class="dialog-footer-bar">
        <el-pagination
          v-if="recordTotal > DIALOG_PAGE_SIZE"
          small
          background
          layout="total, prev, pager, next"
          :total="recordTotal"
          :current-page="recordPage.page"
          :page-size="recordPage.pageSize"
          :pager-count="5"
          @current-change="onPageChange"
        />
        <el-button class="black-close" @click="dialogVisible = false">关闭</el-button>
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
  background: #fff;
}

.el-dialog.service-record-dialog.visit-record-dialog .el-dialog__title {
  font-size: 14px;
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
  background: #fff;
}

.service-record-dialog.visit-record-dialog .visit-dialog-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.service-record-dialog.visit-record-dialog .dialog-intro {
  margin: 0 0 12px;
  font-size: 12px;
  line-height: 1.6;
  color: #6b7280;
}

.service-record-dialog.visit-record-dialog .dialog-record-card {
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  background: #fff;
  padding: 14px;
}

.service-record-dialog.visit-record-dialog .visit-dialog-card + .visit-dialog-card {
  margin-top: 14px;
}

.service-record-dialog.visit-record-dialog .dialog-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.service-record-dialog.visit-record-dialog .dialog-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.service-record-dialog.visit-record-dialog .dialog-title-icon {
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: #eff6ff;
  color: #2563eb;
  font-size: 18px;
}

.service-record-dialog.visit-record-dialog .visit-icon {
  background: #f5f3ff;
  color: #7c3aed;
}

.service-record-dialog.visit-record-dialog .dialog-title-wrap h4 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}

.service-record-dialog.visit-record-dialog .dialog-title-wrap p {
  margin: 3px 0 0;
  font-size: 12px;
  color: #6b7280;
}

.service-record-dialog.visit-record-dialog .dialog-footer-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}

.service-record-dialog.visit-record-dialog .dialog-footer-bar .el-pagination {
  justify-content: flex-start;
}

.service-record-dialog.visit-record-dialog .visit-notice {
  display: flex;
  align-items: center;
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
}

.service-record-dialog.visit-record-dialog .visit-notice-main h4 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 700;
  color: #92400e;
}

.service-record-dialog.visit-record-dialog .visit-notice-main div {
  font-size: 12px;
  color: #92400e;
}

.service-record-dialog.visit-record-dialog .visit-notice-main p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #78350f;
  word-break: break-all;
}

.service-record-dialog.visit-record-dialog .notice-icon {
  flex: 0 0 auto;
  margin-top: 2px;
  color: #d97706;
  font-size: 18px;
}

.service-record-dialog.visit-record-dialog .visit-scroll {
  max-height: 58vh;
  overflow-y: auto;
  padding-right: 4px;
}

.service-record-dialog.visit-record-dialog .visit-info-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 14px;
}

.service-record-dialog.visit-record-dialog .visit-info-grid > div {
  min-width: 0;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #f9fafb;
  padding: 10px;
}

.service-record-dialog.visit-record-dialog .visit-info-grid span,
.service-record-dialog.visit-record-dialog .visit-feedback-grid span {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  color: #6b7280;
}

.service-record-dialog.visit-record-dialog .visit-info-grid strong,
.service-record-dialog.visit-record-dialog .visit-feedback-grid strong {
  display: block;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.5;
  color: #111827;
  word-break: break-all;
}

.service-record-dialog.visit-record-dialog .visit-section {
  margin-top: 14px;
}

.service-record-dialog.visit-record-dialog .visit-section h5 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 700;
  color: #111827;
}

.service-record-dialog.visit-record-dialog .section-mini-icon {
  color: #2563eb;
}

.service-record-dialog.visit-record-dialog .visit-section p {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: #374151;
  word-break: break-all;
}

.service-record-dialog.visit-record-dialog .checkin-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.service-record-dialog.visit-record-dialog .checkin-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #f9fafb;
  padding: 10px;
}

.service-record-dialog.visit-record-dialog .checkin-icon {
  flex: 0 0 auto;
  margin-top: 2px;
  color: #16a34a;
  font-size: 18px;
}

.service-record-dialog.visit-record-dialog .checkin-row strong,
.service-record-dialog.visit-record-dialog .checkin-row span,
.service-record-dialog.visit-record-dialog .checkin-row p {
  display: block;
}

.service-record-dialog.visit-record-dialog .checkin-row strong {
  font-size: 13px;
  color: #111827;
}

.service-record-dialog.visit-record-dialog .checkin-row span {
  margin: 3px 0;
  font-size: 12px;
  color: #6b7280;
}

.service-record-dialog.visit-record-dialog .checkin-row p {
  margin: 0;
  font-size: 12px;
  color: #9ca3af;
  word-break: break-all;
}

.service-record-dialog.visit-record-dialog .visit-photo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 10px;
}

.service-record-dialog.visit-record-dialog .visit-photo {
  width: 96px;
  height: 72px;
  border-radius: 6px;
  border: 1px solid #e5e7eb;
  background: #f9fafb;
}

.service-record-dialog.visit-record-dialog .visit-feedback-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.service-record-dialog.visit-record-dialog .visit-feedback-grid > div {
  min-width: 0;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background: #fff;
  padding: 10px;
}

.service-record-dialog.visit-record-dialog .visit-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}

.service-record-dialog.visit-record-dialog .visit-record-no {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #f3f4f6;
  font-size: 12px;
  color: #6b7280;
  word-break: break-all;
}

.service-record-dialog.visit-record-dialog .black-close {
  border-color: #111827;
  background: #111827;
  color: #fff;
}

.service-record-dialog.visit-record-dialog .black-close:hover,
.service-record-dialog.visit-record-dialog .black-close:focus {
  border-color: #374151;
  background: #374151;
  color: #fff;
}

.service-record-dialog.visit-record-dialog .sub-empty {
  color: #9ca3af !important;
}

@media (max-width: 768px) {
  .el-dialog.service-record-dialog.visit-record-dialog {
    width: calc(100vw - 24px) !important;
  }

  .service-record-dialog.visit-record-dialog .visit-info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .service-record-dialog.visit-record-dialog .dialog-card-head,
  .service-record-dialog.visit-record-dialog .visit-notice,
  .service-record-dialog.visit-record-dialog .dialog-footer-bar {
    align-items: stretch;
    flex-direction: column;
  }

  .service-record-dialog.visit-record-dialog .visit-info-grid,
  .service-record-dialog.visit-record-dialog .visit-feedback-grid {
    grid-template-columns: 1fr;
  }

  .service-record-dialog.visit-record-dialog .visit-photo {
    width: 100%;
    height: 150px;
  }
}
</style>
