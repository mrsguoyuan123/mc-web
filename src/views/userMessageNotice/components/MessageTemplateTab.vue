<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  getMessageCenterTemplates,
  createMessageCenterTemplates,
  updateMessageCenterTemplatesById,
  deleteMessageCenterTemplatesById,
  updateMessageCenterTemplatesStatusById,
} from '../../../api/index.js'
import { buildSceneMeta } from '../../../utils/index.js'

// 消息场景枚举；列表项通常直接回填 sceneName，该字典用于缺失时兜底
const SCENE_FALLBACK_META = {
  SYSTEM: '系统通知',
  FOLLOWUP_REMINDER: '复诊提醒',
  MEDICATION_REMINDER: '用药提醒',
  EXERCISE_REMINDER: '运动训练提醒',
  SLEEP_REMINDER: '睡眠评估提醒',
  ESCORT_STATUS: '陪诊预约状态',
  HEALTH_ALERT: '健康数据异常',
  GROUP_MESSAGE: '健康管理群新消息',
  CS_REPLY: '客服回复',
  // 历史场景，仅用于旧数据兜底展示，不进下拉
  DOCTOR_NOTE: '医生留言'
}

// 场景字典由消息模板接口（scene -> sceneName）动态聚合，本地兜底保证接口未覆盖时仍可展示
const sceneMeta = ref({ ...SCENE_FALLBACK_META })
// 场景下拉固定 9 项，顺序按产品给定口径
const SCENE_OPTIONS = [
  { value: 'SYSTEM', label: '系统通知' },
  { value: 'FOLLOWUP_REMINDER', label: '复诊提醒' },
  { value: 'MEDICATION_REMINDER', label: '用药提醒' },
  { value: 'EXERCISE_REMINDER', label: '运动训练提醒' },
  { value: 'SLEEP_REMINDER', label: '睡眠评估提醒' },
  { value: 'ESCORT_STATUS', label: '陪诊预约状态' },
  { value: 'HEALTH_ALERT', label: '健康数据异常' },
  { value: 'GROUP_MESSAGE', label: '健康管理群新消息' },
  { value: 'CS_REPLY', label: '客服回复' }
]

const TEMPLATE_STATUS_OPTIONS = [
  { value: 'ENABLED', label: '启用' },
  { value: 'DISABLED', label: '停用' }
]

// 推送渠道枚举；列表项通常直接回填 channelNames，该字典用于解析 channelsJson 兜底
const CHANNEL_META = {
  IN_APP: '小程序站内信',
  BADGE: '消息Tab红点',
  HOME_CARD: '首页小卡片提醒'
}

const CHANNEL_OPTIONS = Object.entries(CHANNEL_META).map(([value, label]) => ({ value, label }))

const parseJsonArray = (value) => {
  if (!value) return []
  if (Array.isArray(value)) return value
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const loading = ref(false)
const templates = ref([])
const keyword = ref('')
const filterScene = ref('')
const filterStatus = ref('')
const appliedKeyword = ref('')
const appliedScene = ref('')
const appliedStatus = ref('')

// 前端本地分页（列表接口返回全量数组）
const PAGE_SIZE = 10
const currentPage = ref(1)

const filtered = computed(() => {
  const word = appliedKeyword.value.trim()
  return templates.value.filter((item) => {
    const matchWord =
      !word ||
      [item.name, item.title, item.content, item.sceneName].filter(Boolean).some((v) => String(v).includes(word))
    const matchScene = appliedScene.value === '' || item.scene === appliedScene.value
    const matchStatus = appliedStatus.value === '' || item.status === appliedStatus.value
    return matchWord && matchScene && matchStatus
  })
})

// 筛选结果变化后若当前页超出范围（如删除最后一页数据），自动收敛到最后一页
const pagedList = computed(() => {
  const totalPages = Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE))
  if (currentPage.value > totalPages) currentPage.value = totalPages
  const start = (currentPage.value - 1) * PAGE_SIZE
  return filtered.value.slice(start, start + PAGE_SIZE)
})

watch([appliedKeyword, appliedScene, appliedStatus], () => { currentPage.value = 1 })

const handleSearch = () => {
  appliedKeyword.value = keyword.value.trim()
  appliedScene.value = filterScene.value
  appliedStatus.value = filterStatus.value
  currentPage.value = 1
}

const handleReset = () => {
  keyword.value = ''
  filterScene.value = ''
  filterStatus.value = ''
  appliedKeyword.value = ''
  appliedScene.value = ''
  appliedStatus.value = ''
  currentPage.value = 1
}

