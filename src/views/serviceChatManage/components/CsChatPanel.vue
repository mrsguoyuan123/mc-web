<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Clock, FullScreen, Phone, Promotion, ChatLineSquare, Paperclip, Picture, Sunny } from '@element-plus/icons-vue'
import {
  getConversationPage,
  getConversationWorkspaceById,
  getConversationMessagesById,
  getCsPatientById,
  markConversationReadById,
  sendConversationMessageById,
  uploadFile
} from '../../../api/index.js'
import { fieldText, isMissing, RISK_LEVEL_TEXT } from '../../../utils/index.js'
import CsMessageList from './CsMessageList.vue'
import CsFaqPanel from './CsFaqPanel.vue'
import CsCallRecordForm from './CsCallRecordForm.vue'

const props = defineProps({
  // SC1 列表选中行：{ id, name, surgeryType, ... }
  patient: { type: Object, default: null }
})

const emit = defineEmits(['call', 'recorded'])

const conversation = ref(null)
const messages = ref([])
const locating = ref(false)
const messageLoading = ref(false)
const locateError = ref(false)
const noConversation = ref(false)
const sending = ref(false)
// GET /conversations/{id}/workspace 的 aiSummary（含 consultationCount 等，结构为自由 object）
const aiSummary = ref(null)
const patientDetail = ref(null)

const draft = ref('')
const historyVisible = ref(false)
const enlargeVisible = ref(false)
const faqVisible = ref(false)
const callDialogVisible = ref(false)
const callRecordMode = ref(false)
const detailLoading = ref(false)
let detailRequestId = 0

// 附件/图片上传与表情
const fileInput = ref(null)
const imageInput = ref(null)
const uploading = ref(false)
const uploadLabel = ref('')
const emojiVisible = ref(false)
const mainTextarea = ref(null)
const enlargeTextarea = ref(null)
let lastTextarea = null
// 与 /files/upload 服务端白名单一致；单文件 ≤20MB
const MAX_FILE_SIZE = 20 * 1024 * 1024
const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp']
const ALLOWED_EXTS = [...IMAGE_EXTS, 'pdf', 'doc', 'docx', 'xls', 'xlsx']
const EMOJI_LIST = [
  '😀', '😄', '😁', '😊', '😍', '😘', '🤗', '😴',
  '😅', '😂', '🤣', '😉', '😎', '🤔', '😋', '😜',
  '😢', '😭', '😡', '😱', '😰', '😇', '🙂', '🙁',
  '👍', '👎', '👌', '✌️', '🙏', '💪', '👏', '🤝',
  '❤️', '💔', '💯', '✨', '🎉', '🎁', '☀️', '🌙',
  '🔥', '💊', '🩺', '🏥', '🍎', '🥗', '💧', '😷'
]

const patientId = computed(() => (props.patient?.id ? String(props.patient.id) : ''))
const patientName = computed(() =>
  fieldText(props.patient?.name)
)
const patientDisease = computed(() =>
  patientDetail.value?.diseaseIntro ||
  patientDetail.value?.surgeryArchive?.diseaseIntro ||
  props.patient?.diseaseIntro ||
  props.patient?.disease ||
  props.patient?.surgeryType ||
  patientDetail.value?.surgeryType ||
  ''
)

const patientPhone = computed(() => {
  const sources = [
    patientDetail.value,
    props.patient,
    props.patient?.patient,
    props.patient?.profile,
    conversation.value
  ].filter(Boolean)
  for (const source of sources) {
    for (const key of ['phone', 'mobile', 'phoneNumber']) {
      const value = source[key]
      if (!isMissing(value) && typeof value !== 'object') return String(value).trim()
    }
  }
  return ''
})

const callButtonText = computed(() => {
  if (patientPhone.value) return `拨打电话 ${patientPhone.value}`
  return detailLoading.value ? '电话加载中...' : '拨打电话 暂无号码'
})

const callDialogTitle = computed(() => (callRecordMode.value ? '填写沟通记录' : '拨打电话'))

