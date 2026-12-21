<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Camera,
  ChatLineSquare,
  Clock,
  FirstAidKit,
  Location,
  Phone,
  Picture,
  User
} from '@element-plus/icons-vue'
import { getPatientsServiceRecordsById } from '../../../api/index.js'
import {
  MISSING_TEXT,
  formatDate,
  formatTime,
  formatDuration,
  formatSecToMinSec,
  isEmptyValue,
  isFieldMissing,
  normalizePhotoList,
  safeParseJson,
  toPage
} from '../../../utils/index.js'
import CallDialog from '../../userManagement/components/callDialog.vue'

const FILTER_OPTIONS = [
  { label: '全部', value: 'ALL' },
  { label: '电话回访', value: 'CALL' },
  { label: '上门服务', value: 'VISIT' },
  { label: '院内陪诊', value: 'ESCORT' }
]

const ESCORT_SERVICE_TYPE_TEXT = {
  HOSPITAL_ESCORT: '院内陪诊',
  FOLLOW_UP_ESCORT: '复诊陪诊',
  EXAM_ESCORT: '检查陪同',
  MEDICATION_PICKUP: '取药陪同'
}

const ESCORT_PERIOD_TEXT = {
  MORNING: '上午',
  AFTERNOON: '下午',
  FULLDAY: '全天'
}

const OTHER_SITUATION_TEXT = {
  NORMAL: '正常',
  EMPTY_NESTER: '空巢老人',
  MOBILITY_IMPAIRED: '行动不便',
  OTHER: '其他'
}

const CALL_STATUS_TEXT = {
  SUCCESS: '已接通',
  SUCCEEDED: '已接通',
  FAILED: '未接通',
  FAIL: '未接通',
  NO_ANSWER: '未接通'
}

const TASK_COMPLETED_TEXT = {
  COMPLETED: '服务完成',
  INCOMPLETE: '服务未完成'
}

const CHECKIN_TYPE_TEXT = {
  ARRIVE: '到达打卡',
  CHECK_IN: '到达打卡',
  FINISH: '完成打卡',
  CHECK_OUT: '完成打卡'
}

const props = defineProps({
  patientId: {
    type: [String, Number],
    default: ''
  },
  patientName: {
    type: String,
    default: ''
  },
  patientNo: {
    type: [String, Number],
    default: ''
  }
})

const activeType = ref('ALL')
const loading = ref(false)
const callList = ref([])
const visitList = ref([])
const escortList = ref([])
const callTotal = ref(0)
const visitTotal = ref(0)
const escortTotal = ref(0)
const viewerVisible = ref(false)
const viewerUrls = ref([])
const viewerIndex = ref(0)
const callWorkflowVisible = ref(false)
const activeCallRecord = ref(null)
let requestSeq = 0

const showCallSection = computed(() => ['ALL', 'CALL'].includes(activeType.value))
const showVisitSection = computed(() => ['ALL', 'VISIT'].includes(activeType.value))
const showEscortSection = computed(() => ['ALL', 'ESCORT'].includes(activeType.value))
const unifiedEmpty = computed(() => {
  if (loading.value) return false
  if (activeType.value === 'CALL') return !callList.value.length
  if (activeType.value === 'VISIT') return !visitList.value.length
  if (activeType.value === 'ESCORT') return !escortList.value.length
  return !callList.value.length && !visitList.value.length && !escortList.value.length
})

const firstDefined = (...values) => values.find((value) => value !== undefined)
const firstPresent = (...values) =>
  values.find((value) => value !== undefined && value !== null && value !== '')
const missingClass = (value) => ({ missing: isFieldMissing(value) })

const fieldText = (value, formatter) => {
  if (isFieldMissing(value)) return MISSING_TEXT
  if (isEmptyValue(value)) return '暂无'
  return formatter ? formatter(value) : String(value)
}

