<script setup>
import { onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { resolveFileUrl } from '@/utils/index.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: '请输入正文' },
  uploadHandler: { type: Function, default: null }
})

const emit = defineEmits(['update:modelValue'])

const editorRef = ref(null)
const fileInputRef = ref(null)
const uploading = ref(false)
defineExpose({ uploading })
const pendingMediaType = ref('IMAGE')
let savedRange = null
let lastEmittedValue = ''

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp']
const MEDIA_EXTENSIONS = [...IMAGE_EXTENSIONS, 'mp4']
const MAX_FILE_SIZE = 20 * 1024 * 1024

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function withDisplayUrls(html) {
  const template = document.createElement('template')
  template.innerHTML = String(html || '')
  template.content.querySelectorAll('[data-storage-url]').forEach((element) => {
    const storageUrl = element.getAttribute('data-storage-url')
    const attribute = element.tagName === 'A' ? 'href' : 'src'
    if (storageUrl) element.setAttribute(attribute, resolveFileUrl(storageUrl))
  })
  template.content.querySelectorAll('img[src^="/"], video[src^="/"], source[src^="/"], a[href^="/"]').forEach((element) => {
    const attribute = element.tagName === 'A' ? 'href' : 'src'
    const storageUrl = element.getAttribute(attribute)
    if (!storageUrl || storageUrl.startsWith('//')) return
    element.setAttribute('data-storage-url', storageUrl)
    element.setAttribute(attribute, resolveFileUrl(storageUrl))
  })
  return template.innerHTML
}

function focusEditor() {
  const editor = editorRef.value
  if (!editor) return
  editor.focus()
}

function saveSelection() {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return
  const range = selection.getRangeAt(0)
  if (editorRef.value?.contains(range.commonAncestorContainer)) {
    savedRange = range.cloneRange()
  }
}

function restoreSelection() {
  const editor = editorRef.value
  if (!editor) return
  focusEditor()
  if (!savedRange) {
    const range = document.createRange()
    range.selectNodeContents(editor)
    range.collapse(false)
    savedRange = range
  }
  const selection = window.getSelection()
  selection.removeAllRanges()
  selection.addRange(savedRange)
}

function emitContent() {
  const editor = editorRef.value
  if (!editor) return
  const clone = editor.cloneNode(true)
  clone.querySelectorAll('[data-storage-url]').forEach((element) => {
    const storageUrl = element.getAttribute('data-storage-url')
    const attribute = element.tagName === 'A' ? 'href' : 'src'
    if (storageUrl) element.setAttribute(attribute, storageUrl)
    element.removeAttribute('data-storage-url')
  })
  const html = clone.innerHTML
  lastEmittedValue = html
  emit('update:modelValue', html)
}

watch(
  () => props.modelValue,
  (value) => {
    if (!editorRef.value || value === lastEmittedValue) return
    editorRef.value.innerHTML = withDisplayUrls(value)
  }
)

onMounted(() => {
  if (editorRef.value) editorRef.value.innerHTML = withDisplayUrls(props.modelValue)
})

function execCommand(command, value = null) {
  restoreSelection()
  document.execCommand(command, false, value)
  emitContent()
  saveSelection()
}

async function insertLink() {
  saveSelection()
  const selection = window.getSelection()
  const selectedText = selection?.toString() || ''
  const url = window.prompt('请输入链接地址（http(s) 或 / 开头）')
  if (url === null) return
  const href = url.trim()
  if (!/^https?:\/\//i.test(href) && !href.startsWith('/')) {
    ElMessage.warning('链接仅支持 http(s) 地址或以 / 开头的路径')
    return
  }
  restoreSelection()
  const safeUrl = escapeHtml(href)
  const linkHtml = `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(selectedText || href)}</a>`
  document.execCommand('insertHTML', false, linkHtml)
  emitContent()
  saveSelection()
}

function openFilePicker(mediaType) {
  if (uploading.value) return
  pendingMediaType.value = mediaType
  saveSelection()
  if (fileInputRef.value) {
    fileInputRef.value.accept = mediaType === 'VIDEO' ? '.mp4' : '.jpg,.jpeg,.png,.gif,.webp'
    fileInputRef.value.value = ''
    fileInputRef.value.click()
  }
}

function normalizeUploadResult(result) {
  if (typeof result === 'string') return { url: result, mediaType: pendingMediaType.value }
  return {
    url: result?.url || result?.mediaUrl || '',
    mediaType: result?.mediaType || pendingMediaType.value
  }
}

