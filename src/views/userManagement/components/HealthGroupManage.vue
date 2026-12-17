<template>
  <el-drawer
    v-model="drawerVisible"
    class="health-group-drawer"
    direction="rtl"
    size="1080px"
    :close-on-click-modal="false"
    destroy-on-close
    @close="onDrawerClose"
  >
    <template #header>
      <div class="drawer-header">
        <div class="drawer-title">
          <el-icon><Connection /></el-icon>
          <span>健康管理群管理</span>
        </div>
        <p class="drawer-subtitle">
          患者：{{ patientName ? String(patientName) : '-' }}
          <template v-if="patientIdStr">（ID：{{ patientIdStr }}）</template>
        </p>
      </div>
    </template>

    <el-tabs v-model="activeTab" class="health-tabs" v-loading="groupLoading">
      <!-- 群概览 -->
      <el-tab-pane label="群概览" name="overview">
        <div class="tab-pane-inner">
          <div class="overview-grid overview-grid-primary">
            <el-card shadow="never" class="info-card">
              <div class="info-label">
                <el-icon><User /></el-icon>
                <span>用户</span>
              </div>
              <div class="info-main">{{ patientName ? String(patientName) : '-' }}</div>
              <div class="info-sub">
                <el-icon><Phone /></el-icon>
                <span :class="{ missing: isFieldMissing(patientPhone) }">
                  {{ fieldText(patientPhone) }}
                </span>
              </div>
            </el-card>

            <el-card shadow="never" class="info-card">
              <div class="info-label">
                <el-icon><Avatar /></el-icon>
                <span>绑定主诊医生</span>
              </div>
              <div
                class="info-main"
                :class="{ missing: primaryDoctorName === undefined }"
              >
                {{ primaryDoctorName === undefined ? MISSING : primaryDoctorName }}
              </div>
              <div class="info-sub">负责用户主诊与整体治疗方向</div>
            </el-card>

            <el-card shadow="never" class="info-card">
              <div class="info-label">
                <el-icon><UserFilled /></el-icon>
                <span>健康管理医生数量</span>
              </div>
              <div class="info-main">{{ form.doctorIds.length }} 人</div>
              <div class="info-sub">可多位医生共同参与健康管理群 </div>
            </el-card>

            <el-card shadow="never" class="info-card">
              <div class="info-label">
                <el-icon><CircleCheck /></el-icon>
                <span>群基础服务</span>
              </div>
              <div
                class="info-main info-main-sm"
                :class="{ missing: isFieldMissing(baseServiceCsName) }"
              >
                {{ fieldText(baseServiceCsName) }}
              </div>
              <div class="info-sub">
                等级/院区：{{ csLevelOrArea }}
              </div>
            </el-card>
          </div>

          <div class="overview-grid overview-grid-secondary">
            <el-card shadow="never" class="info-card">
              <div class="info-label">健康管理群状态</div>
              <div class="info-status">
                <el-tag :class="statusMeta(groupStatus).cls" effect="light">
                  {{ statusMeta(groupStatus).label }}
                </el-tag>
              </div>
              <div class="info-sub">已启用健康管理服务</div>
              <!-- <div class="info-sub">会话 ID：{{ displayText(groupInfo.conversationId) }}</div> -->
            </el-card>

            <el-card shadow="never" class="info-card">
              <div class="info-label">运动方案</div>
              <div class="info-status">
                <el-tag :class="statusMeta(taskStatusMap.exercise).cls" effect="light">
                  {{ statusMeta(taskStatusMap.exercise).label }}
                </el-tag>
              </div>
              
              <div class="info-sub">{{ statusDesc(taskStatusMap.exercise) }}</div>
            </el-card>

            <el-card shadow="never" class="info-card">
              <div class="info-label">智能客服</div>
              <div class="info-status">
                <el-tag class="tag-enabled" effect="light">已启用</el-tag>
              </div>
              <div class="info-sub">已加入群，可自动回复常见问题</div>
            </el-card>
          </div>
        </div>
      </el-tab-pane>

      <!-- 医生成员 -->
      <el-tab-pane label="医生成员" name="doctors">
        <div class="tab-pane-inner">
          <div class="doctor-layout">
            <el-card shadow="never" class="bound-doctor-card">
              <template #header>
                <div class="card-head">
                  <span class="card-title">
                    已绑定健康管理医生（{{ boundDoctors.length }}）
                  </span>
                </div>
              </template>
              <el-table
                v-loading="doctorLoading"
                :data="boundDoctors"
                size="small"
                border
                empty-text="暂未绑定健康管理医生"
              >
                <el-table-column
                  prop="name"
                  label="姓名"
                  min-width="90"
                  show-overflow-tooltip
                />
                <el-table-column label="编号" min-width="110" show-overflow-tooltip>
                  <template #default="{ row }">
                    <span :class="{ missing: row.id === MISSING }">{{ row.id }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="地区" min-width="90" show-overflow-tooltip>
                  <template #default="{ row }">
                    <span :class="{ missing: row.area === MISSING }">{{ row.area }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="医院" min-width="140" show-overflow-tooltip>
                  <template #default="{ row }">
                    <span :class="{ missing: row.hospital === MISSING }">
                      {{ row.hospital }}
                    </span>
                  </template>
                </el-table-column>
                <el-table-column label="科室" min-width="100" show-overflow-tooltip>
                  <template #default="{ row }">
                    <span :class="{ missing: row.department === MISSING }">
                      {{ row.department }}
                    </span>
                  </template>
                </el-table-column>
                <el-table-column label="职称" min-width="90" show-overflow-tooltip>
                  <template #default="{ row }">
                    <span :class="{ missing: row.title === MISSING }">{{ row.title }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="操作" width="84" fixed="right">
                  <template #default="{ row }">
                    <el-button link type="danger" size="small" @click="removeDoctor(row.id)">
                      <el-icon><Delete /></el-icon>
                      移除
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>
            </el-card>

            <el-card shadow="never" class="doctor-filter-card">
              <template #header>
                <div class="card-head">
                  <span class="card-title">添加健康管理医生</span>
                </div>
              </template>
              <el-form label-position="top" class="doctor-filter-form">
                <el-form-item label="医院">
                  <el-select
                    v-model="doctorFilters.hospitalId"
                    filterable
                    clearable
                    :loading="dictLoading"
                    placeholder="请选择医院"
                    class="full-select"
                    @change="onHospitalChange"
                  >
                    <el-option
                      v-for="item in hospitalOptions"
                      :key="item.id"
                      :label="item.name"
                      :value="item.id"
                    />
                  </el-select>
                </el-form-item>
                <el-form-item label="科室">
                  <el-select
                    v-model="doctorFilters.departmentId"
                    filterable
                    clearable
                    :loading="dictLoading"
                    :disabled="!doctorFilters.hospitalId"
                    placeholder="请选择科室"
                    class="full-select"
                    @change="onDepartmentChange"
                  >
                    <el-option
                      v-for="item in linkedDepartmentOptions"
                      :key="item.id"
                      :label="item.name"
                      :value="item.id"
                    />
                  </el-select>
                </el-form-item>
                <el-form-item label="医生">
                  <el-select
                    v-model="selectedDoctorId"
                    filterable
                    clearable
                    :loading="doctorLoading"
                    :disabled="!doctorFilters.hospitalId || !doctorFilters.departmentId"
                    placeholder="请选择医生"
                    class="full-select"
                  >
                    <el-option
                      v-for="row in linkedDoctorOptions"
                      :key="row.id"
                      :label="row.name"
                      :value="row.id"
                    />
                  </el-select>
                </el-form-item>
                <el-button
                  type="primary"
                  class="full-button"
                  :icon="Plus"
                  @click="addSelectedDoctor"
                >
                  添加到群组
                </el-button>
              </el-form>

              <div class="candidate-head">
                <span>可选医生（{{ filteredDoctorOptions.length }}）</span>
              </div>
              <el-table
                v-loading="doctorLoading"
                :data="pagedDoctorCandidates"
                size="small"
                border
                empty-text="没有符合条件的医生"
              >
                <el-table-column
                  prop="name"
                  label="姓名"
                  min-width="80"
                  show-overflow-tooltip
                />
                <el-table-column
                  prop="hospital"
                  label="医院"
                  min-width="120"
                  show-overflow-tooltip
                />
                <el-table-column
                  prop="department"
                  label="科室"
                  min-width="90"
                  show-overflow-tooltip
                />
                <el-table-column label="操作" width="78">
                  <template #default="{ row }">
                    <el-button
                      link
                      type="primary"
                      size="small"
                      :disabled="isDoctorBound(row.id)"
                      @click="addDoctorById(row.id)"
                    >
                      {{ isDoctorBound(row.id) ? '已添加' : '添加' }}
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>
              <el-pagination
                small
                class="card-pagination"
                layout="prev, pager, next"
                :current-page="doctorPage.page"
                :page-size="doctorPage.pageSize"
                :total="filteredDoctorOptions.length"
                @current-change="onDoctorPageChange"
              />
            </el-card>
          </div>
        </div>
      </el-tab-pane>
      <!-- 群成员 -->
      <el-tab-pane label="群成员" name="members">
        <div class="tab-pane-inner">
          <div v-loading="staffLoading" class="member-stack">
            <el-card shadow="never" class="member-card">
              <template #header>
                <div class="card-head">
                  <span class="card-title">
                    <el-icon><Service /></el-icon>
                    客服协作成员
                  </span>
                  <el-tag size="small" type="info">主客服不可移除，可更换</el-tag>
                </div>
              </template>

              <div class="primary-row">
                <div class="person-avatar">{{ avatarText(primaryCsName) }}</div>
                <div class="person-info">
                  <div class="person-name">
                    {{ primaryCsName }}
                    <el-tag size="small" type="success">主客服</el-tag>
                  </div>
                  <div class="person-id">
                    ID：{{ hasValue(groupInfo.primaryCsId) ? String(groupInfo.primaryCsId) : '-' }}
                  </div>
                </div>
                <el-button :icon="Switch" @click="openReplace('CS')">
                  {{ hasValue(groupInfo.primaryCsId) ? '更换主客服' : '配置主客服' }}
                </el-button>
              </div>

              <el-divider />

              <div class="collab-head">
                协作客服（{{ collaboratorCsRows.length }}）
              </div>
              <el-table
                :data="collaboratorCsRows"
                size="small"
                border
                empty-text="暂无协作客服"
              >
                <el-table-column
                  prop="name"
                  label="姓名"
                  min-width="160"
                  show-overflow-tooltip
                />
                <el-table-column
                  prop="id"
                  label="编号"
                  min-width="180"
                  show-overflow-tooltip
                />
                <el-table-column label="操作" width="96">
                  <template #default="{ row }">
                    <el-button
                      link
                      type="danger"
                      size="small"
                      @click="removeCollaborator('CS', row.id)"
                    >
                      <el-icon><Delete /></el-icon>
                      移除
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>

              <div class="add-line">
                <el-select
                  v-model="staffState.CS.selected"
                  filterable
                  remote
                  clearable
                  :loading="staffState.CS.loading"
                  :remote-method="(keyword) => staffRemoteSearch('CS', keyword)"
                  placeholder="输入姓名搜索协作客服"
                  class="add-select"
                  @visible-change="(visible) => onStaffVisible('CS', visible)"
                >
                  <el-option
                    v-for="item in staffState.CS.list"
                    :key="item.id"
                    :label="item.name"
                    :value="item.id"
                  />
                </el-select>
                <el-button type="primary" :icon="Plus" @click="addCollaborator('CS')">
                  添加协作客服
                </el-button>
              </div>
            </el-card>

            <el-card shadow="never" class="member-card">
              <template #header>
                <div class="card-head">
                  <span class="card-title">
                    <el-icon><Location /></el-icon>
                    驻点/陪诊成员
                  </span>
                  <el-tag size="small" type="info">主驻点不可移除，可更换</el-tag>
                </div>
              </template>

              <div class="primary-row">
                <div class="person-avatar">{{ avatarText(primaryStationName) }}</div>
                <div class="person-info">
                  <div class="person-name">
                    {{ primaryStationName }}
                    <el-tag size="small" type="success">主驻点</el-tag>
                  </div>
                  <div class="person-id">
                    ID：
                    {{
                      hasValue(groupInfo.primaryStationId)
                        ? String(groupInfo.primaryStationId)
                        : '-'
                    }}
                  </div>
                </div>
                <el-button :icon="Switch" @click="openReplace('CAREGIVER')">
                  {{ hasValue(groupInfo.primaryStationId) ? '更换主驻点' : '配置主驻点' }}
                </el-button>
              </div>

              <el-divider />

              <div class="collab-head">
                协作驻点（{{ collaboratorStationRows.length }}）
              </div>
              <el-table
                :data="collaboratorStationRows"
                size="small"
                border
                empty-text="暂无协作驻点"
              >
                <el-table-column
                  prop="name"
                  label="姓名"
                  min-width="160"
                  show-overflow-tooltip
                />
                <el-table-column
                  prop="id"
                  label="编号"
                  min-width="180"
                  show-overflow-tooltip
                />
                <el-table-column label="操作" width="96">
                  <template #default="{ row }">
                    <el-button
                      link
                      type="danger"
                      size="small"
                      @click="removeCollaborator('CAREGIVER', row.id)"
                    >
                      <el-icon><Delete /></el-icon>
                      移除
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>

              <div class="add-line">
                <el-select
                  v-model="staffState.CAREGIVER.selected"
                  filterable
                  remote
                  clearable
                  :loading="staffState.CAREGIVER.loading"
                  :remote-method="(keyword) => staffRemoteSearch('CAREGIVER', keyword)"
                  placeholder="输入姓名搜索协作驻点"
                  class="add-select"
                  @visible-change="(visible) => onStaffVisible('CAREGIVER', visible)"
                >
                  <el-option
                    v-for="item in staffState.CAREGIVER.list"
                    :key="item.id"
                    :label="item.name"
                    :value="item.id"
                  />
                </el-select>
                <el-button
                  type="primary"
                  :icon="Plus"
                  @click="addCollaborator('CAREGIVER')"
                >
                  添加协作驻点
                </el-button>
              </div>
            </el-card>
          </div>
        </div>
      </el-tab-pane>
      <!-- 沟通与提醒 -->
      <el-tab-pane label="沟通与提醒" name="communication">
        <div class="tab-pane-inner">
          <div class="comm-grid">
            <el-card shadow="never" class="comm-card">
              <div class="comm-icon comm-icon-chat">
                <el-icon><ChatRound /></el-icon>
              </div>
              <div class="comm-body">
                <div class="comm-title">
                  群沟通记录
                  <el-badge
                    v-if="unreadCount"
                    :value="unreadCount"
                    class="comm-badge"
                  />
                </div>
                <p class="comm-desc">
                  查看该用户健康管理群中的客服、医生、驻点与用户沟通记录，确认关键问题是否已回复或转交。
                  <span>未读消息：{{ unreadCount }} 条</span>
                </p>
                <el-tooltip
                  :disabled="hasConversation"
                  content="当前未创建群会话，暂无沟通记录"
                  placement="top"
                >
                  <span class="tooltip-span">
                    <el-button
                      type="primary"
                      :disabled="!hasConversation"
                      @click="viewChatRecords"
                    >
                      <el-icon><View /></el-icon>
                      查看记录
                    </el-button>
                  </span>
                </el-tooltip>
              </div>
            </el-card>

            <el-card shadow="never" class="comm-card">
              <div class="comm-icon comm-icon-bell">
                <el-icon><Bell /></el-icon>
              </div>
              <div class="comm-body">
                <div class="comm-title">
                  医生提醒
                  <el-tag size="small" class="tag-pending">待处理@提醒</el-tag>
                </div>
                <p class="comm-desc">
                 医生在健康管理群接收 @医生、@医生群提醒，以及客服给医生的关键问题留言。后台此处可快速定位相关沟通。
                  <!-- <span :class="{ missing: isFieldMissing(pendingRaw) }">
                    待处理数量：{{ isFieldMissing(pendingRaw) ? MISSING : displayText(pendingRaw) }}
                  </span> -->
                </p>
                <!-- <el-tooltip content="医生提醒列表接口未提供" placement="top">
                  <span class="tooltip-span">
                    <el-button disabled>
                      <el-icon><Bell /></el-icon>
                      查看待处理
                    </el-button>
                  </span>
                </el-tooltip> -->
              </div>
            </el-card>
          </div>
        </div>
      </el-tab-pane>
      <!-- 健康任务 -->
      <el-tab-pane label="健康任务" name="tasks">
        <div class="tab-pane-inner">
          <div v-loading="taskLoading" class="task-grid">
            <el-card
              v-for="task in taskCards"
              :key="task.key"
              shadow="never"
              class="task-card"
            >
              <div class="task-icon" :class="task.iconCls">
                <el-icon><component :is="task.icon" /></el-icon>
              </div>
              <div class="task-title">{{ task.title }}</div>
              <div class="sub-title">{{ task.desc }}</div>

              <el-tag :class="statusMeta(task.status).cls" effect="light">
                {{ statusMeta(task.status).label }}
              </el-tag>
              <!-- <p class="task-desc">{{ statusDesc(task.status) }}</p> -->
            </el-card>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <template #footer>
      <div class="drawer-footer">
        <el-button @click="onCancel">取消</el-button>
        <el-button v-can="['patient:assign', 'chat:assign']" type="primary" :loading="saving" @click="onSave">保存配置</el-button>
      </div>
    </template>

    <!-- 主客服 / 主驻点更换弹窗 -->
    <el-dialog
      v-model="replaceVisible"
      :title="replaceDialogTitle"
      width="520px"
      append-to-body
      destroy-on-close
      class="replace-dialog"
    >
      <el-form label-position="top" v-loading="replaceLoading">
        <el-form-item :label="replaceType === 'CS' ? '选择新的主客服' : '选择新的主驻点'">
          <el-select
            v-model="replaceTargetId"
            filterable
            remote
            clearable
            :remote-method="replaceRemoteSearch"
            :loading="replaceOptionLoading"
            placeholder="输入姓名关键字搜索"
            class="full-select"
            @visible-change="onReplaceVisible"
          >
            <el-option
              v-for="item in replaceOptions"
              :key="item.id"
              :label="item.name"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <el-pagination
        small
        layout="prev, pager, next"
        :current-page="replacePage.page"
        :page-size="replacePage.pageSize"
        :total="replacePage.total"
        @current-change="onReplacePageChange"
      />
      <template #footer>
        <el-button @click="replaceVisible = false">取消</el-button>
        <el-button type="primary" :loading="replaceLoading" @click="confirmReplace">
          确定更换
        </el-button>
      </template>
    </el-dialog>
  </el-drawer>
  <ChatHistoryDrawer
    v-model:visible="chatHistoryVisible"
    :record="chatHistoryRecord"
    append-to-body
  />
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Avatar,
  Bell,
  ChatRound,
  CircleCheck,
  Connection,
  Delete,
  Document,
  Histogram,
  Location,
  Phone,
  Plus,
  Service,
  Switch,
  Timer,
  User,
  UserFilled,
  View
} from '@element-plus/icons-vue'
import {
  getDictOptions,
  getPatientsBypatientIdMedicationRemindersById,
  getPatientsExercisePlanById,
  getPatientsExerciseSelfEvalConfigById,
  getPatientsHealthGroupById,
  getPatientsHealthGroupStaffOptionsById,
  updatePatientMatchById,
  updatePatientsHealthGroupById
} from '../../../api/index.js'
import {
  MISSING_TEXT,
  displayText,
  fieldText,
  isFieldMissing,
  toPage
} from '../../../utils/index.js'
import ChatHistoryDrawer from './ChatHistoryDrawer.vue'

const props = defineProps({
  // 外部通过 v-model 控制显隐
  modelValue: { type: Boolean, default: false },
  // 患者 ID（雪花 ID，内部统一转字符串）
  patientId: { type: [String, Number], default: '' },
  // 患者姓名
  patientName: { type: [String, Number], default: '' },
  // 患者列表行数据：phone / doctorName / unreadCount / levelOrArea 等字段从这里带入
  record: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['update:modelValue', 'close', 'saved'])

// 接口未提供字段统一占位文案
const MISSING = MISSING_TEXT
const MAX_ID_COUNT = 50
const STAFF_PAGE_SIZE = 10
const DOCTOR_PAGE_SIZE = 8

const drawerVisible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

const activeTab = ref('overview')
const patientIdStr = computed(() => (hasValue(props.patientId) ? String(props.patientId) : ''))
const patientNameStr = computed(() => (hasValue(props.patientName) ? String(props.patientName) : ''))

// 群组信息（接口原始返回）
const groupInfo = ref({})
// 待保存的协作名单：仅三个数组参与 PUT
const form = reactive({
  doctorIds: [],
  collaboratorCsIds: [],
  collaboratorStationIds: []
})

// 各请求独立 loading
const groupLoading = ref(false)
const doctorLoading = ref(false)
const staffLoading = computed(() =>
  Object.values(staffState).some((state) => state.loading)
)
const replaceLoading = ref(false)
const replaceOptionLoading = ref(false)
const taskLoading = ref(false)
const saving = ref(false)

// 医生候选与筛选
const doctorOptions = ref([])
const doctorNameMap = ref({})
const selectedDoctorId = ref('')
// 三级联动筛选：医院 ID → 科室 ID（随医院联动）→ 医生（随医院/科室联动）
const doctorFilters = reactive({
  hospitalId: '',
  departmentId: '',
  doctorId: ''
})
const doctorPage = reactive({ page: 1, pageSize: DOCTOR_PAGE_SIZE })

// 医院 / 科室字典（左侧表格 ID 转中文也用这两个 map）
const dictLoading = ref(false)
const hospitalOptions = ref([])
const departmentOptions = ref([])
const areaOptions = ref([])
const hospitalNameMap = computed(() => {
  const map = {}
  hospitalOptions.value.forEach((item) => {
    map[String(item.id)] = item.name
  })
  return map
})
const departmentNameMap = computed(() => {
  const map = {}
  departmentOptions.value.forEach((item) => {
    map[String(item.id)] = item.name
  })
  return map
})
const areaNameMap = computed(() => {
  const map = {}
  areaOptions.value.forEach((item) => {
    map[String(item.id)] = item.name
  })
  return map
})
// 科室下拉随所选医院联动
const linkedDepartmentOptions = computed(() => {
  if (!doctorFilters.hospitalId) return departmentOptions.value
  return departmentOptions.value.filter(
    (item) => String(item.hospitalId) === String(doctorFilters.hospitalId)
  )
})

// 人员下拉（客服 CS / 驻点 CAREGIVER），分页 + 关键字远程搜索
const createStaffState = () => ({
  list: [],
  total: 0,
  page: 1,
  pageSize: STAFF_PAGE_SIZE,
  keyword: '',
  loading: false,
  selected: ''
})
const staffState = reactive({
  CS: createStaffState(),
  CAREGIVER: createStaffState()
})
const staffNameMap = reactive({ CS: {}, CAREGIVER: {} })

// 主客服 / 主驻点更换弹窗
const replaceVisible = ref(false)
const replaceType = ref('CS')
const replaceTargetId = ref('')
const replaceOptions = ref([])
const replacePage = reactive({ page: 1, pageSize: STAFF_PAGE_SIZE, total: 0 })
const replaceKeyword = ref('')

// 健康任务原始数据与状态：exercise 运动方案 / selfEval 自评配置 / medication 用药提醒
const taskRaw = reactive({ exercise: null, selfEval: null, medication: null })
const taskError = reactive({ exercise: false, selfEval: false, medication: false })
const taskStatusMap = reactive({
  exercise: 'missing',
  selfEval: 'missing',
  medication: 'missing'
})

// 沟通与提醒：未读数 / 待处理数接口未提供，保留原始字段占位
const unreadRaw = ref(undefined)
const pendingRaw = ref(undefined)

const hasValue = (value) => value !== undefined && value !== null && value !== ''

/* --------------------------- 行数据带入（record） --------------------------- */

// 手机号：优先取行数据，群组接口不返回该字段
const patientPhone = computed(() => {
  const fromRecord = props.record?.phone ?? props.record?.mobile
  return fromRecord !== undefined ? fromRecord : groupInfo.value.phone
})

// 绑定主诊医生姓名：优先行数据 doctorName，其次群组接口，最后医生选项 map
const primaryDoctorText = computed(() => {
  const fromRecord =
    props.record?.doctorName ??
    props.record?.primaryDoctorName ??
    groupInfo.value.primaryDoctorName
  if (hasValue(fromRecord)) return String(fromRecord)
  const id = groupInfo.value.primaryDoctorId
  if (id === undefined) return undefined
  if (!hasValue(id)) return '-'
  return doctorNameMap.value[String(id)] || `医生 ${String(id)}`
})

// 群基础服务（客服）：行数据客服姓名
const baseServiceCsName = computed(() => {
  return (
    props.record?.matchedCsName ??
    props.record?.csName ??
    props.record?.serviceCsName
  )
})

// 客服等级或院区：由患者行数据 levelOrArea 带入，字段未返回时走统一占位
const csLevelOrArea = computed(() =>
  hasValue(props.record?.matchedStationArea) ? String(props.record.matchedStationArea) : '暂无'
)

// 未读消息数：行数据带入，无则 0
const unreadCountText = computed(() => {
  const value = props.record?.unreadCount ?? unreadRaw.value
  return hasValue(value) ? Number(value) || 0 : 0
})

// 数组统一转字符串、去空、去重（雪花 ID 一律字符串）
function toStringArray(value) {
  if (!Array.isArray(value)) return []
  const result = []
  value.forEach((item) => {
    if (!hasValue(item)) return
    const text = String(item)
    if (!result.includes(text)) result.push(text)
  })
  return result
}

// 姓名取首字做头像兜底
function avatarText(name) {
  if (!hasValue(name)) return '?'
  return String(name).trim().slice(0, 1).toUpperCase()
}

// 依据 ID 解析人员姓名，找不到时回退为「人员 {id}」
function resolvePersonName(id, map, fallbackPrefix) {
  if (!hasValue(id)) return '-'
  const key = String(id)
  if (map[key]) return map[key]
  return `${fallbackPrefix} ${key}`
}

// 错误统一 ElMessage 提示
function reportError(error, fallback) {
  const message = error && error.message ? error.message : fallback
  ElMessage.error(message || fallback || '请求失败，请稍后重试')
}

function firstValue(...values) {
  return values.find((value) => hasValue(value))
}

// 从候选字段里取第一个有效值；字段全部不存在返回 MISSING，存在但为空走 fieldText
function pickField(source, keys) {
  for (const key of keys) {
    if (source[key] !== undefined) return fieldText(source[key])
  }
  return MISSING
}

/* -------------------------------- 状态标签 -------------------------------- */

const STATUS_META = {
  unconfigured: { label: '未配置', cls: 'tag-unconfigured' },
  pending: { label: '待查看', cls: 'tag-pending' },
  enabled: { label: '已启用', cls: 'tag-enabled' },
  missing: { label: MISSING_TEXT, cls: 'tag-missing' }
}

function statusMeta(status) {
  return STATUS_META[status] || STATUS_META.missing
}

function statusDesc(status) {
  if (status === 'unconfigured') return '暂未配置，配置后自动生效'
  if (status === 'pending') return '存在待查看的新内容，请及时确认'
  if (status === 'enabled') return '已配置'
  return MISSING
}

// 群状态：无会话未配置；有会话但主成员不完整待查看；全部齐备已启用
const groupStatus = computed(() => {
  if (!hasValue(groupInfo.value.conversationId)) return 'unconfigured'
  const ready =
    hasValue(groupInfo.value.primaryCsId) &&
    hasValue(groupInfo.value.primaryStationId) &&
    form.doctorIds.length > 0
  return ready ? 'enabled' : 'pending'
})

/* -------------------------------- 医生成员 -------------------------------- */

// 医院 ID / 科室 ID 转中文名；字典未命中时回退为「接口未提供」，避免直接展示雪花 ID
function resolveHospitalName(id) {
  if (!hasValue(id)) return '-'
  return hospitalNameMap.value[String(id)] || MISSING
}

function resolveDepartmentName(id) {
  if (!hasValue(id)) return '-'
  return departmentNameMap.value[String(id)] || MISSING
}

function resolveAreaName(id) {
  if (!hasValue(id)) return '-'
  return areaNameMap.value[String(id)] || MISSING
}

// 医生原始字段归一化：保留 hospitalId / departmentId，展示名通过字典 map 解析
function normalizeDoctor(raw) {
  const source = raw || {}
  const id = hasValue(source.id) ? String(source.id) : ''
  const hospitalId = hasValue(source.hospitalId) ? String(source.hospitalId) : ''
  const departmentId = hasValue(source.departmentId) ? String(source.departmentId) : ''
  const areaId = hasValue(source.areaId) ? String(source.areaId) : ''
  return {
    id,
    name: firstValue(source.name, source.doctorName, source.userName) || (id ? `医生 ${id}` : MISSING),
    no: pickField(source, ['doctorNo', 'code', 'employeeNo']),
    areaId,
    area: firstValue(source.areaName, source.regionName, source.area) || resolveAreaName(areaId),
    hospitalId,
    departmentId,
    hospital: firstValue(source.hospitalName) || resolveHospitalName(hospitalId),
    department: firstValue(source.departmentName) || resolveDepartmentName(departmentId),
    title: pickField(source, ['title', 'titleName'])
  }
}

// 三级联动：医院 + 科室 ID 过滤；医生下拉单独由 linkedDoctorOptions 驱动
const filteredDoctorOptions = computed(() => {
  return doctorOptions.value.filter((row) => {
    if (doctorFilters.hospitalId && row.hospitalId !== String(doctorFilters.hospitalId)) {
      return false
    }
    if (
      doctorFilters.departmentId &&
      row.departmentId !== String(doctorFilters.departmentId)
    ) {
      return false
    }
    return true
  })
})

// 医生下拉：在医院/科室筛选基础上，排除已绑定医生
const linkedDoctorOptions = computed(() =>
  filteredDoctorOptions.value.filter((row) => !isDoctorBound(row.id))
)

const pagedDoctorCandidates = computed(() => {
  const start = (doctorPage.page - 1) * doctorPage.pageSize
  return filteredDoctorOptions.value.slice(start, start + doctorPage.pageSize)
})

const boundDoctors = computed(() =>
  form.doctorIds.map((id) => {
    const matched = doctorOptions.value.find((row) => row.id === id)
    if (matched) return matched
    return {
      id,
      name: `医生 ${id}`,
      no: MISSING,
      area: MISSING,
      hospital: MISSING,
      department: MISSING,
      title: MISSING
    }
  })
)

// 模板沿用 primaryDoctorName 命名，统一走行数据 + 群组 + 医生选项的派生结果
const primaryDoctorName = computed(() => primaryDoctorText.value)

function resetDoctorPage() {
  doctorPage.page = 1
}

function onDoctorPageChange(page) {
  doctorPage.page = page
}

// 医院变更：清空联动的科室与医生，回到第一页
function onHospitalChange() {
  doctorFilters.departmentId = ''
  doctorFilters.doctorId = ''
  selectedDoctorId.value = ''
  resetDoctorPage()
}

// 科室变更：清空已选医生
function onDepartmentChange() {
  doctorFilters.doctorId = ''
  selectedDoctorId.value = ''
  resetDoctorPage()
}

function isDoctorBound(id) {
  return form.doctorIds.includes(String(id))
}

function addDoctorById(id) {
  const doctorId = String(id)
  if (!doctorId) return
  if (form.doctorIds.includes(doctorId)) {
    ElMessage.warning('该医生已在群组中')
    return
  }
  form.doctorIds.push(doctorId)
}

function addSelectedDoctor() {
  if (!selectedDoctorId.value) {
    ElMessage.warning('请先选择医生')
    return
  }
  addDoctorById(selectedDoctorId.value)
  selectedDoctorId.value = ''
}

function removeDoctor(id) {
  const doctorId = String(id)
  form.doctorIds = form.doctorIds.filter((item) => item !== doctorId)
}

// 医院 / 科室字典：使用级联下拉包，左侧表格与右侧筛选共用同一份中文名映射
async function loadDictOptions() {
  dictLoading.value = true
  doctorLoading.value = true
  try {
    const result = await getDictOptions()
    hospitalOptions.value = (result?.hospitals || [])
      .map((item) => ({ ...item, id: String(item.id) }))
      .filter((item) => hasValue(item.id))
    areaOptions.value = (result?.areas || [])
      .map((item) => ({ ...item, id: String(item.id) }))
      .filter((item) => hasValue(item.id))
    departmentOptions.value = (result?.departments || [])
      .map((item) => ({
        ...item,
        id: String(item.id),
        hospitalId: hasValue(item.hospitalId) ? String(item.hospitalId) : ''
      }))
      .filter((item) => hasValue(item.id))
    doctorOptions.value = (result?.doctors || [])
      .map(normalizeDoctor)
      .filter((item) => hasValue(item.id))
    doctorOptions.value.forEach((row) => {
      doctorNameMap.value[row.id] = row.name
    })
  } catch (error) {
    reportError(error, '获取医院科室字典失败')
    hospitalOptions.value = []
    areaOptions.value = []
    departmentOptions.value = []
    doctorOptions.value = []
  } finally {
    dictLoading.value = false
    doctorLoading.value = false
  }
}

/* -------------------------------- 群成员 ---------------------------------- */

const ROLE_META = {
  CS: { fallback: '客服' },
  CAREGIVER: { fallback: '驻点' }
}

function normalizeStaff(raw) {
  const source = raw || {}
  const id = hasValue(source.id) ? String(source.id) : ''
  const name = firstValue(source.name, source.staffName, source.userName) || (id ? `人员 ${id}` : MISSING)
  return { id, name }
}

function rememberStaff(role, list) {
  list.forEach((item) => {
    if (hasValue(item.id) && hasValue(item.name)) {
      staffNameMap[role][String(item.id)] = item.name
    }
  })
}

// 拉取协作人员下拉（staff-options 接口，分页 + 关键字）
async function fetchStaffOptions(role, options = {}) {
  const state = staffState[role]
  state.loading = true
  try {
    const res = await getPatientsHealthGroupStaffOptionsById(patientIdStr.value, {
      id: patientIdStr.value,
      role,
      keyword: options.keyword ?? state.keyword,
      page: options.page ?? state.page,
      pageSize: state.pageSize
    })
    const page = toPage(res)
    const list = page.list.map(normalizeStaff).filter((item) => hasValue(item.id))
    state.list = list
    state.total = page.total || list.length
    state.page = options.page ?? state.page
    state.keyword = options.keyword ?? state.keyword
    rememberStaff(role, list)
    return list
  } catch (error) {
    reportError(error, '获取人员选项失败')
    state.list = []
    state.total = 0
    return []
  } finally {
    state.loading = false
  }
}

// 协作人员下拉：首次展开加载，远程关键字搜索
function onStaffVisible(role, visible) {
  if (!visible) return
  const state = staffState[role]
  if (!state.list.length) fetchStaffOptions(role, { page: 1, keyword: '' })
}

function staffRemoteSearch(role, keyword) {
  fetchStaffOptions(role, { page: 1, keyword: keyword || '' })
}

const primaryCsName = computed(() => {
  if (!hasValue(groupInfo.value.primaryCsId)) return '-'
  const id = String(groupInfo.value.primaryCsId)
  return (
    staffNameMap.CS[id] ||
    props.record?.matchedCsName ||
    props.record?.csName ||
    props.record?.serviceCsName ||
    `客服 ${id}`
  )
})
const primaryStationName = computed(() => {
    if (!hasValue(groupInfo.value.primaryStationId)) return '-'
    const id = String(groupInfo.value.primaryStationId)
    return (
      staffNameMap.CAREGIVER[id] ||
      props.record?.matchedCaregiverName ||
      props.record?.stationName ||
      props.record?.matchedStationName ||
      `驻点 ${id}`
    )
})

function buildCollaboratorRows(ids, role) {
  return toStringArray(ids).map((id) => ({
    id,
    name: staffNameMap[role][id] || `${ROLE_META[role].fallback} ${id}`
  }))
}

const collaboratorCsRows = computed(() =>
  buildCollaboratorRows(form.collaboratorCsIds, 'CS')
)
const collaboratorStationRows = computed(() =>
  buildCollaboratorRows(form.collaboratorStationIds, 'CAREGIVER')
)

function addCollaborator(role) {
  const state = staffState[role]
  const field = role === 'CS' ? 'collaboratorCsIds' : 'collaboratorStationIds'
  const primaryId =
    role === 'CS' ? groupInfo.value.primaryCsId : groupInfo.value.primaryStationId
  if (!hasValue(state.selected)) {
    ElMessage.warning('请先选择人员')
    return
  }
  const id = String(state.selected)
  if (hasValue(primaryId) && id === String(primaryId)) {
    ElMessage.warning('主成员不能重复添加为协作成员')
    return
  }
  if (form[field].includes(id)) {
    ElMessage.warning('该人员已在协作名单中')
    return
  }
  form[field].push(id)
  state.selected = ''
}

function removeCollaborator(role, id) {
  const field = role === 'CS' ? 'collaboratorCsIds' : 'collaboratorStationIds'
  const target = String(id)
  form[field] = form[field].filter((item) => String(item) !== target)
}

/* ----------------------------- 主成员更换弹窗 ----------------------------- */

const replaceDialogTitle = computed(() =>
  replaceType.value === 'CS' ? '更换主客服' : '更换主驻点'
)

function openReplace(role) {
  replaceType.value = role
  replaceTargetId.value = ''
  replaceKeyword.value = ''
  replacePage.page = 1
  replacePage.total = 0
  replaceOptions.value = []
  replaceVisible.value = true
  loadReplaceOptions(true)
}

async function loadReplaceOptions(resetPage = false) {
  if (!patientIdStr.value) return
  if (resetPage) replacePage.page = 1
  replaceOptionLoading.value = true
  replaceLoading.value = true
  try {
    const res = await getPatientsHealthGroupStaffOptionsById(patientIdStr.value, {
      id: patientIdStr.value,
      role: replaceType.value,
      keyword: replaceKeyword.value,
      page: replacePage.page,
      pageSize: replacePage.pageSize
    })
    const page = toPage(res)
    replaceOptions.value = page.list
      .map(normalizeStaff)
      .filter((item) => hasValue(item.id))
    replacePage.total = page.total || replaceOptions.value.length
    rememberStaff(replaceType.value, replaceOptions.value)
  } catch (error) {
    reportError(error, '获取候选人员失败')
    replaceOptions.value = []
    replacePage.total = 0
  } finally {
    replaceOptionLoading.value = false
    replaceLoading.value = false
  }
}

function replaceRemoteSearch(keyword) {
  replaceKeyword.value = keyword || ''
  loadReplaceOptions(true)
}

function onReplaceVisible(visible) {
  if (visible && !replaceOptions.value.length) loadReplaceOptions(true)
}

function onReplacePageChange(page) {
  replacePage.page = page
  loadReplaceOptions(false)
}

// 更换主成员：立即调用匹配接口，成功后重新拉取群组信息
async function confirmReplace() {
  if (!hasValue(replaceTargetId.value)) {
    ElMessage.warning('请选择要更换的人员')
    return
  }
  const targetId = String(replaceTargetId.value)
  const params =
    replaceType.value === 'CS' ? { csId: targetId } : { stationId: targetId }
  replaceLoading.value = true
  try {
    await updatePatientMatchById(patientIdStr.value, params)
    ElMessage.success('更换成功')
    replaceVisible.value = false
    await loadHealthGroup(true)
  } catch (error) {
    reportError(error, '更换主成员失败')
  } finally {
    replaceLoading.value = false
  }
}

/* -------------------------------- 群组加载 -------------------------------- */

function applyGroupData(data) {
  const source = data || {}
  groupInfo.value = source
  form.doctorIds = toStringArray(source.doctorIds)
  form.collaboratorCsIds = toStringArray(source.collaboratorCsIds)
  form.collaboratorStationIds = toStringArray(source.collaboratorStationIds)
  // 主成员姓名回填：候选字典里的姓名优先，避免用兜底名称覆盖真实姓名
  if (hasValue(source.primaryCsId)) {
    const csId = String(source.primaryCsId)
    staffNameMap.CS[csId] =
      staffNameMap.CS[csId] ||
      props.record?.matchedCsName ||
      props.record?.csName ||
      props.record?.serviceCsName ||
      `客服 ${csId}`
  }
  if (hasValue(source.primaryStationId)) {
    const stationId = String(source.primaryStationId)
    staffNameMap.CAREGIVER[stationId] =
      staffNameMap.CAREGIVER[stationId] ||
      props.record?.matchedCaregiverName ||
      props.record?.stationName ||
      props.record?.matchedStationName ||
      `驻点 ${stationId}`
  }
}

async function loadHealthGroup(silent = false) {
  if (!patientIdStr.value) return
  if (!silent) groupLoading.value = true
  try {
    const data = await getPatientsHealthGroupById(patientIdStr.value)
    applyGroupData(data)
  } catch (error) {
    reportError(error, '获取健康群组信息失败')
  } finally {
    if (!silent) groupLoading.value = false
  }
}

/* -------------------------------- 健康任务 -------------------------------- */

// 空数据判定：空对象 / 空数组 / 空字符串都视为未配置
function isEmptyPayload(data) {
  if (data === null || data === undefined || data === '') return true
  if (Array.isArray(data)) return data.length === 0
  if (typeof data === 'object') return Object.keys(data).length === 0
  return false
}

// 待查看字段：显式的待处理 / 未读 / 待查看标记
function hasPendingFlag(data) {
  if (!data || typeof data !== 'object') return false
  const flagKeys = [
    'status',
    'state',
    'readStatus',
    'viewStatus',
    'pendingView',
    'unread',
    'unreadCount',
    'pendingCount',
    'waitView'
  ]
  const pendingValues = ['PENDING', 'WAIT_VIEW', 'WAITING', 'UNREAD', 'pending', 'waitView']
  return flagKeys.some((key) => {
    const value = data[key]
    if (!hasValue(value)) return false
    if (typeof value === 'boolean') return value && key.toLowerCase().includes('unread')
    return pendingValues.includes(String(value).toUpperCase())
  })
}

function resolveTaskStatus(data, failed) {
  if (failed) return 'missing'
  if (isEmptyPayload(data)) return 'unconfigured'
  if (hasPendingFlag(data)) return 'pending'
  return 'enabled'
}

async function loadTasks() {
  if (!patientIdStr.value) return
  taskLoading.value = true
  const id = patientIdStr.value
  const results = await Promise.allSettled([
    getPatientsExercisePlanById(id),
    getPatientsExerciseSelfEvalConfigById(id),
    getPatientsBypatientIdMedicationRemindersById(id)
  ])
  const entries = [
    ['exercise', results[0]],
    ['selfEval', results[1]],
    ['medication', results[2]]
  ]
  entries.forEach(([key, result]) => {
    if (result.status === 'fulfilled') {
      taskRaw[key] = result.value
      taskError[key] = false
    } else {
      taskRaw[key] = null
      taskError[key] = true
    }
    taskStatusMap[key] = resolveTaskStatus(taskRaw[key], taskError[key])
  })
  taskLoading.value = false
}

const taskCards = computed(() => [
  {
    key: 'exercise',
    title: '运动方案',
    desc:'未配置时，用户列表和运动分析入口需要出现提醒。',
    icon: Histogram,
    iconCls: 'task-icon-exercise',
    status: taskStatusMap.exercise
  },
  {
    key: 'selfEval',
    title: '自评配置',
     desc:'可在用户详情“运动分析-自评配置”中继续完善。',
    icon: Document,
    iconCls: 'task-icon-eval',
    status: taskStatusMap.selfEval
  },
  {
    key: 'medication',
    title: '用药提醒',
     desc:'用户在小程序端可自行确认服药，PC 端也可协助维护提醒。',
    icon: Timer,
    iconCls: 'task-icon-medication',
    status: taskStatusMap.medication
  }
])

/* -------------------------------- 沟通记录 -------------------------------- */

const hasConversation = computed(() => hasValue(groupInfo.value.conversationId))
// 未读消息角标：优先取患者行 unreadCount
const unreadCount = computed(() => unreadCountText.value)
const chatHistoryVisible = ref(false)
const chatHistoryRecord = ref({})

async function viewChatRecords() {
  if (!hasConversation.value) return
  chatHistoryRecord.value = {
    ...props.record,
    id: patientIdStr.value,
    name: patientNameStr.value || props.record?.name,
    conversationId: groupInfo.value.conversationId
  }
  drawerVisible.value = false
  await nextTick()
  chatHistoryVisible.value = true
}

/* -------------------------------- 保存与关闭 ------------------------------- */

function validateBeforeSave() {
  const fields = [
    ['doctorIds', '健康管理医生'],
    ['collaboratorCsIds', '协作客服'],
    ['collaboratorStationIds', '协作驻点']
  ]
  for (const [field, label] of fields) {
    if (toStringArray(form[field]).length > MAX_ID_COUNT) {
      ElMessage.warning(`${label}数量不能超过 ${MAX_ID_COUNT} 人`)
      return false
    }
  }
  return true
}

async function onSave() {
  if (!patientIdStr.value) {
    ElMessage.warning('缺少患者信息，无法保存')
    return
  }
  if (!validateBeforeSave()) return
  const payload = {
    doctorIds: toStringArray(form.doctorIds),
    collaboratorCsIds: toStringArray(form.collaboratorCsIds),
    collaboratorStationIds: toStringArray(form.collaboratorStationIds)
  }
  saving.value = true
  try {
    await updatePatientsHealthGroupById(patientIdStr.value, payload)
    ElMessage.success('保存成功')
    emit('saved', payload)
    drawerVisible.value = false
  } catch (error) {
    reportError(error, '保存群组配置失败')
  } finally {
    saving.value = false
  }
}

function resetState() {
  activeTab.value = 'overview'
  groupInfo.value = {}
  form.doctorIds = []
  form.collaboratorCsIds = []
  form.collaboratorStationIds = []
  doctorOptions.value = []
  selectedDoctorId.value = ''
  doctorFilters.hospitalId = ''
  doctorFilters.departmentId = ''
  doctorFilters.doctorId = ''
  doctorPage.page = 1
  unreadRaw.value = undefined
  pendingRaw.value = undefined
  Object.keys(taskStatusMap).forEach((key) => {
    taskStatusMap[key] = 'missing'
    taskRaw[key] = null
    taskError[key] = false
  })
  Object.keys(staffState).forEach((role) => {
    const state = staffState[role]
    state.list = []
    state.total = 0
    state.page = 1
    state.keyword = ''
    state.selected = ''
  })
  replaceVisible.value = false
  replaceOptions.value = []
}

function onCancel() {
  drawerVisible.value = false
}

function onDrawerClose() {
  emit('close')
}

async function initDrawer() {
  resetState()
  // 群组信息优先加载，其余并行，互不阻塞
  await Promise.all([
    loadDictOptions(),
    loadHealthGroup(),
    fetchStaffOptions('CS', { page: 1, keyword: '' }),
    fetchStaffOptions('CAREGIVER', { page: 1, keyword: '' }),
    loadTasks()
  ])
}

watch(
  () => props.modelValue,
  (visible) => {
    if (visible && patientIdStr.value) {
      initDrawer()
    }
  }
)

watch(
  () => props.patientId,
  (id) => {
    if (props.modelValue && hasValue(id)) initDrawer()
  }
)
</script>


<style scoped>
/* ------------------------------ 抽屉容器穿透 ------------------------------ */
:global(.health-group-drawer.el-drawer) {
  background: #f5f7fa;
  display: flex;
  flex-direction: column;
}

:global(.health-group-drawer .el-drawer__header) {
  margin-bottom: 0;
  padding: 18px 24px 14px;
  border-bottom: 1px solid #ebeef5;
  align-items: flex-start;
}

:global(.health-group-drawer .el-drawer__body) {
  flex: 1;
  overflow: hidden;
  padding: 0;
  display: flex;
  flex-direction: column;
}

:global(.health-group-drawer .el-drawer__footer) {
  border-top: 1px solid #ebeef5;
  padding: 12px 24px;
  background: #fff;
}

.drawer-header {
  width: 100%;
}

.drawer-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 700;
  color: #1f2937;
}

.drawer-title .el-icon {
  color: #0f9d76;
  font-size: 20px;
}

.drawer-subtitle {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: #6b7280;
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

/* -------------------------------- 页签 ----------------------------------- */
.health-tabs {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

:global(.health-group-drawer .health-tabs .el-tabs__header) {
  margin: 0;
  padding: 0 24px;
  background: #fff;
}

:global(.health-group-drawer .health-tabs .el-tabs__content) {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

:global(.health-group-drawer .health-tabs .el-tab-pane) {
  height: 100%;
}

.tab-pane-inner {
  padding: 18px 24px 24px;
}

/* ------------------------------ 群概览卡片 -------------------------------- */
.overview-grid {
  display: grid;
  gap: 14px;
}

.overview-grid-primary {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.overview-grid-secondary {
  margin-top: 14px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.info-card {
  border-radius: 8px;
  border-color: #e5e7eb;
}

:global(.health-group-drawer .info-card .el-card__body) {
  padding: 16px;
}

.info-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #6b7280;
}

.info-label .el-icon {
  color: #0f9d76;
}

.info-main {
  margin-top: 10px;
  font-size: 18px;
  font-weight: 700;
  color: #111827;
  word-break: break-all;
}

.info-status {
  margin-top: 10px;
}

.info-sub {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #9ca3af;
  word-break: break-all;
}

.missing {
  color: #dc2626;
}

/* 状态标签：红未配置 / 黄待查看 / 深色已启用 / 灰接口未提供 */
.tag-unconfigured {
  background: #fef2f2 !important;
  border-color: #fecaca !important;
  color: #dc2626 !important;
}

.tag-pending {
  background: #fffbeb !important;
  border-color: #fde68a !important;
  color: #b45309 !important;
}

/* .tag-enabled {
  background: #1f2937 !important;
  border-color: #1f2937 !important;
  color: #fff !important;
} */

.tag-missing {
  background: #f3f4f6 !important;
  border-color: #e5e7eb !important;
  color: #6b7280 !important;
}

/* ------------------------------ 医生成员 ---------------------------------- */
.doctor-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(320px, 1fr);
  gap: 14px;
  align-items: start;
}

.bound-doctor-card,
.doctor-filter-card,
.member-card {
  border-radius: 8px;
  border-color: #e5e7eb;
}

:global(.health-group-drawer .bound-doctor-card .el-card__body),
:global(.health-group-drawer .doctor-filter-card .el-card__body),
:global(.health-group-drawer .member-card .el-card__body) {
  padding: 14px 16px 16px;
}

:global(.health-group-drawer .el-card__header) {
  padding: 12px 16px;
  border-bottom: 1px solid #f0f1f4;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.card-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 700;
  color: #1f2937;
}

.card-title .el-icon {
  color: #0f9d76;
}

.doctor-filter-form {
  margin-bottom: 4px;
}

:global(.health-group-drawer .doctor-filter-form .el-form-item) {
  margin-bottom: 12px;
}

.full-select {
  width: 100%;
}

.full-button {
  width: 100%;
}

.candidate-head {
  margin: 6px 0 10px;
  font-size: 13px;
  font-weight: 600;
  color: #374151;
}

.card-pagination {
  margin-top: 12px;
  justify-content: flex-end;
}

/* ------------------------------ 群成员 ------------------------------------ */
.member-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.primary-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
  background: #f8fafc;
  border: 1px solid #edf0f5;
  border-radius: 8px;
}

.person-avatar {
  flex: 0 0 auto;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #e6f6f0;
  color: #0f9d76;
  font-size: 16px;
  font-weight: 700;
}

.person-info {
  flex: 1;
  min-width: 0;
}

.person-name {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}

.person-id {
  margin-top: 6px;
  font-size: 12px;
  color: #9ca3af;
  word-break: break-all;
}

:global(.health-group-drawer .primary-row .el-divider) {
  display: none;
}

:global(.health-group-drawer .member-card .el-divider--horizontal) {
  margin: 14px 0;
}

.collab-head {
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #374151;
}

.add-line {
  display: flex;
  gap: 10px;
  margin-top: 14px;
}

.add-select {
  flex: 1;
  min-width: 0;
}

/* ------------------------------ 沟通与提醒 -------------------------------- */
.comm-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.comm-card {
  border-radius: 8px;
  border-color: #e5e7eb;
}

:global(.health-group-drawer .comm-card .el-card__body) {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 18px;
}

.comm-icon {
  flex: 0 0 auto;
  width: 46px;
  height: 46px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
}

.comm-icon-chat {
  background: #e6f6f0;
  color: #0f9d76;
}

.comm-icon-bell {
  background: #fff7e6;
  color: #d48806;
}

.comm-body {
  flex: 1;
  min-width: 0;
}

.comm-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}

.comm-desc {
  margin: 8px 0 14px;
  font-size: 12px;
  line-height: 1.7;
  color: #6b7280;
}

.comm-desc .missing {
  margin-left: 4px;
}

.tooltip-span {
  display: inline-block;
}

/* ------------------------------ 健康任务 ---------------------------------- */
.task-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.task-card {
  border-radius: 8px;
  border-color: #e5e7eb;
  text-align: center;
}

:global(.health-group-drawer .task-card .el-card__body) {
  padding: 22px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.task-icon {
  width: 52px;
  height: 52px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
}

.task-icon-exercise {
  background: #e6f6f0;
  color: #0f9d76;
}

.task-icon-eval {
  background: #eef4ff;
  color: #2563eb;
}

.task-icon-medication {
  background: #fff3f0;
  color: #ea6b4c;
}

.task-title {
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.task-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: #9ca3af;
}

/* ------------------------------ 更换弹窗 ---------------------------------- */
:global(.replace-dialog .el-dialog) {
  border-radius: 8px;
}

:global(.replace-dialog .el-pagination) {
  justify-content: flex-end;
}

/* ------------------------------ 响应式 ------------------------------------ */
@media (max-width: 1100px) {
  .overview-grid-primary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .doctor-layout {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  :global(.health-group-drawer.el-drawer) {
    width: 100% !important;
  }

  .tab-pane-inner {
    padding: 14px;
  }

  .overview-grid-primary,
  .overview-grid-secondary,
  .comm-grid,
  .task-grid {
    grid-template-columns: 1fr;
  }

  .primary-row,
  .add-line {
    flex-wrap: wrap;
  }
}
</style>