const loadPatientDetail = async (id = patientId.value) => {
  if (!id) return null
  const requestId = ++detailRequestId
  detailLoading.value = true
  try {
    const detail = await getCsPatientById(id)
    if (patientId.value === id && requestId === detailRequestId) {
      patientDetail.value = detail || null
    }
    return detail || null
  } catch {
    return null
  } finally {
    if (patientId.value === id && requestId === detailRequestId) detailLoading.value = false
  }
}

const openFaq = () => {
  faqVisible.value = true
  const id = patientId.value
  if (!id || props.patient?.diseaseIntro || patientDetail.value || detailLoading.value) return
  loadPatientDetail(id)
}

const openCallDialog = () => {
  if (!patientPhone.value) {
    ElMessage.warning('当前患者暂无联系电话')
    return
  }
  callRecordMode.value = false
  callDialogVisible.value = true
}

const startCallRecord = () => {
  callRecordMode.value = true
}

const handleCallRecordSuccess = () => {
  callDialogVisible.value = false
  callRecordMode.value = false
  emit('recorded')
}

const handleCallRecordCancel = () => {
  callDialogVisible.value = false
  callRecordMode.value = false
}

// 会话定位优先用列表行已携带的 conversationId 调 workspace 一次取齐（会话+患者+医生团队+AI 总结+健康摘要）；
// 无 conversationId 的入口（如异常提醒进入）再退回分页匹配，避免无会话 ID 时无法定位
const locateByPage = async (id) => {
  const calls = [
    getConversationPage({ page: 1, pageSize: 100, status: 'ACTIVE' }),
    getConversationPage({ page: 1, pageSize: 100 })
  ]
  for (const request of calls) {
    const res = await request
    const list = Array.isArray(res?.list) ? res.list : Array.isArray(res) ? res : []
    const hit = list.find((item) => String(item.patientId) === id)
    if (hit) return hit
  }
  return null
}

const locateConversation = async (id) => {
  const conversationId = props.patient?.conversationId
  if (conversationId) {
    try {
      // GET /conversations/{id}/workspace：详情页一次取齐，直接拿其中的 conversation
      const workspace = await getConversationWorkspaceById(String(conversationId))
      if (workspace?.conversation) return workspace.conversation
    } catch {
      // workspace 失败不阻塞，继续走分页匹配兜底
    }
  }
  return locateByPage(id)
}

const loadMessages = async (conversationId) => {
  messageLoading.value = true
  try {
    const res = await getConversationMessagesById(conversationId, { page: 1, pageSize: 100 })
    messages.value = Array.isArray(res) ? res : Array.isArray(res?.list) ? res.list : []
    // 打开会话后静默标记已读，失败不影响消息展示
    markConversationReadById(conversationId).catch(() => { })
  } catch {
    messages.value = []
  } finally {
    messageLoading.value = false
  }
}

const resetState = () => {
  conversation.value = null
  messages.value = []
  aiSummary.value = null
  draft.value = ''
  noConversation.value = false
  locateError.value = false
}

watch(
  patientId,
  async (id) => {
    resetState()
    patientDetail.value = null
    detailRequestId += 1
    detailLoading.value = false
    callDialogVisible.value = false
    callRecordMode.value = false
    if (!id) return
    if (!patientPhone.value || patientPhone.value.includes('*')) loadPatientDetail(id)
    locating.value = true
    try {
      const hit = await locateConversation(id)
      if (!hit) {
        noConversation.value = true
        return
      }
      conversation.value = hit
      await loadMessages(String(hit.id))
      // AI 总结：用会话 ID 调 workspace 取 aiSummary，失败静默降级（卡片走占位）
      try {
        const workspace = await getConversationWorkspaceById(String(hit.id))
        aiSummary.value = workspace?.aiSummary || null
      } catch {
        aiSummary.value = null
      }
    } catch {
      locateError.value = true
    } finally {
      locating.value = false
    }
  },
  { immediate: true }
)

const ensureConversation = () => {
  if (!conversation.value) {
    ElMessage.warning('暂无进行中的会话，无法发送')
    return false
  }
  return true
}

