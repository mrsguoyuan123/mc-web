<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { Document } from '@element-plus/icons-vue'
import {
  MESSAGE_TYPE_TEXT,
  SENDER_TYPE_TEXT,
  formatTime,
  isMissing,
  resolveFileUrl,
  safeParseJson
} from '../../../utils/index.js'
import { formatFileSize } from '../utils.js'

const props = defineProps({
  messages: { type: Array, default: () => [] }
})

const scrollRef = ref(null)

// 客服本人消息居右；系统消息居中；患者/AI/医生/驻点居左
const alignOf = (msg) => {
  if (msg?.senderType === 'SYSTEM') return 'system'
  return msg?.senderType === 'CS' ? 'right' : 'left'
}

const senderText = (msg) => {
  if (!isMissing(msg?.senderName)) return msg.senderName
  return SENDER_TYPE_TEXT[msg?.senderType] || msg?.senderType || ''
}

const list = computed(() =>
  [...(props.messages || [])].sort((a, b) => {
    const ta = Date.parse(a?.createTime || 0)
    const tb = Date.parse(b?.createTime || 0)
    if (Number.isNaN(ta) || Number.isNaN(tb)) return 0
    return ta - tb
  })
)

watch(
  () => props.messages,
  async () => {
    await nextTick()
    const el = scrollRef.value
    if (el) el.scrollTop = el.scrollHeight
  },
  { deep: true, flush: 'post' }
)

/* ---------------- 健康报告卡片（与工作台 ChatDetailDialog 保持一致） ---------------- */

const HEALTH_TYPE_TEXT = {
  DIET: '饮食分析报告',
  EXERCISE: '运动分析报告',
  WEIGHT: '体重报告',
  BP_BG: '血压血糖报告',
  SLEEP: '睡眠报告'
}

// 卡片标题：优先 extraJson.healthType，其次消息体 healthType，最后兜底「健康卡片」
const healthCardTitle = (msg) => {
  const extra = safeParseJson(msg?.extraJson, null) || {}
  const healthType = extra?.healthType || msg?.healthType
  return HEALTH_TYPE_TEXT[healthType] || MESSAGE_TYPE_TEXT.HEALTH_CARD
}

// 卡片图片：兼容 extraJson 内嵌的多种图片字段
const healthCardImageUrl = (msg) => {
  const candidates = [msg?.imageUrl]
  const extra = safeParseJson(msg?.extraJson, null)
  if (extra && typeof extra === 'object') {
    candidates.push(
      extra.imageUrl,
      extra.image,
      extra.photoUrl,
      extra.coverUrl,
      extra.picUrl,
      extra.url
    )
  }
  const found = candidates.find((item) => !isMissing(item))
  return found ? resolveFileUrl(String(found)) : ''
}

/* ---------------- 附件消息（extraJson 结构化优先，兼容历史裸文本 [附件] 名称+URL） ---------------- */
// 历史裸文本形态：[附件] 文件名 换行 相对/绝对 URL（旧版本发送，无 extraJson）
const LEGACY_ATTACHMENT_REG = /^\[附件\]\s*(.+?)\s*\n\s*(\S+)\s*$/

const attachmentOf = (msg) => {
  if (!msg || msg.type !== 'TEXT' || isMissing(msg.content)) return null
  const extra = safeParseJson(msg.extraJson, null)
  if (extra && typeof extra === 'object' && extra.kind === 'attachment' && !isMissing(extra.fileUrl)) {
    return {
      fileName: extra.fileName || '附件',
      fileUrl: resolveFileUrl(String(extra.fileUrl)),
      fileSize: extra.fileSize
    }
  }
  const matched = String(msg.content).match(LEGACY_ATTACHMENT_REG)
  if (matched && (/^https?:\/\//.test(matched[2]) || matched?.[2]?.startsWith('/files/'))) {
    return {
      fileName: matched[1] || '附件',
      fileUrl: resolveFileUrl(matched[2]),
      fileSize: undefined
    }
  }
  return null
}

const attachmentSizeText = (size) => {
  if (size === undefined || size === null || size === '') return ''
  const text = formatFileSize(size)
  return text === '接口未提供' ? '' : text
}

const openAttachment = (fileUrl) => {
  if (!fileUrl) return
  window.open(fileUrl, '_blank', 'noopener')
}
// 简单 markdown 粗体（**xx**）渲染；先转义 HTML，不解析图片链接
const renderContent = (content) => {
  if (isMissing(content)) return ''
  const escaped = String(content)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  return escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
}
</script>

<template>
  <div ref="scrollRef" class="message-list">
    <div v-for="msg in list" :key="String(msg.id)" class="message-row" :class="`align-${alignOf(msg)}`">
      <div v-if="alignOf(msg) === 'system'" class="system-pill">
        {{ isMissing(msg.content) ? MESSAGE_TYPE_TEXT[msg.type] || '系统消息' : msg.content }}
      </div>

      <template v-else>
        <div class="bubble-meta">
          <span class="sender">{{ senderText(msg) }}</span>
          <span class="time">{{ formatTime(msg.createTime) }}</span>
        </div>
        <!-- 健康报告卡片：蓝色头（标题+加密同步）+ 白色正文（图片/文字/回执） -->
        <div v-if="msg.type === 'HEALTH_CARD'" class="health-card">
          <div class="health-card-head">
            <span class="health-card-title">{{ healthCardTitle(msg) }}</span>
            <span class="health-card-sync">加密同步</span>
          </div>
          <div class="health-card-body">
            <el-image v-if="healthCardImageUrl(msg)" :src="healthCardImageUrl(msg)"
              :preview-src-list="[healthCardImageUrl(msg)]" preview-teleported fit="cover" class="health-card-image" />
            <p v-if="!isMissing(msg.content)" class="health-card-text" v-html="renderContent(msg.content)"></p>
            <div class="health-card-receipt">健康管理团队已接收</div>
          </div>
        </div>

        <!-- 普通消息气泡：文本 / 图片 / 通话记录等 -->
        <div v-else class="bubble" :class="`bubble-${alignOf(msg)}`">
          <!-- <el-tag
            v-if="msg.type && msg.type !== 'TEXT'"
            size="small"
            effect="plain"
            class="type-tag"
          >
            {{ MESSAGE_TYPE_TEXT[msg.type] || msg.type }}
          </el-tag> -->

          <el-image v-if="msg.type === 'IMAGE' && !isMissing(msg.imageUrl)" :src="resolveFileUrl(msg.imageUrl)"
            :preview-src-list="[resolveFileUrl(msg.imageUrl)]" preview-teleported fit="cover" class="bubble-image" />

          <!-- 附件消息：渲染可点击文件卡片；普通文本保持纯文本气泡 -->
          <div v-if="attachmentOf(msg)" class="attachment-card" role="button" tabindex="0"
            @click="openAttachment(attachmentOf(msg).fileUrl)"
            @keydown.enter="openAttachment(attachmentOf(msg).fileUrl)">
            <span class="attachment-icon"><el-icon>
                <Document />
              </el-icon></span>

            <span class="attachment-name">{{ attachmentOf(msg).fileName }}</span>
            <span v-if="attachmentSizeText(attachmentOf(msg).fileSize)" class="attachment-size">
              {{ attachmentSizeText(attachmentOf(msg).fileSize) }}
            </span>
          </div>

          <p v-else-if="!isMissing(msg.content)" class="bubble-text">{{ msg.content }}</p>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.message-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  background: #f8fafc;
}