const enumText = (map, value, fallback = '') => {
  if (isFieldMissing(value)) return MISSING_TEXT
  if (isEmptyValue(value)) return '暂无'
  return map[value] || fallback || String(value)
}

const recordId = (item) => {
  const id = item?.id
  return id === undefined || id === null || id === '' ? '' : String(id)
}

const callStatusType = (status) => {
  if (status === 'SUCCESS' || status === 'SUCCEEDED') return 'success'
  if (status === 'FAILED' || status === 'FAIL' || status === 'NO_ANSWER') return 'danger'
  return 'info'
}

const visitStatusType = (status) => {
  if (status === 'COMPLETED') return 'success'
  if (status === 'INCOMPLETE') return 'warning'
  return 'info'
}

const checkinTimeValue = (checkin) => {
  const raw = firstPresent(
    checkin?.capturedAt,
    checkin?.createTime,
    checkin?.checkinTime,
    checkin?.checkedAt,
    checkin?.checkOutAt
  )
  if (raw === undefined) return 0
  if (typeof raw === 'number') return raw
  const time = new Date(String(raw).replace(' ', 'T')).getTime()
  return Number.isFinite(time) ? time : 0
}

const checkinsOf = (item) => {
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
      capturedAt: item.locationCheck.checkedAt || item.locationCheck.checkOutAt,
      photos: item.locationCheck.photos
    })
  }
  return list
}

const latestCheckin = (item) => {
  const checkins = checkinsOf(item)
  if (!checkins.length) return null
  return [...checkins].sort((a, b) => checkinTimeValue(b) - checkinTimeValue(a))[0]
}

const checkinTypeText = (type) => enumText(CHECKIN_TYPE_TEXT, type, '现场打卡')

const visitPhotos = (item) => {
  const checkin = latestCheckin(item)
  return checkin ? normalizePhotoList(checkin.photos || []) : []
}

const visitLocationValue = (item) => {
  const checkin = latestCheckin(item)
  return firstDefined(checkin?.address, item.locationCheck?.address)
}

const visitAreaValue = (item) => {
  return firstDefined(item.serviceAreaName, item.areaName, item.locationCheck?.address)
}

const visitCaregiverValue = (item) =>
  firstDefined(
    item.caregiverName,
    item.operatorName,
    item.caregiverInfo?.name,
    item.caregiver?.name,
    item.booking?.caregiverName
  )

const visitTimeValue = (item) => {
  const checkin = latestCheckin(item)
  return firstDefined(
    checkin?.capturedAt,
    checkin?.createTime,
    item.checkoutAt,
    item.createTime,
    item.booking?.serviceDate
  )
}

const visitContentValue = (item) => firstDefined(item.content, item.remark, item.note)

const escortServiceType = (item) =>
  firstPresent(
    item.serviceTypeText,
    item.booking?.serviceTypeText,
    item.booking?.serviceType,
    item.serviceType
  )

const escortDepartment = (item) =>
  firstPresent(item.booking?.departmentName, item.departmentName)

const escortServiceDate = (item) =>
  firstPresent(item.booking?.serviceDate, item.serviceDate, item.checkoutAt, item.createTime)

const escortPeriod = (item) => {
  const period = firstPresent(item.booking?.period, item.period)
  return period ? enumText(ESCORT_PERIOD_TEXT, period) : ''
}

const escortOtherSituation = (item) => enumText(OTHER_SITUATION_TEXT, item.otherSituation)

const escortFeedback = (item) =>
  firstPresent(item.recoveryDescription, item.specialFeedback, item.content)

const escortRemark = (item) => firstPresent(item.booking?.remark, item.remark)

const escortPhotos = (item) => {
  const originalPhotos = item.photoCheck?.originalPhotos
  if (Array.isArray(originalPhotos) && originalPhotos.length) {
    return normalizePhotoList(originalPhotos)
  }
  const photos = item.photoCheck?.photos
  if (Array.isArray(photos) && photos.length) return normalizePhotoList(photos)
  return normalizePhotoList(item.checkins || [])
}