// 通用发送：统一走会话消息接口，成功后把返回的 Message 追加到本地列表
const pushMessage = async (payload) => {
  if (!ensureConversation()) return false
  sending.value = true
  try {
    const created = await sendConversationMessageById(String(conversation.value.id), payload)
    if (created && typeof created === 'object') messages.value.push(created)
    await nextTick()
    return true
  } catch (err) {
    ElMessage.error(err?.message || '发送失败，请重试')
    return false
  } finally {
    sending.value = false
  }
}

const sendMessage = async () => {
  const content = draft.value.trim()
  if (!content) return
  if (content.length > 2000) {
    ElMessage.warning('单条消息不能超过 2000 字')
    return
  }
  const ok = await pushMessage({ type: 'TEXT', content })
  if (ok) draft.value = ''
}

const getExt = (fileName) => String(fileName || '').split('.').pop().toLowerCase()

// 图片：上传到 chat 目录后发 IMAGE 消息（消息列表已支持图片渲染与预览）
const sendImageMessage = async (url) => {
  await pushMessage({ type: 'IMAGE', imageUrl: url, content: '' })
}

// 附件：消息类型无通用 FILE，仍走 TEXT，但把文件信息结构化存入 extraJson，
// 消息列表据此渲染可点击附件卡片；content 仅保留兜底文案，兼容不解析 extraJson 的场景
const sendFileMessage = async (file, url) => {
  const content = `[附件] ${file.name}`
  const extraJson = JSON.stringify({
    kind: 'attachment',
    fileName: file.name,
    fileUrl: url,
    fileSize: file.size
  })
  await pushMessage({ type: 'TEXT', content, extraJson })
}

const validateFile = (file) => {
  const ext = getExt(file.name)
  if (!ALLOWED_EXTS.includes(ext)) {
    ElMessage.error('仅支持图片、PDF、Word、Excel 格式')
    return false
  }
  if (file.size > MAX_FILE_SIZE) {
    ElMessage.error('文件不能超过 20MB')
    return false
  }
  return true
}

const handleFilePicked = async (event, asImage) => {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || uploading.value) return
  if (!validateFile(file)) return
  uploading.value = true
  uploadLabel.value = asImage ? '图片上传中...' : '附件上传中...'
  try {
    const url = await uploadFile(file, 'chat')
    if (asImage) await sendImageMessage(url)
    else await sendFileMessage(file, url)
  } catch (err) {
    ElMessage.error(err?.message || '上传失败，请重试')
  } finally {
    uploading.value = false
    uploadLabel.value = ''
  }
}

const triggerImage = () => imageInput.value?.click()
const triggerAttachment = () => fileInput.value?.click()

const rememberTextarea = (event) => {
  lastTextarea = event.target
}

// 表情插入到当前聚焦输入框的光标处；未聚焦过则追加到主输入框末尾
const insertEmoji = (emoji) => {
  const target = lastTextarea || mainTextarea.value
  emojiVisible.value = false
  if (!target) {
    draft.value += emoji
    return
  }
  const start = target.selectionStart ?? draft.value.length
  const end = target.selectionEnd ?? draft.value.length
  draft.value = draft.value.slice(0, start) + emoji + draft.value.slice(end)
  nextTick(() => {
    const pos = start + emoji.length
    target.focus()
    target.setSelectionRange(pos, pos)
  })
}

/* ---------------- AI 智能总结卡片（workspace.aiSummary + 列表行风险） ---------------- */

// n 次咨询：取 aiSummary.consultationCount，缺失显示占位
const consultCount = computed(() => {
  const value = aiSummary.value?.consultationCount
  return isMissing(value) ? '--' : Number(value) || 0
})

// 主要症状：优先 aiSummary.tags，其次 text 按顿号/逗号拆词，均无则占位
const symptoms = computed(() => {
  const summary = aiSummary.value
  if (!summary) return []
  if (Array.isArray(summary.tags)) {
    return summary.tags.map((tag) => String(tag).trim()).filter(Boolean)
  }
  if (!isMissing(summary.text)) {
    return String(summary.text)
      .split(/[，,、；;\n]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 6)
  }
  return []
})

