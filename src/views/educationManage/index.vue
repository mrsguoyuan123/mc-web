<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  createAppArticles,
  deleteAppArticlesById,
  getAppArticlesAll,
  getDictDepartments,
  updateAppArticlesFirstEducationById,
  updateAppArticlesById,
  uploadAppArticlesMedia
} from '../../api/index.js'
import { formatDate, resolveFileUrl } from '../../utils/index.js'
import RichTextEditor from '../../components/RichTextEditor.vue'

const ARTICLE_TYPE = 'ARTICLE'
const SUMMARY_PREFIX = '【摘要】'
const FALLBACK_OPERATOR = '运营管理员'
const DEFAULT_SORT = 9999
const COVER_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif']
const MAX_COVER_SIZE = 20 * 1024 * 1024

const toList = (res) => (Array.isArray(res) ? res : res?.list || [])

const groupKeyOf = (article) => String(article?.departmentId ?? '0')

const sortNumberOf = (article) => {
  const value = Number(article?.sortNo)
  return Number.isFinite(value) ? value : DEFAULT_SORT
}

function today() {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function stripHtml(content = '') {
  return String(content)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseContent(content = '') {
  const text = String(content || '')
  if (!text.startsWith(SUMMARY_PREFIX)) return { summary: '', body: text }
  const rest = text.slice(SUMMARY_PREFIX.length)
  const index = rest.indexOf('\n\n')
  if (index < 0) return { summary: rest.trim(), body: '' }
  return {
    summary: rest.slice(0, index).trim(),
    body: rest.slice(index + 2)
  }
}

function toContent(summary, body) {
  return `${SUMMARY_PREFIX}${String(summary || '').trim()}\n\n${String(body || '').trim()}`
}

function getArticleSummary(article) {
  const parsed = parseContent(article?.content)
  if (parsed.summary) return parsed.summary
  const plain = stripHtml(parsed.body)
  if (!plain) return '暂无摘要'
  return plain.length > 60 ? `${plain.slice(0, 60)}…` : plain
}

function getArticleBody(article) {
  return parseContent(article?.content).body || '暂无正文'
}

function pickFirstOfEachGroup(articles = []) {
  const best = new Map()
  articles
    .filter((article) => article.enabled === 1)
    .forEach((article) => {
      const key = groupKeyOf(article)
      const current = best.get(key)
      if (!current || sortNumberOf(article) < sortNumberOf(current)) {
        best.set(key, article)
      }
    })
  return [...best.values()].sort((a, b) => {
    const sortDiff = sortNumberOf(a) - sortNumberOf(b)
    if (sortDiff !== 0) return sortDiff
    return groupKeyOf(a).localeCompare(groupKeyOf(b), 'zh-CN', { numeric: true })
  })
}

function departmentNameOf(article, map) {
  return map?.get(groupKeyOf(article)) || '未分类'
}

function buildArticlePayload(form, original) {
  const origin = { ...(original || {}) }
  delete origin.id
  delete origin.firstEducation
  return {
    ...origin,
    type: ARTICLE_TYPE,
    title: form.title.trim(),
    departmentId: form.departmentId ? String(form.departmentId) : null,
    surgeryType: form.surgeryType?.trim() || null,
    content: toContent(form.summary, form.body),
    coverUrl: form.coverUrl.trim(),
    sortNo: Number(form.sortNo) || 0,
    enabled: Number(form.enabled) === 0 ? 0 : 1,
    publishDate: form.publishDate || today()
  }
}

function isFirstEducation(article) {
  return article?.firstEducation === true || article?.firstEducation === 1 || article?.firstEducation === '1'
}

function createEmptyForm() {
  return {
    id: '',
    title: '',
    departmentId: '',
    surgeryType: '',
    summary: '',
    body: '',
    coverUrl: '',
    sortNo: 1,
    enabled: 1,
    publishDate: today()
  }
}

function formFromArticle(article) {
  const parsed = parseContent(article.content)
  return {
    id: String(article.id || ''),
    title: article.title || '',
    departmentId:
      article.departmentId === null || article.departmentId === undefined ? '' : String(article.departmentId),
    surgeryType: article.surgeryType || '',
    summary: parsed.summary,
    body: parsed.body,
    coverUrl: article.coverUrl || '',
    sortNo: article.sortNo ?? 1,
    enabled: Number(article.enabled) === 0 ? 0 : 1,
    publishDate: article.publishDate || today()
  }
}

function validateCover(_rule, value, callback) {
  const url = String(value || '').trim()
  if (!url) {
    callback(new Error('请填写或上传封面图片 URL'))
  } else if (!/^https?:\/\//i.test(url) && (!url.startsWith('/') || url.startsWith('//'))) {
    callback(new Error('请输入 http(s) 地址或以 / 开头的文件路径'))
  } else if (/\.svg(?:\?|#|$)/i.test(url)) {
    callback(new Error('建议使用 png、jpg 等小程序兼容图片，不使用 svg'))
  } else {
    callback()
  }
}

function validateBody(_rule, value, callback) {
  const template = document.createElement('template')
  template.innerHTML = String(value || '')
  const hasText = Boolean(template.content.textContent?.trim())
  const hasMedia = Boolean(template.content.querySelector('img, video'))
  if (!hasText && !hasMedia) callback(new Error('请输入宣教正文'))
  else callback()
}

function buildPreviewModel(form, map) {
  const departmentId = form.departmentId ? String(form.departmentId) : '0'
  return {
    ...form,
    id: form.id || 'preview',
    type: ARTICLE_TYPE,
    departmentName: map.get(departmentId) || '未分类',
    content: `${SUMMARY_PREFIX}${form.summary}\n\n${form.body}`
  }
}
// ===== 列表与字典状态 =====
const loading = ref(false)
const saving = ref(false)
const togglingId = ref('')
const articles = ref([])
const departments = ref([])
const keyword = ref('')
const filterDepartmentId = ref('')

const deptMap = computed(() => new Map(departments.value.map((item) => [String(item.id), item.name])))
// const firstArticles = computed(() => pickFirstOfEachGroup(articles.value))
const firstArticles = computed(() => articles.value)


const departmentFilters = computed(() => {
  const list = departments.value.map((item) => ({ id: String(item.id), name: item.name }))
  if (articles.value.some((article) => !article.departmentId)) {
    list.unshift({ id: '0', name: '未分类' })
  }
  return list
})

const filteredFirstArticles = computed(() => {
  const word = keyword.value.trim().toLowerCase()
  const departmentId = filterDepartmentId.value
  return firstArticles.value.filter((article) => {
    if (departmentId && groupKeyOf(article) !== String(departmentId)) return false
    if (!word) return true
    const title = String(article.title || '').toLowerCase()
    const summary = getArticleSummary(article).toLowerCase()
    const department = departmentNameOf(article, deptMap.value).toLowerCase()
    const surgeryType = String(article.surgeryType || '').toLowerCase()
    return [title, summary, department, surgeryType].some((value) => value.includes(word))
  })
})

const stats = computed(() => [
  { label: '宣教文章', value: articles.value.length, icon: 'Document' },
  { label: '术后分类', value: firstArticles.value.length, icon: 'Grid' },
  { label: '展示中文章', value: articles.value.filter((item) => Number(item.enabled) === 1).length, icon: 'View' },
  { label: '停用文章', value: articles.value.filter((item) => Number(item.enabled) === 0).length, icon: 'Hide' }
])
async function fetchAll() {
  loading.value = true
  try {
    const [articleRes, departmentRes] = await Promise.all([
      getAppArticlesAll({ type: ARTICLE_TYPE }),
      getDictDepartments({})
    ])
    articles.value = toList(articleRes)
    departments.value = toList(departmentRes)
  } catch (error) {
    articles.value = []
    departments.value = []
    ElMessage.error(error?.message || '宣教内容加载失败')
  } finally {
    loading.value = false
  }
}

function resetFilters() {
  keyword.value = ''
  filterDepartmentId.value = ''
}

async function saveArticle(form, original) {
  saving.value = true
  try {
    const payload = buildArticlePayload(form, original)
    if (original?.id) {
      await updateAppArticlesById(String(original.id), payload)
      ElMessage.success('宣教内容已更新')
    } else {
      await createAppArticles(payload)
      ElMessage.success('宣教内容已新增')
    }
    await fetchAll()
    return true
  } catch (error) {
    ElMessage.error(error?.message || '保存失败')
    return false
  } finally {
    saving.value = false
  }
}

async function toggleEnabled(row, value) {
  if (togglingId.value) return
  togglingId.value = String(row.id)
  try {
    const payload = { ...row, enabled: value ? 1 : 0 }
    delete payload.firstEducation
    await updateAppArticlesById(String(row.id), payload)
    ElMessage.success(value ? '已开启展示' : '已关闭展示')
    await fetchAll()
  } catch (error) {
    ElMessage.error(error?.message || '状态更新失败')
  } finally {
    togglingId.value = ''
  }
}

const firstEducationSavingId = ref('')

async function toggleFirstEducation(row) {
  const nextValue = !isFirstEducation(row)
  if (nextValue && !String(row.surgeryType || '').trim()) {
    ElMessage.warning('请先编辑并填写与患者档案一致的具体术式，再设为首位宣教')
    return
  }
  try {
    await ElMessageBox.confirm(
      nextValue
        ? `确定将“${row.title}”设为该术式的唯一首位宣教吗？同术式原有首位文章将自动替换。`
        : `确定取消“${row.title}”的首位宣教标识吗？取消后仍按原排序规则展示。`,
      nextValue ? '设为首位宣教？' : '取消首位宣教？',
      { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  firstEducationSavingId.value = String(row.id)
  try {
    await updateAppArticlesFirstEducationById(String(row.id), nextValue)
    ElMessage.success(nextValue ? '已设为首位宣教' : '已取消首位宣教')
    await fetchAll()
  } catch (error) {
    ElMessage.error(error?.message || '首位宣教设置失败')
  } finally {
    firstEducationSavingId.value = ''
  }
}

async function removeArticle(row) {
  try {
    await ElMessageBox.confirm(
      `将删除“${row.title}”。删除后小程序将不再展示这条宣教内容。`,
      '删除宣教内容？',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch {
    return false
  }
  try {
    await deleteAppArticlesById(String(row.id))
    ElMessage.success('宣教内容已删除')
    await fetchAll()
    return true
  } catch (error) {
    ElMessage.error(error?.message || '删除失败')
    return false
  }
}

// ===== 弹窗与表单状态 =====
const articleDialogVisible = ref(false)
const editingArticle = ref(null)
const previewVisible = ref(false)
const previewRow = ref(null)
const uploadingCover = ref(false)
const richTextRef = ref(null)
const formRef = ref()
const form = reactive(createEmptyForm())

const formRules = {
  title: [{ required: true, message: '请输入宣教标题', trigger: 'blur' }],
  summary: [{ required: true, message: '请输入宣教摘要', trigger: 'blur' }],
  coverUrl: [{ required: true, validator: validateCover, trigger: 'change' }],
  body: [{ required: true, validator: validateBody, trigger: 'change' }]
}

const isEdit = computed(() => Boolean(editingArticle.value?.id))
const dialogTitle = computed(() => (isEdit.value ? '编辑首位宣教内容' : '新增首位宣教内容'))

watch(
  editingArticle,
  (article) => {
    Object.assign(form, article ? formFromArticle(article) : createEmptyForm())
    nextTick(() => formRef.value?.clearValidate())
  }
)

const previewModel = computed(() => {
  if (!previewRow.value) return null
  if (previewRow.value.body !== undefined || previewRow.value.summary !== undefined) {
    return {
      ...previewRow.value,
      departmentName: previewRow.value.departmentName || departmentNameOf(previewRow.value, deptMap.value)
    }
  }
  return {
    ...previewRow.value,
    departmentName: departmentNameOf(previewRow.value, deptMap.value),
    summary: getArticleSummary(previewRow.value),
    body: getArticleBody(previewRow.value)
  }
})

const previewTitle = computed(() => previewModel.value?.title || '未命名宣教')
const previewDeptName = computed(() => previewModel.value?.departmentName || '未分类')
const previewSummary = computed(() => previewModel.value?.summary || '暂无摘要')
const previewBody = computed(() => previewModel.value?.body || getArticleBody(previewModel.value || {}))
const previewDate = computed(() => formatDate(previewModel.value?.publishDate))

function openAddDialog() {
  editingArticle.value = null
  Object.assign(form, createEmptyForm())
  articleDialogVisible.value = true
}

function openEditDialog(row) {
  editingArticle.value = row
  Object.assign(form, formFromArticle(row))
  articleDialogVisible.value = true
}

function openPreview(row) {
  previewRow.value = row
  previewVisible.value = true
}

function openFormPreview() {
  previewRow.value = buildPreviewModel(form, deptMap.value)
  previewVisible.value = true
}

function handleBodyChange() {
  if (!formRef.value) return
  Promise.resolve(formRef.value.validateField('body')).catch(() => {})
}

async function handleCoverUpload(option) {
  const file = option?.file
  if (!file) return ''
  const ext = file.name.split('.').pop()?.toLowerCase() || ''
  if (!COVER_EXTENSIONS.includes(ext)) {
    ElMessage.warning('封面仅支持 png、jpg、jpeg、webp、gif 格式')
    return ''
  }
  if (file.size > MAX_COVER_SIZE) {
    ElMessage.warning('封面图片不能超过 20MB')
    return ''
  }
  uploadingCover.value = true
  try {
    const result = await uploadAppArticlesMedia(file)
    ElMessage.success('封面已上传')
    const url = typeof result === 'string' ? result : result?.url || ''
    if (!url) throw new Error('上传成功但未返回封面地址')
    form.coverUrl = url
    return url
  } catch (error) {
    ElMessage.error(error?.message || '封面上传失败')
    return ''
  } finally {
    uploadingCover.value = false
  }
}

async function handleSave() {
  if (uploadingCover.value) {
    ElMessage.warning('封面仍在上传，请稍候')
    return
  }
  if (richTextRef.value?.uploading) {
    ElMessage.warning('正文媒体仍在上传，请稍候')
    return
  }
  try {
    await formRef.value.validate()
  } catch {
    return
  }
  const ok = await saveArticle({ ...form }, { ...(editingArticle.value || {}) })
  if (ok) articleDialogVisible.value = false
}

onMounted(fetchAll)
</script>
<template>
  <div class="edu-page" v-loading="loading">
    <div class="edu-page-header">
      <div>
        <h1>宣教管理</h1>
        <p>维护小程序用户首页“术后健康知识库”中，各术后分类排在第一位展示的宣教内容。</p>
      </div>
      <el-button v-can="'miniapp:banner:create'" type="primary" @click="openAddDialog">
        <el-icon>
          <Plus />
        </el-icon>新增宣教
      </el-button>
    </div>

    <div class="rule-banner">
      <div class="flex-start blue-dark">
        <el-icon style="margin-right: 5px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
            stroke-linejoin="round" color="#0d3bbc">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          </svg>
        </el-icon>
        <div>首位展示规则</div>
      </div>
      <div>
        小程序会根据用户的手术类型自动匹配对应分类。这里维护的内容将作为该分类的第一条宣教卡片展示；关闭启用后，小程序不再展示该分类的首位宣教。
      </div>
    </div>

    <div v-loading="loading">
      <!-- <div class="edu-section-head">
        <div>
          <div class="edu-section-title">
            <el-icon><Files /></el-icon>
            四宫格首位宣教
            <el-tag size="small">{{ filteredFirstArticles.length }}</el-tag>
          </div>
        </div>
        <el-tooltip content="同一科室启用文章中 sortNo 最小的一条成为首位宣教" placement="top">
          <span class="edu-section-note">首位规则：启用且排序号最小</span>
        </el-tooltip>
      </div> -->

      <div v-if="filteredFirstArticles.length" class="edu-card-grid">
        <article v-for="(article, index) in filteredFirstArticles" :key="String(article.id)" class="edu-article-card">
          <div class="edu-card-cover" :class="`tone-${index % 4}`">
            <el-image v-if="article.coverUrl" :src="resolveFileUrl(article.coverUrl)" fit="cover">
              <template #error>
                <div class="edu-cover-fallback">
                  <el-icon>
                    <Picture />
                  </el-icon>
                  <span>封面暂不可用</span>
                </div>
              </template>
            </el-image>
            <div v-else class="edu-cover-fallback">
              <el-icon>
                <FirstAidKit />
              </el-icon>
              <span>术后健康宣教</span>
            </div>
            <div v-if="isFirstEducation(article)" class="edu-first-badge">首位宣教</div>

          </div>

          <div class="edu-card-body">
            <div class="edu-card-head">
              <el-tag class="edu-dept-tag" type="primary">{{ departmentNameOf(article, deptMap) }}</el-tag>
              <el-tag v-if="article.surgeryType" size="small">{{ article.surgeryType }}</el-tag>
              <el-tag type='success' v-if="article.enabled == 1" size="small">展示中</el-tag>

            </div>

            <h3 class="edu-card-title" :title="article.title">{{ article.title || '未命名宣教' }}</h3>
            <p class="edu-card-summary">{{ getArticleSummary(article) }}</p>

            <div class="edu-meta-row">
              <span>{{ article.author }}</span>
              <span>更新于 {{ formatDate(article.updateTime) }}</span>
            </div>

            <div class="edu-card-footer">
              <div class="edu-switch-line">
                <el-switch :model-value="Number(article.enabled) === 1" :loading="togglingId === String(article.id)"
                  @change="(value) => toggleEnabled(article, value)" />
                <span>小程序展示</span>
              </div>

              <div class="edu-card-actions">


                <el-button class="btn-mini" type="" size="mini" @click="openPreview(article)">
                  <el-icon style="font-size: 15px;">
                    <View />
                  </el-icon><span>预览</span>
                </el-button>

                <el-button v-can="'miniapp:banner:update'" class="btn-mini" type="primary" @click="openEditDialog(article)">
                  <el-icon style="font-size: 15px;">
                    <EditPen />
                  </el-icon><span>编辑</span>
                </el-button>

                <el-button v-can="'miniapp:banner:update'" class="btn-mini" :type="isFirstEducation(article) ? 'warning' : 'success'"
                  :loading="firstEducationSavingId === String(article.id)" @click="toggleFirstEducation(article)">
                  <span>{{ isFirstEducation(article) ? '取消首位' : '设为首位' }}</span>
                </el-button>

                <el-button v-can="'miniapp:banner:delete'" class="btn-mini" type="danger" @click="removeArticle(article)">
                  <el-icon style="font-size: 15px;">
                    <Delete />
                  </el-icon><span>删除</span>
                </el-button>

              </div>
            </div>
            <div class="font-12 font-info">分组 ID：{{ groupKeyOf(article) }} · 排序号 {{ article.sortNo ?? 9999 }}</div>
          </div>
        </article>
      </div>

      <div v-else class="edu-empty">
        <el-empty description="暂无符合条件的首位宣教">
          <el-button v-can="'miniapp:banner:create'" type="primary" @click="openAddDialog">
            <el-icon>
              <Plus />
            </el-icon>新增宣教
          </el-button>
        </el-empty>
      </div>
    </div>

    <!-- 新增 / 编辑宣教 -->
    <el-dialog v-model="articleDialogVisible" :title="dialogTitle" width="780px" class="edu-article-dialog">
      <el-form ref="formRef" :model="form" :rules="formRules" label-position="top">
        <div class="edu-form-grid">
          <el-form-item label="术后分类" prop="departmentId">
            <el-select v-model="form.departmentId" class="edu-full" clearable filterable placeholder="不选则进入未分类">
              <el-option v-for="item in departments" :key="String(item.id)" :label="item.name"
                :value="String(item.id)" />
            </el-select>
          </el-form-item>

          <el-form-item label="小程序展示状态">
            <div class="edu-switch-field">
              <el-switch v-model="form.enabled" :active-value="1" :inactive-value="0" />
              <span>{{ form.enabled === 1 ? '展示中' : '已关闭' }}</span>
            </div>
          </el-form-item>

          <el-form-item label="术式（设为首位时必填）">
            <el-input v-model="form.surgeryType" placeholder="请输入与患者档案一致的具体术式" />
          </el-form-item>

          <!--
          <el-form-item label="排序号">
            <el-input-number v-model="form.sortNo" :min="0" controls-position="right" class="edu-full" />
          </el-form-item>
          -->
        </div>

        <el-form-item label="宣教标题 *" prop="title">
          <el-input v-model="form.title" maxlength="80" show-word-limit placeholder="请输入宣教标题" />
        </el-form-item>

        <el-form-item label="宣教摘要 *" prop="summary">
          <el-input v-model="form.summary" type="textarea" :rows="3" maxlength="120" show-word-limit
            placeholder="请填写摘要" />
        </el-form-item>

        <el-form-item label="封面图片 URL *" prop="coverUrl">
          <div class="edu-upload-row">
            <el-input v-model="form.coverUrl" placeholder="https://example.com/cover.jpg 或 /files/education/cover.jpg" />
            <el-upload :show-file-list="false" :http-request="handleCoverUpload" accept=".png,.jpg,.jpeg,.webp,.gif">
              <el-button v-can="isEdit ? 'miniapp:banner:update' : 'miniapp:banner:create'" :loading="uploadingCover">
                <el-icon><Upload /></el-icon>上传封面
              </el-button>
            </el-upload>
          </div>
        </el-form-item>

        <el-image v-if="form.coverUrl" :src="resolveFileUrl(form.coverUrl)" fit="cover" class="edu-cover-preview">
          <template #error>
            <div class="edu-cover-fallback edu-cover-fallback-flat">封面加载失败，请检查 URL</div>
          </template>
        </el-image>

        <el-form-item label="宣教正文 *" prop="body">
          <RichTextEditor ref="richTextRef" v-model="form.body" :upload-handler="uploadAppArticlesMedia"
            placeholder="请输入宣教正文，可插入图片或视频" @update:model-value="handleBodyChange" />
        </el-form-item>

        <!-- <el-form-item label="发布日期">
          <el-date-picker
            v-model="form.publishDate"
            type="date"
            class="edu-full"
            value-format="YYYY-MM-DD"
            placeholder="选择发布日期"
          />
        </el-form-item> -->
      </el-form>

      <template #footer>
        <!-- <el-button @click="openFormPreview">
          <el-icon><View /></el-icon>预览
        </el-button> -->
        <el-button @click="articleDialogVisible = false">取消</el-button>
        <el-button v-can="isEdit ? 'miniapp:banner:update' : 'miniapp:banner:create'" type="primary" :loading="saving" @click="handleSave">
          {{ isEdit ? '保存修改' : '确认新增' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 小程序效果预览 -->
    <el-dialog v-model="previewVisible" width="400px" class="edu-preview-dialog" title="小程序卡片预览">
      <div v-if="previewModel" class="mini-card-preview">
        <div class="mini-card-left">
          <div class="mini-card-cover">
            <img v-if="previewModel.coverUrl" :src="resolveFileUrl(previewModel.coverUrl)" alt="宣教封面" />
            <div v-else class="mini-card-fallback">
              <el-icon>
                <FirstAidKit />
              </el-icon>
              <span>术后健康宣教</span>
            </div>
          </div>
        </div>
        <div class="mini-card-right">
          <el-tag type="primary" class="mini-dept-tag">{{ previewDeptName }}</el-tag>
          <h3 class="mini-card-title">{{ previewTitle }}</h3>
          <p class="mini-card-summary">{{ previewSummary }}</p>
        </div>
      </div>
      <template #footer>
        <el-button @click="previewVisible = false">关闭预览</el-button>
      </template>
    </el-dialog>

  </div>
</template>
<style scoped>
.edu-page {
  --el-color-primary: #2563eb;
  color: #1f2937;
}

.edu-page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
}

.edu-page-header h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
}

.edu-page-header p {
  margin: 8px 0 0;
  font-size: 13px;
  color: #9ca3af;
}

.edu-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  margin: 22px 0 18px;
}

.edu-stat-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px 20px;
  background: #fff;
  border: 1px solid #eef0f4;
  border-radius: 10px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
}

.edu-stat-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 10px;
  font-size: 20px;
}

.edu-stat-icon.is-0 {
  color: #2563eb;
  background: #e8f1ff;
}

.edu-stat-icon.is-1 {
  color: #0f766e;
  background: #ccfbf1;
}

.edu-stat-icon.is-2 {
  color: #16a34a;
  background: #dcfce7;
}

.edu-stat-icon.is-3 {
  color: #d97706;
  background: #ffedd5;
}

.edu-stat-card strong {
  display: block;
  font-size: 26px;
  line-height: 1.1;
}

.edu-stat-card span {
  display: block;
  margin-top: 6px;
  font-size: 13px;
  color: #6b7280;
}

.edu-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 20px;
  background: #fff;
  border: 1px solid #eef0f4;
  border-radius: 10px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
}

.edu-toolbar .el-input,
.edu-toolbar .el-select {
  width: 220px;
}

.edu-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 22px 0 14px;
}

.edu-section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 700;
}

.edu-section-note {
  font-size: 13px;
  color: #9ca3af;
}

.edu-card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.edu-article-card {
  overflow: hidden;
  background: #fff;
  border: 1px solid #eef0f4;
  border-radius: 10px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
}

.edu-card-cover {
  position: relative;
  height: 148px;
  overflow: hidden;
}

.edu-card-cover.tone-0 {
  background: linear-gradient(135deg, #1d4ed8, #38bdf8);
}

.edu-card-cover.tone-1 {
  background: linear-gradient(135deg, #0f766e, #2dd4bf);
}

.edu-card-cover.tone-2 {
  background: linear-gradient(135deg, #b45309, #fbbf24);
}

.edu-card-cover.tone-3 {
  background: linear-gradient(135deg, #be123c, #fb7185);
}

.edu-card-cover .el-image,
.edu-cover-fallback {
  width: 100%;
  height: 100%;
}

.edu-cover-fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: rgba(255, 255, 255, 0.9);
}

.edu-cover-fallback .el-icon {
  font-size: 34px;
}

.edu-first-badge {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 4px 9px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.72);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
}

.edu-card-body {
  padding: 16px;
}

.edu-card-head {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  margin-bottom: 10px;
}

.edu-dept-tag {
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.edu-card-title {
  margin: 0;
  overflow: hidden;
  color: #111827;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.edu-card-summary {
  height: 42px;
  margin: 10px 0 12px;
  overflow: hidden;
  color: #6b7280;
  font-size: 13px;
  line-height: 1.6;
}

.edu-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 14px;
  font-size: 12px;
  color: #9ca3af;
}

.edu-meta-row span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.edu-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 14px;
  border-top: 1px solid #f1f3f7;
}

.edu-switch-line {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #4b5563;
  font-size: 12px;
}

.edu-card-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.edu-empty {
  padding: 46px 20px;
  background: #fff;
  border: 1px dashed #dbe3ef;
  border-radius: 10px;
}

.edu-form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 18px;
}

.edu-full {
  width: 100%;
}

.edu-upload-row {
  display: flex;
  gap: 10px;
  width: 100%;
}

.edu-cover-preview {
  width: 100%;
  height: 190px;
  margin: -6px 0 18px;
  overflow: hidden;
  border-radius: 10px;
  background: #f3f4f6;
}

.edu-cover-preview .el-image {
  width: 100%;
  height: 100%;
}

.edu-switch-field {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 32px;
  color: #4b5563;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  width: 100%;
  padding: 0 10px
}

.edu-preview-dialog .el-dialog__body {
  background: #f3f6fb;
}

.edu-phone {
  width: 360px;
  max-width: 100%;
  margin: 0 auto;
  overflow: hidden;
  background: #fff;
  border-radius: 18px;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);
}

.edu-phone-cover {
  position: relative;
  height: 210px;
  background: linear-gradient(135deg, #1d4ed8, #38bdf8);
}

.edu-phone-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.edu-phone-body {
  padding: 20px;
}

.edu-phone-title {
  margin: 0 0 10px;
  font-size: 20px;
  font-weight: 700;
}

.edu-phone-summary {
  margin: 0 0 14px;
  color: #4b5563;
  font-size: 14px;
  line-height: 1.8;
}

.edu-phone-content {
  max-height: 230px;
  overflow: auto;
  color: #374151;
  font-size: 14px;
  line-height: 1.9;
  white-space: pre-wrap;
}

.edu-phone-meta {
  display: flex;
  justify-content: space-between;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid #f1f3f7;
  color: #9ca3af;
  font-size: 12px;
}

@media (max-width: 1280px) {
  .edu-card-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .edu-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .edu-form-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {

  .edu-page-header,
  .edu-section-head,
  .edu-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .edu-stats,
  .edu-card-grid {
    grid-template-columns: 1fr;
  }

  .edu-toolbar .el-input,
  .edu-toolbar .el-select {
    width: 100%;
  }
}

.mini-card-preview {
  display: flex;
  gap: 16px;
  padding: 16px;
  background: #fff;
  border-radius: 16px;
  border: 1px solid #eee;
  box-shadow: 0 1px 4px 0 #eee;
}

.mini-card-left {
  flex-shrink: 0;
}

.mini-card-cover {
  width: 80px;
  height: 80px;
  border-radius: 14px;
  overflow: hidden;
  background: linear-gradient(135deg, #d946ef, #7c3aed);
}

.mini-card-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.mini-card-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #fff;
  gap: 6px;
}

.mini-card-fallback .el-icon {
  font-size: 28px;
}

.mini-card-right {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mini-dept-tag {
  align-self: flex-start;
}

.mini-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #111827;
  line-height: 1.4;
}

.mini-card-summary {
  margin: 0;
  font-size: 13px;
  color: #6b7280;
  line-height: 1.6;
}

/* 删掉旧的 edu-phone、edu-phone-cover、edu-phone-body 等不需要的样式 */

/* 表单内封面加载失败的扁平兜底（区别于深色封面占位） */
.edu-cover-fallback-flat {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  color: #9ca3af;
  background: #f3f4f6;
}

.btn-mini {
  display: flex;
  gap: 5px;
  align-items: center;
  height: 25px;
  padding: 0 10px;

}
</style>