const fetchList = async () => {
  loading.value = true
  try {
    const res = await getMessageCenterTemplates()
    templates.value = Array.isArray(res) ? res : (res?.list || [])
    sceneMeta.value = buildSceneMeta(templates.value, SCENE_FALLBACK_META)
  } catch (err) {
    templates.value = []
    ElMessage.error(err?.message || '消息模板加载失败')
  } finally {
    loading.value = false
  }
}

// 新增 / 编辑
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref()
const submitting = ref(false)
const createForm = () => ({
  id: '',
  name: '',
  scene: 'SYSTEM',
  title: '',
  channels: ['IN_APP'],
  content: '',
  status: 'ENABLED'
})
const form = reactive(createForm())
const rules = {
  name: [{ required: true, message: '请输入模板名称', trigger: 'blur' }],
  scene: [{ required: true, message: '请选择消息场景', trigger: 'change' }],
  title: [{ required: true, message: '请输入标题', trigger: 'blur' }],
  channels: [{ required: true, type: 'array', min: 1, message: '请选择推送渠道', trigger: 'change' }],
  content: [{ required: true, message: '请输入模板内容', trigger: 'blur' }]
}
const resetForm = () => Object.assign(form, createForm())

// 打开新增弹窗前彻底回到初始态：清空全部输入/下拉，并清除残留校验
const resetForAdd = async () => {
  resetForm()
  isEdit.value = false
  await nextTick()
  formRef.value?.clearValidate()
}

// 从正文里自动识别 {{用户姓名}} 形式的变量，提取裸占位符名称并去重
const extractVariables = (content) => {
  const matches = String(content || '').matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)
  return [...new Set([...matches].map((m) => m[1].trim()).filter(Boolean))]
}

// 弹窗里的占位文案包含双花括号，放在脚本里避免与模板插值语法冲突
const CONTENT_PLACEHOLDER = '支持变量，例如：{{用户姓名}}，请于{{预约时间}}前往{{医院名称}}。'
const VARIABLE_HINT = '系统会自动识别形如 {{用户姓名}} 的变量，并展示在模板列表中。'

const openAdd = () => {
  resetForAdd()
  dialogVisible.value = true
}

// 推送渠道用按钮组多选，再保留至少一个渠道
const toggleChannel = (value) => {
  const list = [...form.channels]
  const index = list.indexOf(value)
  if (index >= 0) {
    if (list.length > 1) list.splice(index, 1)
  } else {
    list.push(value)
  }
  form.channels = list
  formRef.value?.validateField('channels')
}
const openEdit = (row) => {
  resetForm()
  isEdit.value = true
  form.id = String(row.id)
  form.name = row.name || ''
  form.scene = row.scene || 'SYSTEM'
  form.title = row.title || ''
  form.channels = parseJsonArray(row.channelsJson)
  form.content = row.content || ''
  form.status = isEnabledStatus(row.status) ? 'ENABLED' : 'DISABLED'
  dialogVisible.value = true
  formRef.value?.clearValidate()
}

const buildPayload = () => ({
  name: form.name,
  scene: form.scene,
  title: form.title,
  channelsJson: JSON.stringify(form.channels || []),
  content: form.content,
  variablesJson: JSON.stringify(extractVariables(form.content)),
  status: form.status
})

const handleSubmit = async () => {
  await formRef.value.validate()
  submitting.value = true
  try {
    if (isEdit.value) {
      await updateMessageCenterTemplatesById(form.id, buildPayload())
      ElMessage.success('模板已更新')
    } else {
      await createMessageCenterTemplates(buildPayload())
      ElMessage.success('模板已新增')
    }
    dialogVisible.value = false
    fetchList()
  } catch (err) {
    ElMessage.error(err?.message || '保存失败')
  } finally {
    submitting.value = false
  }
}

const handleDelete = (row) => {
  ElMessageBox.confirm(`将删除模板“${row.name}”，删除后不可恢复。`, '删除模板？', {
    type: 'warning',
    confirmButtonText: '确认删除',
    cancelButtonText: '取消',
    confirmButtonClass: 'el-button--danger'
  }).then(async () => {
    try {
      await deleteMessageCenterTemplatesById(String(row.id))
      ElMessage.success('删除成功')
      fetchList()
    } catch (err) {
      ElMessage.error(err?.message || '删除失败')
    }
  }).catch(() => { })
}

const formatTime = (value) => (value ? String(value).replace('T', ' ').slice(0, 16) : '-')

// getMessageCenterTemplates 返回 ENABLED / DISABLED，兼容历史数字状态
const isEnabledStatus = (status) => status === 'ENABLED' || Number(status) === 1