const checkinTimeText = (checkin) =>
  fieldText(firstPresent(checkin?.capturedAt, checkin?.createTime), formatTime)

const hasLeftTrace = (item) => !!item.leftTrace

const calcServiceDurationMin = (item) => {
  const checkins = checkinsOf(item)
  const arrive = checkins
    .filter((checkin) => ['ARRIVE', 'CHECK_IN'].includes(checkin.type))
    .sort((a, b) => checkinTimeValue(a) - checkinTimeValue(b))[0]
  const finish = checkins
    .filter((checkin) => ['FINISH', 'CHECK_OUT'].includes(checkin.type))
    .sort((a, b) => checkinTimeValue(b) - checkinTimeValue(a))[0]

  if (arrive && finish) {
    return Math.max(0, Math.floor((checkinTimeValue(finish) - checkinTimeValue(arrive)) / 60000))
  }

  const checkedAt = firstPresent(item.locationCheck?.checkedAt)
  const checkOutAt = firstPresent(item.locationCheck?.checkOutAt)
  if (checkedAt && checkOutAt) {
    const start = new Date(String(checkedAt).replace(' ', 'T')).getTime()
    const end = new Date(String(checkOutAt).replace(' ', 'T')).getTime()
    if (Number.isFinite(start) && Number.isFinite(end)) {
      return Math.max(0, Math.floor((end - start) / 60000))
    }
  }
  return firstDefined(item.serviceDurationMin, item.serviceDuration)
}

const callNameValue = (item) => firstDefined(item.csName, item.operatorName, item.staffName)
const callTimeValue = (item) => firstDefined(item.createTime, item.callTime, item.recoveryTime)
const callDurationValue = (item) =>
  firstDefined(item.durationSec, item.callDurationSec, item.duration)
const nextFollowValue = (item) => firstDefined(item.nextFollowDate, item.nextFollowTime)

async function loadRecords() {
  if (!props.patientId) {
    callList.value = []
    visitList.value = []
    escortList.value = []
    callTotal.value = 0
    visitTotal.value = 0
    escortTotal.value = 0
    return
  }

  const id = String(props.patientId)
  const seq = ++requestSeq
  loading.value = true
  try {
    const res = await getPatientsServiceRecordsById(id, {
      type: activeType.value,
      page: 1,
      pageSize: 20
    })
    if (seq !== requestSeq || id !== String(props.patientId)) return

    const callPage = toPage(res?.callRecords)
    const visitPage = toPage(res?.visitRecords)
    const escortPage = toPage(res?.escortRecords)
    callList.value = ['VISIT', 'ESCORT'].includes(activeType.value) ? [] : callPage.list
    visitList.value = ['CALL', 'ESCORT'].includes(activeType.value) ? [] : visitPage.list
    escortList.value = ['CALL', 'VISIT'].includes(activeType.value) ? [] : escortPage.list
    callTotal.value = ['VISIT', 'ESCORT'].includes(activeType.value) ? 0 : callPage.total
    visitTotal.value = ['CALL', 'ESCORT'].includes(activeType.value) ? 0 : visitPage.total
    escortTotal.value = ['CALL', 'VISIT'].includes(activeType.value) ? 0 : escortPage.total
  } catch (err) {
    if (seq === requestSeq && id === String(props.patientId)) {
      callList.value = []
      visitList.value = []
      escortList.value = []
      callTotal.value = 0
      visitTotal.value = 0
      escortTotal.value = 0
      ElMessage.error(err?.message || '服务记录加载失败')
    }
  } finally {
    if (seq === requestSeq && id === String(props.patientId)) {
      loading.value = false
    }
  }
}

function openPhotos(urls) {
  if (!urls.length) return
  viewerUrls.value = urls
  viewerIndex.value = 0
  viewerVisible.value = true
}