// AI 建议行动：兼容 suggestions / actions / advice 多种字段
const actionList = computed(() => {
  const summary = aiSummary.value;
  if (!summary) return []
  const raw = summary.text ?? summary.actions ?? summary.advice ?? []
  const list = Array.isArray(raw) ? raw : String(raw).split(/[\n；;]+/)
  return list.map((item) => String(item).trim()).filter(Boolean)
})

// 风险等级：从左侧列表选中行带入，兼容 riskLevel/risk/level，枚举值或中文均可
const RISK_TAG_TYPE = { HIGH: 'danger', MEDIUM: 'warning', LOW: 'success' }
const riskLevel = computed(() => {
  const raw = props.patient?.riskLevel ?? props.patient?.risk ?? props.patient?.level
  if (isMissing(raw)) return ''
  const value = String(raw).trim().toUpperCase()
  if (RISK_LEVEL_TEXT[value]) return value
  if (value.includes('高')) return 'HIGH'
  if (value.includes('低')) return 'LOW'
  if (value.includes('中')) return 'MEDIUM'
  return ''
})
const riskText = computed(() =>
  riskLevel.value ? RISK_LEVEL_TEXT[riskLevel.value] : '暂无风险评估'
)
const riskTagType = computed(() => RISK_TAG_TYPE[riskLevel.value] || 'info')

const onKeydown = (event) => {
  if (
    event.key !== 'Enter' ||
    event.shiftKey ||
    event.ctrlKey ||
    event.altKey ||
    event.metaKey ||
    event.isComposing ||
    event.keyCode === 229
  ) return
  event.preventDefault()
  if (sending.value || uploading.value) return
  sendMessage()
}

const fillDraft = (text) => {
  draft.value = text
  faqVisible.value = false
}

const retry = () => {
  if (patientId.value) {
    resetState()
    locating.value = true
    locateConversation(patientId.value)
      .then((hit) => {
        if (!hit) {
          noConversation.value = true
          return
        }
        conversation.value = hit
        return loadMessages(String(hit.id))
      })
      .catch(() => {
        locateError.value = true
      })
      .finally(() => {
        locating.value = false
      })
  }
}
</script>