const onStatusChange = async (row) => {
  const next = isEnabledStatus(row.status) ? 'DISABLED' : 'ENABLED'
  const previous = row.status
  row.status = next
  try {
    await updateMessageCenterTemplatesStatusById(String(row.id), { status: next })
    ElMessage.success(next === 'ENABLED' ? '已启用' : '已停用')
  } catch (err) {
    row.status = previous
    ElMessage.error(err?.message || '状态更新失败')
  }
}

const sceneText = (row) => row?.sceneName || sceneMeta.value[row?.scene] || row?.scene || '-'

// variablesJson 为裸占位符名称数组，展示时包成 {{name}}
const variableText = (name) => `{{${name}}}`

// 消息编号优先取 templateId，缺失时回退到记录 id，均无则占位
const templateIdText = (row) => {
  const id = row?.templateId ?? row?.id
  return id === null || id === undefined || id === '' ? '-' : String(id)
}

// 优先用接口回填的中文渠道名；缺失时解析 channelsJson（JSON 字符串数组）走本地字典，返回渠道文案数组
const channelList = (row) => {
  if (Array.isArray(row?.channelNames) && row.channelNames.length) {
    return row.channelNames.filter(Boolean)
  }
  if (row?.channelsJson) {
    try {
      const codes = JSON.parse(row.channelsJson)
      if (Array.isArray(codes) && codes.length) {
        return codes.map((code) => CHANNEL_META[code] || code)
      }
    } catch {
      // 解析失败则回退展示原始字符串
      return [row.channelsJson]
    }
  }
  return []
}