const openCallWorkflow = (item) => {
  activeCallRecord.value = item
  callWorkflowVisible.value = true
}

watch(() => props.patientId, () => loadRecords())
watch(activeType, () => loadRecords())
onMounted(loadRecords)
</script>

<template>
  <div class="service-record-panel">
    <div class="record-header">
      <div class="title-wrap">
        <span class="title">服务记录</span>
        <span class="tip">超级管理员可查看全部记录；客服和驻点仅能看到其负责用户的记录。</span>
      </div>
      <el-radio-group v-model="activeType">
        <el-radio-button v-for="opt in FILTER_OPTIONS" :key="opt.value" :label="opt.value">
          {{ opt.label }}
        </el-radio-button>
      </el-radio-group>
    </div>

    <!-- <el-skeleton v-loading="loading" :rows="6" animated /> -->

    <!-- 空状态 -->
    <div v-if="unifiedEmpty" class="empty-wrap">
      <el-empty description="暂无服务记录" :image-size="90" />
    </div>

    <!-- 电话回访列表 -->
    <section v-if="showCallSection && callList.length" class="record-section">
      <div class="section-title">
        <el-icon>
          <Phone />
        </el-icon>
        <span>客服电话回访记录</span>
        <span class="count">（{{ callTotal }} 条）</span>
      </div>
      <div class="record-card-list">
        <div v-for="item in callList" :key="recordId(item)" class="record-card call-card">
          <div class="card-head">
            <div class="head-left">
              <div>
                <el-icon class="icon-phone">
                  <Phone />
                </el-icon>
                <span class="staff-name">{{ callNameValue(item) }}</span>
                <el-tag :type="callStatusType(item.callStatus)" size="small">
                  {{ enumText(CALL_STATUS_TEXT, item.callStatus) }}
                </el-tag>
              </div>
              <div class="font-info">
                <span>{{ formatTime(item.createTime) }}</span>

                <span v-if="callDurationValue(item)">通话 {{ formatSecToMinSec(item.durationSec) }}</span>
              </div>
            </div>
            <div class="head-right">
              <span class="time">{{ fieldText(callTimeValue(item), formatDate) }}</span>

              <el-tag v-if="item.reviewed" size="small" type="info" effect="plain">已回访</el-tag>
            </div>
          </div>
          <div class="card-body">
            <p class="content">{{ fieldText(item.recordRemark) }}</p>
            <div class="flex-start">
              <p v-if="nextFollowValue(item)" class="follow">
                <el-icon>
                  <Clock />
                </el-icon>
                下次跟进：{{ fieldText(nextFollowValue(item)) }}
              </p>
              <p>
                {{ fieldText(item.followUpDemand) }}
              </p>
            </div>
          </div>
          <div class="card-footer flex-between">
            <div class="font-info">问题处理：部分解决 · 再次回访：需要</div>
            <el-button type="primary" plain @click="openCallWorkflow(item)">查看完整工作流</el-button>
          </div>
        </div>
      </div>
    </section>

    <!-- 上门服务列表 -->
    <section v-if="showVisitSection && visitList.length" class="record-section">
      <div class="section-title">
        <el-icon>
          <Location />
        </el-icon>
        <span>驻点上门服务记录</span>
        <span class="count">（{{ visitTotal }} 条）</span>
      </div>
      <div class="record-card-list">
        <div v-for="item in visitList" :key="recordId(item)" class="record-card visit-card">
          <div class="card-head">
            <div class="head-left">
              <div>
                <el-icon class="icon-visit">
                  <Location />
                </el-icon>
                <span class="staff-name">{{ fieldText(visitCaregiverValue(item)) }}</span>
                <el-tag :type="visitStatusType(item.taskCompleted)" size="small">
                  {{ enumText(TASK_COMPLETED_TEXT, item.taskCompleted) }}
                </el-tag>
              </div>
              <div class="font-info">
                <span>{{ formatTime(item.createTime) }}</span>
                <span>{{ item.serviceAreaName }}</span>
                <span v-show="calcServiceDurationMin(item) !== null && calcServiceDurationMin(item) !== undefined">
                  服务 {{ formatDuration(calcServiceDurationMin(item)) }}
                </span>

              </div>
            </div>
            <div class="head-right">
              <span class="time">{{ fieldText(visitTimeValue(item), formatTime) }}</span>
              <span v-if="visitAreaValue(item)" class="area">· {{ fieldText(visitAreaValue(item)) }}</span>

              <el-tag v-if="item.traceComplete" size="small" type="warning" effect="plain">已留痕</el-tag>
            </div>
          </div>
          <div class="card-body">
            <div class="visit-row">
              <div class="checkin-block">
                <div class="checkin-title">打卡记录</div>
                <div v-for="ck in checkinsOf(item)" :key="ck.id ?? ck.capturedAt" class="checkin-item">
                  <span>{{ fieldText(ck.capturedAt, formatTime) }}</span>
                  <span>{{ fieldText(ck.address) }}</span>
                </div>
              </div>
              <div class="photo-block" v-if="visitPhotos(item).length">
                <div class="photo-title">现场拍照</div>
                <div class="photo-action" @click="openPhotos(visitPhotos(item))">
                  {{ visitPhotos(item).length }} 张照片已归档
                  <el-icon>
                    <Picture />
                  </el-icon>
                </div>
              </div>
            </div>
            <p class="content">{{ fieldText(visitContentValue(item)) }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 院内陪诊列表 -->
    <section v-if="showEscortSection && escortList.length" class="record-section">
      <div class="section-title">
        <el-icon>
          <FirstAidKit />
        </el-icon>
        <span>院内陪诊记录</span>
        <span class="count">（{{ escortTotal }} 条）</span>
      </div>
      <div class="record-card-list">
        <div v-for="item in escortList" :key="recordId(item)" class="record-card escort-card">
          <div class="card-head">
            <div class="head-left">
              <div>
                <el-icon class="icon-escort">
                  <FirstAidKit />
                </el-icon>
                <span class="staff-name">{{ fieldText(visitCaregiverValue(item)) }}</span>
                <el-tag :type="visitStatusType(item.taskCompleted)" size="small">
                  {{ enumText(TASK_COMPLETED_TEXT, item.taskCompleted) }}
                </el-tag>
                <el-tag v-if="escortServiceType(item)" type="primary" effect="plain" size="small">
                  {{ enumText(ESCORT_SERVICE_TYPE_TEXT, escortServiceType(item)) }}
                </el-tag>
              </div>
              <div class="font-info">
                <span>{{ formatTime(item.createTime) }}</span>
                <span v-if="escortDepartment(item)">{{ escortDepartment(item) }}</span>
                <span v-if="calcServiceDurationMin(item) !== null && calcServiceDurationMin(item) !== undefined">
                  服务 {{ formatDuration(calcServiceDurationMin(item)) }}
                </span>
              </div>
            </div>
            <div class="head-right">
              <span class="time">{{ fieldText(escortServiceDate(item), formatTime) }}</span>
              <span v-if="escortPeriod(item)" class="area">· {{ escortPeriod(item) }}</span>
              <el-tag v-if="item.traceComplete" size="small" type="warning" effect="plain">已留痕</el-tag>
            </div>
          </div>
          <div class="card-body">
            <div class="escort-info">
              <span>就诊科室：{{ fieldText(escortDepartment(item)) }}</span>
              <span>其他情况：{{ escortOtherSituation(item) }}</span>
              <span v-if="item.booking?.meetingPoint">集合地点：{{ item.booking.meetingPoint }}</span>
            </div>
            <div class="visit-row">
              <div class="checkin-block">
                <div class="checkin-title">打卡记录</div>
                <div v-for="ck in checkinsOf(item)" :key="ck.id ?? ck.capturedAt" class="checkin-item">
                  <span>{{ checkinTimeText(ck) }}</span>
                  <span>{{ fieldText(ck.address) }}</span>
                </div>
              </div>
              <div v-if="escortPhotos(item).length" class="photo-block">
                <div class="photo-title">现场拍照</div>
                <div class="photo-action" @click="openPhotos(escortPhotos(item))">
                  {{ escortPhotos(item).length }} 张照片已归档
                  <el-icon>
                    <Picture />
                  </el-icon>
                </div>
              </div>
            </div>
            <p v-if="escortFeedback(item)" class="content">
              服务反馈：{{ fieldText(escortFeedback(item)) }}
            </p>
            <p v-if="escortRemark(item)" class="follow">预约备注：{{ fieldText(escortRemark(item)) }}</p>
          </div>
        </div>
      </div>
    </section>

    <CallDialog
      v-model:visible="callWorkflowVisible"
      :patient-id="patientId"
      :patient-name="patientName"
      :patient-no="patientNo"
      :record-id="activeCallRecord?.id"
      :initial-record="activeCallRecord"
      :cs-name="activeCallRecord?.csName || activeCallRecord?.operatorName || ''"
    />

    <!-- 图片预览 -->
    <el-image-viewer v-if="viewerVisible" :url-list="viewerUrls" :initial-index="viewerIndex"
      @close="viewerVisible = false" />
  </div>
</template>

<style scoped>
.service-record-panel {
  padding: 16px;
  background: #fff;
  border-radius: 12px;
}

.record-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
  gap: 12px;
}