<template>
  <section class="chat-panel">
    <!-- 未选择患者 -->
    <el-empty v-if="!patient" description="请从左侧列表选择患者开始对话" :image-size="120" class="full-empty" />

    <template v-else>
      <header class="chat-header">
        <div class="chat-user">
          <strong>{{ patientName }}</strong>
          <el-tag v-if="conversation?.priority === 'URGENT'" size="small" type="danger">
            紧急
          </el-tag>
          <el-tag v-else-if="conversation" size="small" type="info" effect="plain">
            {{ conversation.status === 'CLOSED' ? '已关闭' : '进行中' }}
          </el-tag>
        </div>
        <div class="header-actions">
          <button type="button" class="action-btn" @click="historyVisible = true">
            <el-icon>
              <Clock />
            </el-icon>历史
          </button>
          <button type="button" class="action-btn" @click="enlargeVisible = true">
            <el-icon>
              <FullScreen />
            </el-icon>放大
          </button>
          <button
            type="button"
            class="action-btn call-action-btn"
            :disabled="!patientPhone"
            :title="patientPhone ? `当前患者电话：${patientPhone}` : '当前患者暂无联系电话'"
            @click="openCallDialog"
          >
            <el-icon>
              <Phone />
            </el-icon>{{ callButtonText }}
          </button>
          <!-- <button type="button" class="action-btn" @click="emit('call', patient)">
            <el-icon>
              <Phone />
            </el-icon>虚拟电话
          </button> -->
        </div>
      </header>
      <div v-if="aiSummary || riskLevel" class="ai-summary-card">
        <div class="card-header">
          <div class="header-left">
            <el-icon class="brain-icon">
              <DataAnalysis />
            </el-icon>
            <span class="title">AI智能总结</span>
          </div>
          <!-- 风险从左侧列表选中行带入，无风险字段时显示中性占位标签 -->
          <el-tag :type="riskTagType" effect="light">{{ riskText }}</el-tag>
        </div>

        <div class="row-two">
          <div class="block">
            <div class="block-title">
              <el-icon>
                <Star />
              </el-icon>
              主要症状
            </div>
            <div v-if="symptoms.length" class="tag-group">
              <el-tag v-for="text in symptoms" :key="text" effect="light">{{ text }}</el-tag>
            </div>
            <p v-else class="empty-text">暂无症状总结</p>
          </div>
          <div class="block">
            <div class="block-title">
              <el-icon>
                <Clock />
              </el-icon>
              咨询历史
            </div>
            <div class="history-text">{{ consultCount }} 次咨询</div>
          </div>
        </div>

        <div class="action-block">
          <div class="block-title">
            <el-icon>
              <InfoFilled />
            </el-icon>
            AI建议行动
          </div>
          <ul v-if="actionList.length" class="action-list">
            <li v-for="item in actionList" :key="item">{{ item }}</li>
          </ul>
          <p v-else class="empty-text">暂无 AI 建议</p>
        </div>
      </div>
      <div v-if="locating" v-loading="true" class="chat-loading"></div>

      <div v-else-if="locateError" class="state-error" @click="retry">
        会话加载失败，点击重试
      </div>


      <el-empty v-else-if="noConversation" description="暂无进行中的会话" :image-size="100" class="full-empty" />

      <template v-else>
        <div v-loading="messageLoading" class="chat-main">
          <CsMessageList :messages="messages" />
        </div>

        <footer class="chat-input">
          <div class="input-tools">
            <el-tooltip content="上传附件（文档/图片，≤20MB）" placement="top">
              <button type="button" class="tool-btn" :disabled="uploading || sending" @click="triggerAttachment">
                <el-icon>
                  <Paperclip />
                </el-icon>附件
              </button>
            </el-tooltip>
            <el-tooltip content="发送图片（≤20MB）" placement="top">
              <button type="button" class="tool-btn" :disabled="uploading || sending" @click="triggerImage">
                <el-icon>
                  <Picture />
                </el-icon>图片
              </button>
            </el-tooltip>
            <el-popover placement="top-start" :width="300" trigger="click" :visible="emojiVisible"
              @update:visible="emojiVisible = $event" popper-class="emoji-popper">
              <template #reference>
                <button type="button" class="tool-btn" :disabled="sending">
                  <el-icon>
                    <Sunny />
                  </el-icon>表情
                </button>
              </template>
              <div class="emoji-grid">
                <button v-for="emoji in EMOJI_LIST" :key="emoji" type="button" class="emoji-item"
                  @click="insertEmoji(emoji)">{{ emoji
                  }}</button>
              </div>
            </el-popover>
            <button type="button" class="tool-btn primary" @click="openFaq">
              <el-icon>
                <ChatLineSquare />
              </el-icon>常用回复
            </button>
            <span v-if="uploading" class="upload-hint">{{ uploadLabel }}</span>
            <input ref="fileInput" type="file" class="hidden-input"
              :accept="ALLOWED_EXTS.map((ext) => '.' + ext).join(',')" @change="handleFilePicked($event, false)" />
            <input ref="imageInput" type="file" class="hidden-input"
              :accept="IMAGE_EXTS.map((ext) => '.' + ext).join(',')" @change="handleFilePicked($event, true)" />
          </div>
          <div class="input-row">
            <textarea ref="mainTextarea" v-model="draft" rows="3" placeholder="输入回复内容..." @keydown="onKeydown"
              @focus="rememberTextarea" @click="rememberTextarea"></textarea>
            <el-button type="primary" :icon="Promotion" :loading="sending" @click="sendMessage">
              发送
            </el-button>
          </div>
          <p class="input-hint">按 Enter 发送，Shift + Enter 换行</p>
        </footer>
      </template>
    </template>

    <!-- 历史记录弹窗：复用同一消息流，不新增接口 -->
    <el-dialog v-model="historyVisible" :title="`历史记录 - ${patientName}`" width="640px" append-to-body>
      <div class="dialog-message-wrap">
        <CsMessageList :messages="messages" />
      </div>
    </el-dialog>

    <!-- 放大聊天：全屏覆盖，保留输入与发送 -->
    <el-dialog v-model="enlargeVisible" :title="patientName" fullscreen append-to-body class="enlarge-dialog">
      <div class="enlarge-body">
        <CsMessageList :messages="messages" />
        <div class="enlarge-input">
          <textarea ref="enlargeTextarea" v-model="draft" rows="3" placeholder="输入回复内容..." @keydown="onKeydown"
            @focus="rememberTextarea" @click="rememberTextarea"></textarea>
          <el-button type="primary" :icon="Promotion" :loading="sending" @click="sendMessage">
            发送
          </el-button>
        </div>
      </div>
    </el-dialog>

    <!-- 常用回复 FAQ 抽屉 -->
    <el-drawer v-model="faqVisible" title="常用回复" size="520px" append-to-body>
      <CsFaqPanel :disease="patientDisease" @fill="fillDraft" />
    </el-drawer>

    <el-dialog
      v-model="callDialogVisible"
      :title="callDialogTitle"
      :width="callRecordMode ? '760px' : '500px'"
      append-to-body
      :close-on-click-modal="false"
      class="local-call-dialog"
      @closed="callRecordMode = false"
    >
      <div v-if="!callRecordMode" class="call-guide">
        <p class="call-guide-desc">使用本机电话联系患者，通话结束后回系统填写本次沟通记录。</p>
        <div class="call-patient-card">
          <span class="call-patient-avatar">{{ patientName.slice(0, 1) || '?' }}</span>
          <strong>{{ patientName || '当前患者' }}</strong>
          <span class="call-patient-phone">{{ patientPhone }}</span>
        </div>
        <p class="call-number-note">仅展示电话号码，不会自动拨打或隐藏号码</p>
        <div class="call-record-tip">
          <strong>通话完成后，请及时记录沟通结果</strong>
          <p>使用手机电话完成沟通后，点击下方按钮进入沟通记录流程，填写通话结果、沟通内容和后续待办事项。</p>
        </div>
      </div>
      <CsCallRecordForm
        v-else
        :key="patientId"
        :patient-id="patientId"
        @success="handleCallRecordSuccess"
        @cancel="handleCallRecordCancel"
      />
      <template v-if="!callRecordMode" #footer>
        <el-button @click="callDialogVisible = false">稍后填写</el-button>
        <el-button type="primary" @click="startCallRecord">开始填写沟通记录</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.chat-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 640px;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
  overflow: hidden;
}