onMounted(() => {
  fetchList()
})
</script>
<template>
  <div>
    <div class="panel filter-card">
      <div class="filter-row">
        <div>
          <el-input v-model="keyword" class="search-input" size="" clearable placeholder="搜索模板名称、标题或内容">
            <template #prefix><el-icon>
                <Search />
              </el-icon></template>
          </el-input>
          <el-select v-model="filterScene" class="filter-select" size="" clearable placeholder="全部场景"
            @change="handleSearch">
            <el-option v-for="item in SCENE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
          <!-- <el-select v-model="filterStatus" class="filter-select" size="" clearable placeholder="全部状态"
            @change="handleSearch">
            <el-option v-for="item in TEMPLATE_STATUS_OPTIONS" :key="item.value" :label="item.label"
              :value="item.value" />
          </el-select> -->
        </div>
        <div>
          <!-- <el-button type="primary" size="" @click="handleSearch">查询</el-button>
          <el-button size="" @click="handleReset">重置</el-button> -->
          <el-button v-can="'message:manage'" type="primary" size="" @click="openAdd">
            <el-icon>
              <Plus />
            </el-icon>新增模板
          </el-button>
        </div>
      </div>
    </div>

    <div class="panel table-card">
      <el-table v-loading="loading" :data="pagedList" stripe>
        <!-- <el-table-column label="消息编号" width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ templateIdText(row) }}</template>
        </el-table-column> -->
        <el-table-column label="模板名称" min-width="200">
          <template #default="{ row }">
            <div class="tpl-name">{{ row.name }}</div>
            <div v-if="parseJsonArray(row.variablesJson).length" class="tpl-vars">
              <el-tag v-for="v in parseJsonArray(row.variablesJson)" :key="v" size="small" type="info" effect="plain">{{
                variableText(v) }}</el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="消息场景" width="160">
          <template #default="{ row }">

            <el-tag type="primary" effect="plain"> {{ sceneText(row) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="标题" prop="title" min-width="280" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="table-title">
              {{ row.title || '-' }}
            </div>
            <div class="table-sub-title">
              {{ row.content || '' }}
            </div>
          </template>
        </el-table-column>

        <el-table-column label="推送渠道" min-width="140">
          <template #default="{ row }">
            <template v-if="channelList(row).length">
              <div class="tag-wrapper">
                <el-tag v-for="channel in channelList(row)" :key="channel" type="primary" effect="plain" round>
                  {{ channel }}
                </el-tag>
              </div>
            </template>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="isEnabledStatus(row.status) ? 'success' : 'info'" round>
              {{ isEnabledStatus(row.status) ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="150">
          <template #default="{ row }">{{ formatTime(row.updateTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right" align="center">
          <template #default="{ row }">
            <el-switch v-can="'message:manage'" class="mr-10" :model-value="isEnabledStatus(row.status)" inline-prompt
              @change="onStatusChange(row)" />
            <el-button v-can="'message:manage'" type="primary" link :icon="Edit" @click="openEdit(row)">编辑</el-button>
            <el-button v-can="'message:manage'" type="danger" link :icon="Delete" @click="handleDelete(row)">删除</el-button>

          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无消息模板" :image-size="90" />
        </template>
      </el-table>
      <div class="pager">
        <el-pagination v-model:current-page="currentPage" :page-size="PAGE_SIZE" :total="filtered.length"
          layout="total, prev, pager, next, jumper" background />
      </div>
    </div>

    <!-- 新增 / 编辑弹窗 -->
    <el-dialog v-model="dialogVisible" :width="600" class="tpl-dialog" :show-close="true" destroy-on-close
      @closed="resetForAdd">
      <template #header>
        <div class="dialog-heading">
          <h3>{{ isEdit ? '编辑消息模板' : '新增消息模板' }}</h3>
          <p>配置小程序消息场景、标题、正文和红点触发方式。</p>
        </div>
      </template>

      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" class="tpl-form">
        <el-form-item label="模板名称" prop="name">
          <el-input v-model="form.name" placeholder="例如：复诊前一天提醒" />
        </el-form-item>
        <el-form-item label="消息场景" prop="scene">
          <el-select v-model="form.scene" class="full-control" placeholder="请选择消息场景">
            <el-option v-for="item in SCENE_OPTIONS" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </el-form-item>

        <el-form-item label="推送渠道" prop="channels" class="full">
          <div class="channel-picker">
            <button v-for="item in CHANNEL_OPTIONS" :key="item.value" type="button" class="channel-pill"
              :class="{ active: form.channels.includes(item.value) }" @click="toggleChannel(item.value)">
              {{ item.label }}
            </button>
          </div>
        </el-form-item>

        <el-form-item label="消息标题" prop="title" class="full">
          <el-input v-model="form.title" placeholder="例如：您有一条复诊提醒" maxlength="50" show-word-limit />
        </el-form-item>

        <el-form-item label="模板内容" prop="content" class="full">
          <el-input v-model="form.content" type="textarea" :rows="4" :placeholder="CONTENT_PLACEHOLDER" />
          <div class="var-hint">{{ VARIABLE_HINT }}</div>
        </el-form-item>

        <div class="status-card full">
          <div class="status-text">
            <div class="status-title">创建后立即启用</div>
            <div class="status-desc">停用后不会触发小程序红点或消息记录。</div>
          </div>
          <el-switch v-model="form.status" active-value="ENABLED" inactive-value="DISABLED" />
        </div>
      </el-form>

      <template #footer>
        <el-button size="medium" @click="dialogVisible = false">取消</el-button>
        <el-button v-can="'message:manage'" type="primary" size="medium" :loading="submitting" @click="handleSubmit">保存模板</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.table-card {
  margin-top: 18px;
  padding: 22px;
}

.pager {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}

.full-control {
  width: 100%;
}




.tpl-name {
  font-weight: 600;
  color: #1f2937;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tpl-vars {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

/* 新增 / 编辑弹窗 */
.dialog-heading h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: #111827;
}

.dialog-heading p {
  margin: 8px 0 0;
  font-size: 13px;
  color: #9ca3af;
}

.tpl-form {
  margin-top: 8px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 20px;
}

.tpl-form .full {
  grid-column: 1 / -1;
}

.channel-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.channel-pill {
  padding: 0 22px;
  height: 30px;
  line-height: 30px;
  border: 1px solid #e5e7eb;
  border-radius: 5px;
  background: #fff;
  font-size: 12px;
  color: #374151;
  cursor: pointer;
  transition: all 0.15s ease;
}

.channel-pill:hover {
  border-color: #93b4ff;
  color: #2563eb;
}

.channel-pill.active {
  border-color: #2563eb;
  background: #eff6ff;
  color: #2563eb;
  font-weight: 600;
}

.var-hint {
  margin-top: 8px;
  font-size: 12px;
  color: #9ca3af;
}

.status-card {
  margin-top: 4px;
  padding: 16px 18px;
  border: 1px solid #eef0f4;
  border-radius: 12px;
  background: #f8fafc;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.status-title {
  font-size: 15px;
  font-weight: 600;
  color: #1f2937;
}

.status-desc {
  margin-top: 4px;
  font-size: 12px;
  color: #9ca3af;
}

@media (max-width: 768px) {
  .tpl-form {
    grid-template-columns: 1fr;
  }

  .tpl-form .full {
    grid-column: 1;
  }
}

:deep(.el-table) {
  --el-table-header-bg-color: #f8fafc;
  --el-table-header-text-color: #374151;
  --el-table-border-color: #f1f3f7;
}

:deep(.el-table th.el-table__cell) {
  font-weight: 600;
}

@media (max-width: 768px) {
  .filter-row {
    flex-direction: column;
    align-items: stretch;
  }

  .search-input,
  .filter-select {
    width: 100%;
  }
}
</style>