.title-wrap .title {
  display: block;
  font-size: 15px;
  font-weight: 500;
  color: #333;
  margin-bottom: 5px;
}

.title-wrap .tip {
  font-size: 12px;
  color: #888;
  margin-top: 4px;
}

.record-section {
  margin-bottom: 20px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 15px;
  font-weight: 500;
  color: #333;
  margin-bottom: 10px;
}

.section-title .count {
  color: #999;
  font-weight: normal;
}

.record-card-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.record-card {
  border: 1px solid #eee;
  border-radius: 10px;
  padding: 14px;
  background: #fcfcfc;
}

/* .call-card {
  border-left: 3px solid #409eff;
} */

/* .visit-card {
  border-left: 3px solid #9368e9;
} */

.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  gap: 10px;
  flex-wrap: wrap;
}

.head-left {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  flex-direction: column
}

.head-left>div {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 5px;
}

.icon-phone {
  color: #409eff;
}

.icon-visit {
  color: #9368e9;
  margin-right: 5px;
}

.icon-escort {
  color: #16a34a;
  margin-right: 5px;
}

.staff-name {
  font-weight: 500;
}

.head-right {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #666;
}

.card-body {
  font-size: 14px;
}

.content {
  color: #444;
  line-height: 1.6;
  margin: 6px 0;
}

.follow {
  display: flex;
  align-items: center;
  gap: 4px;
  color: #666;
  font-size: 13px;
  /* margin-top: 4px; */
}

.visit-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.checkin-block,
.photo-block {
  padding: 8px 10px;
  background: #f5f3fb;
  border-radius: 8px;
  min-width: 180px;
  flex: 1;
}

.checkin-title,
.photo-title {
  font-size: 12px;
  color: #7755aa;
  margin-bottom: 4px;
}

.escort-info {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  margin-bottom: 10px;
  color: #555;
  font-size: 13px;
}

.checkin-item {
  font-size: 13px;
  color: #444;
  display: flex;
  gap: 8px;
}

.photo-action {
  font-size: 13px;
  color: #409eff;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
}

.empty-wrap {
  padding: 30px 0;
}

.card-body .flex-start {
  gap: 10px;
  color: #666;
  font-size: 13px;
}
.card-footer{
  padding-top: 10px;
  border-top: 1px solid #eee;
}
</style>