.full-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.chat-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid #edf1f7;
}

.chat-user {
  display: flex;
  align-items: center;
  gap: 10px;
}

.chat-user strong {
  font-size: 16px;
  color: #1f2937;
}

.header-actions {
  display: flex;
  gap: 8px;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
  font-size: 12px;
  color: #475569;
  cursor: pointer;
}

.action-btn:hover {
  border-color: #2563eb;
  color: #2563eb;
}

.action-btn:disabled {
  color: #94a3b8;
  cursor: not-allowed;
  background: #f8fafc;
}

.call-action-btn {
  max-width: 240px;
  white-space: nowrap;
}

.chat-loading {
  flex: 1;
  min-height: 300px;
}

.state-error {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ef4444;
  font-size: 13px;
  cursor: pointer;
}

.chat-main {
  flex: 1;
  min-height: 0;
  display: flex;
}

.chat-main :deep(.message-list) {
  width: 100%;
}

.chat-input {
  border-top: 1px solid #edf1f7;
  padding: 10px 16px 12px;
}

.input-tools {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}

.tool-btn {
  padding: 4px 10px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #fff;
  font-size: 12px;
  color: #475569;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap:3px
}

.tool-btn.primary {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #2563eb;
  border-color: #bfdbfe;
  background: #eff6ff;
}

.tool-btn:disabled {
  color: #94a3b8;
  cursor: not-allowed;
  background: #f8fafc;
}