.message-list::-webkit-scrollbar {
  width: 6px;
}

.message-list::-webkit-scrollbar-track {
  background: transparent;
  border-radius: 3px;
}

.message-list::-webkit-scrollbar-thumb {
  background: #d8dee8;
  border-radius: 3px;
}

.message-list::-webkit-scrollbar-thumb:hover {
  background: #b6bcc8;
}

.message-row {
  display: flex;
  flex-direction: column;
  max-width: 78%;
}

.message-row.align-left {
  align-self: flex-start;
  align-items: flex-start;
}

.message-row.align-right {
  align-self: flex-end;
  align-items: flex-end;
}

.message-row.align-system {
  align-self: center;
  max-width: 90%;
}

.system-pill {
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 11px;
  color: #64748b;
  background: #e2e8f0;
}

.bubble-meta {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 4px;
}

.align-right .bubble-meta {
  flex-direction: row-reverse;
}

.sender {
  font-size: 12px;
  font-weight: 600;
  color: #475569;
}

.time {
  font-size: 11px;
  color: #94a3b8;
}

.attachment-card {
  min-width: 200px;
  max-width: 260px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
}

.attachment-card:hover {
  background: #e2e8f0;
  border-color: #cbd5e1;
}

.attachment-icon {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: #fff;
  color: #2563eb;
  font-size: 16px;
}

.attachment-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  color: #1f2937;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.attachment-size {
  flex-shrink: 0;
  font-size: 12px;
  color: #64748b;
}

.bubble-right .attachment-card {
  background: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.24);
}

.bubble-right .attachment-card:hover {
  background: rgba(255, 255, 255, 0.26);
  border-color: rgba(255, 255, 255, 0.4);
}

.bubble-right .attachment-icon {
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
}

.bubble-right .attachment-name,
.bubble-right .attachment-size {
  color: #fff;
}

.bubble {
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.6;
  word-break: break-word;
}

.bubble-left {
  background: #fff;
  border: 1px solid #e8edf5;
  color: #1f2937;
  border-top-left-radius: 4px;
}

.bubble-right {
  background: #2563eb;
  color: #fff;
  border-top-right-radius: 4px;
}

.type-tag {
  margin-bottom: 6px;
}

.bubble-text {
  margin: 0;
  white-space: pre-line;
}

.bubble-image {
  width: 180px;
  max-width: 100%;
  border-radius: 8px;
  overflow: hidden;
}

/* 健康报告卡片（与工作台 ChatDetailDialog 同款） */
.health-card {
  width: 320px;
  max-width: 100%;
  background: #fff;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.08);
}

.health-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  background: #2563eb;
}

.health-card-title {
  font-size: 14px;
  font-weight: 700;
  color: #fff;
}

.health-card-sync {
  flex-shrink: 0;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.85);
}

.health-card-body {
  padding: 14px 16px 16px;
}

.health-card-image {
  width: 100%;
  margin-bottom: 12px;
  border-radius: 10px;
  overflow: hidden;
  cursor: zoom-in;
}

.health-card-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: #1f2937;
  white-space: pre-line;
}

.health-card-receipt {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid #eef0f4;
  font-size: 13px;
  font-weight: 600;
  color: #2563eb;
}
</style>