async function handleFilesSelected(event) {
  const files = Array.from(event.target.files || [])
  if (!files.length) return
  const extensions = pendingMediaType.value === 'VIDEO' ? ['mp4'] : IMAGE_EXTENSIONS
  const validFiles = files.filter((file) => {
    const extension = file.name.split('.').pop()?.toLowerCase() || ''
    if (!extensions.includes(extension)) {
      ElMessage.warning(`${file.name} 格式不支持`)
      return false
    }
    if (file.size > MAX_FILE_SIZE) {
      ElMessage.warning(`${file.name} 超过 20MB`)
      return false
    }
    return true
  })
  if (!validFiles.length) return
  if (typeof props.uploadHandler !== 'function') {
    ElMessage.error('媒体上传方法未配置')
    return
  }
  uploading.value = true
  try {
    for (const file of validFiles) {
      const result = normalizeUploadResult(await props.uploadHandler(file, pendingMediaType.value))
      if (!result.url) throw new Error('上传成功但未返回文件地址')
      const storageUrl = result.url
      const displayUrl = resolveFileUrl(storageUrl)
      const safeStorageUrl = escapeHtml(storageUrl)
      const safeDisplayUrl = escapeHtml(displayUrl)
      const mediaHtml = result.mediaType === 'VIDEO'
        ? `<video src="${safeDisplayUrl}" data-storage-url="${safeStorageUrl}" controls preload="metadata"></video><p><br></p>`
        : `<img src="${safeDisplayUrl}" data-storage-url="${safeStorageUrl}" alt="${escapeHtml(file.name)}" /><p><br></p>`
      restoreSelection()
      document.execCommand('insertHTML', false, mediaHtml)
      emitContent()
      saveSelection()
    }
    ElMessage.success('媒体已上传并插入正文')
  } catch (error) {
    ElMessage.error(error?.message || '媒体上传失败')
  } finally {
    uploading.value = false
    event.target.value = ''
  }
}
</script>

<template>
  <div class="rich-text-editor" :class="{ 'is-uploading': uploading }">
    <div class="rich-text-toolbar">
      <button type="button" title="加粗" @mousedown.prevent="saveSelection" @click="execCommand('bold')"><strong>B</strong></button>
      <button type="button" title="斜体" @mousedown.prevent="saveSelection" @click="execCommand('italic')"><em>I</em></button>
      <button type="button" title="下划线" @mousedown.prevent="saveSelection" @click="execCommand('underline')"><u>U</u></button>
      <button type="button" title="删除线" @mousedown.prevent="saveSelection" @click="execCommand('strikeThrough')"><s>S</s></button>
      <span class="rich-text-divider"></span>
      <button type="button" title="标题" @mousedown.prevent="saveSelection" @click="execCommand('formatBlock', '<h3>')">标题</button>
      <button type="button" title="正文" @mousedown.prevent="saveSelection" @click="execCommand('formatBlock', '<p>')">正文</button>
      <button type="button" title="无序列表" @mousedown.prevent="saveSelection" @click="execCommand('insertUnorderedList')">• 列表</button>
      <button type="button" title="引用" @mousedown.prevent="saveSelection" @click="execCommand('formatBlock', '<blockquote>')">引用</button>
      <span class="rich-text-divider"></span>
      <button type="button" title="插入链接" @mousedown.prevent="saveSelection" @click="insertLink">链接</button>
      <button type="button" :disabled="uploading" @mousedown.prevent="saveSelection" @click="openFilePicker('IMAGE')">
        {{ uploading ? '上传中…' : '插入图片' }}
      </button>
      <button type="button" :disabled="uploading" @mousedown.prevent="saveSelection" @click="openFilePicker('VIDEO')">插入视频</button>
    </div>
    <div
      ref="editorRef"
      class="rich-text-content"
      contenteditable="true"
      :data-placeholder="placeholder"
      @focus="saveSelection"
      @keyup="saveSelection"
      @mouseup="saveSelection"
      @input="emitContent"
    ></div>
    <input ref="fileInputRef" class="rich-text-file-input" type="file" multiple @change="handleFilesSelected" />
    <div class="rich-text-help">支持 JPG、JPEG、PNG、GIF、WebP、MP4，单个文件不超过 20MB。</div>
  </div>
</template>

<style scoped>
.rich-text-editor {
  width: 100%;
  overflow: hidden;
  border: 1px solid #dcdfe6;
  border-radius: 6px;
  background: #fff;
}

.rich-text-editor:focus-within {
  border-color: var(--el-color-primary);
}

.rich-text-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 8px;
  border-bottom: 1px solid #e5e7eb;
  background: #f8fafc;
}

.rich-text-toolbar button {
  min-width: 30px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: #374151;
  cursor: pointer;
  font-size: 13px;
}

.rich-text-toolbar button:hover:not(:disabled) {
  border-color: #c7d2fe;
  background: #eef2ff;
  color: #2563eb;
}

.rich-text-toolbar button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.rich-text-divider {
  width: 1px;
  height: 18px;
  margin: 0 3px;
  background: #d8dee8;
}

.rich-text-content {
  min-height: 230px;
  max-height: 430px;
  overflow-y: auto;
  padding: 14px 16px;
  outline: none;
  color: #303133;
  font-size: 14px;
  line-height: 1.8;
}

.rich-text-content:empty::before {
  content: attr(data-placeholder);
  color: #a8abb2;
  pointer-events: none;
}

.rich-text-content :deep(p) {
  margin: 0 0 10px;
}

.rich-text-content :deep(h3) {
  margin: 14px 0 8px;
  font-size: 17px;
}

.rich-text-content :deep(blockquote) {
  margin: 10px 0;
  padding: 6px 12px;
  border-left: 3px solid #93c5fd;
  background: #f8fafc;
  color: #64748b;
}

.rich-text-content :deep(a) {
  color: #2563eb;
  text-decoration: underline;
}

.rich-text-content :deep(img),
.rich-text-content :deep(video) {
  display: block;
  max-width: 100%;
  max-height: 360px;
  margin: 10px auto;
  border-radius: 8px;
}

.rich-text-file-input {
  display: none;
}

.rich-text-help {
  padding: 7px 12px;
  border-top: 1px solid #eef0f4;
  color: #9ca3af;
  font-size: 12px;
}
</style>