.tool-btn .el-icon {
  margin-right: 2px;
}

.hidden-input {
  display: none;
}

.upload-hint {
  align-self: center;
  margin-left: auto;
  font-size: 12px;
  color: #2563eb;
}



.input-row {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}

.input-row textarea,
.enlarge-input textarea {
  flex: 1;
  padding: 10px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  outline: none;
  resize: none;
  font-size: 13px;
  font-family: inherit;
  color: #1f2937;
}

.input-row textarea:focus,
.enlarge-input textarea:focus {
  border-color: #2563eb;
}

.input-hint {
  margin: 6px 0 0;
  font-size: 11px;
  color: #94a3b8;
}

.dialog-message-wrap {
  height: 480px;
  display: flex;
  border: 1px solid #edf1f7;
  border-radius: 10px;
  overflow: hidden;
}

.enlarge-body {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 120px);
  border: 1px solid #edf1f7;
  border-radius: 10px;
  overflow: hidden;
}

.enlarge-input {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding: 12px 16px;
  border-top: 1px solid #edf1f7;
}

.ai-summary-card {
  background: linear-gradient(135deg, #f8f4ff, #f0f7ff);
  /* border-radius: 18px; */
  padding: 15px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brain-icon {
  width: 44px;
  height: 44px;
  background: linear-gradient(135deg, #8b5cf6, #3b82f6);
  color: #fff;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
}

.title {
  font-size: 14px;
  font-weight: bold;
  color: #4b2099;
}

.row-two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin-bottom: 14px;
}

.block {
  background: #fff;
  border-radius: 10px;
  padding: 10px;
  border: 1px solid #e9edf7;
}

.block-title {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #64748b;
  font-size: 13px;
  margin-bottom: 10px;
}

.tag-group {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.history-text {
  font-size: 15px;
  font-weight: 600;
  color: #1e40af;
}

.empty-text {
  margin: 0;
  font-size: 12px;
  color: #94a3b8;
}

.action-block {
  background: #fff;
  border-radius: 10px;
  padding: 16px;
  border: 1px solid #e9edf7;
}

.action-list {
  padding-left: 20px;
  margin: 0;
}

.action-list li {
  color: #222;
  font-size: 13px;
  line-height: 1.5;
  margin: 6px 0;
}

.call-guide-desc {
  margin: 0 0 18px;
  color: #64748b;
  font-size: 13px;
  line-height: 1.7;
}

.call-patient-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 20px 16px;
  border: 1px solid #e8eef7;
  border-radius: 14px;
  background: linear-gradient(180deg, #f8fbff 0%, #fff 100%);
}

.call-patient-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: #dbeafe;
  color: #2563eb;
  font-size: 18px;
  font-weight: 700;
}

.call-patient-card strong {
  color: #1f2937;
  font-size: 15px;
}

.call-patient-phone {
  color: #2563eb;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 1px;
}

.call-number-note {
  margin: 10px 0 16px;
  text-align: center;
  color: #94a3b8;
  font-size: 12px;
}

.call-record-tip {
  padding: 14px 16px;
  border-radius: 10px;
  background: #f8fafc;
}

.call-record-tip strong {
  color: #475569;
  font-size: 13px;
}

.call-record-tip p {
  margin: 6px 0 0;
  color: #94a3b8;
  font-size: 12px;
  line-height: 1.7;
}

.local-call-dialog :deep(.el-dialog__body) {
  max-height: calc(100vh - 220px);
  overflow-y: auto;
}

.local-call-dialog :deep(.record-form) {
  margin-top: 0;
  padding: 0;
  border: 0;
}

.local-call-dialog :deep(.record-form h4) {
  display: none;
}
</style>

<style>
.emoji-popper .emoji-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 4px;
  max-height: 220px;
  overflow-y: auto;
}

.emoji-popper .emoji-item {
  border: none;
  background: transparent;
  font-size: 20px;
  line-height: 1;
  padding: 6px 0;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s;
}

.emoji-popper .emoji-item:hover {
  background: #eff6ff;
}
</style>
