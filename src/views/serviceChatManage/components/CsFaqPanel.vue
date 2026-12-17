<script setup>
import { computed, ref, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import {
  getDictDiseases,
  getEnabledReplyTemplates,
  getReplyTemplatePage
} from '../../../api/index.js'
import { isMissing, safeParseJson } from '../../../utils/index.js'

const props = defineProps({
  disease: { type: String, default: '' },
  surgeryType: { type: String, default: '' }
})

const emit = defineEmits(['fill'])

const keyword = ref('')
const list = ref([])
const allTemplates = ref([])
const loading = ref(false)
const error = ref(false)
const activeId = ref('')
const selectedDisease = ref('')
const diseaseOptions = ref([])
let requestSeq = 0

// GET /reply-templates 文档返回数组，防御式兼容分页包装 { list }
const toArray = (res) => {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.list)) return res.list
  if (Array.isArray(res?.records)) return res.records
  return []
}

const parseQuestions = (raw) => {
  const parsed = safeParseJson(raw, [])
  return Array.isArray(parsed) ? parsed.filter((q) => !isMissing(q)) : []
}

const normalize = (raw) => ({
  ...raw,
  id: String(raw.id ?? ''),
  // ReplyTemplate：name 模板名称（左侧问题）、content 模板正文（右侧答案）、
  // questionsJson 触发问题、type（通用/按手术类型）、surgeryType 场景
  questionList: parseQuestions(raw.questionsJson)
})

const loadDiseaseOptions = async () => {
  const [dictResult, templateResult] = await Promise.allSettled([
    getDictDiseases(),
    getReplyTemplatePage({ status: 1, role: 'CS' })
  ])
  const names = []
  if (dictResult.status === 'fulfilled') {
    toArray(dictResult.value).forEach((item) => {
      if (item && typeof item === 'object') {
        names.push(item.name || item.diseaseName || item.label)
      } else {
        names.push(item)
      }
    })
  }
  if (templateResult.status === 'fulfilled') {
    allTemplates.value = toArray(templateResult.value).map(normalize)
  }
  diseaseOptions.value = names.filter((name) => !isMissing(name))
}

const fetchTemplates = async () => {
  const seq = ++requestSeq
  loading.value = true
  error.value = false
  try {
    const params = { terminal: 'PC', role: 'CS' }
    if (!isMissing(selectedDisease.value)) params.disease = selectedDisease.value.trim()
    const res = await getEnabledReplyTemplates(params)
    if (seq !== requestSeq) return
    list.value = toArray(res).map(normalize)
    activeId.value = list.value[0]?.id || ''
  } catch {
    if (seq !== requestSeq) return
    list.value = []
    activeId.value = ''
    error.value = true
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

const patientDisease = computed(() => props.disease || props.surgeryType || '')

watch(
  patientDisease,
  (value) => {
    selectedDisease.value = value || ''
  },
  { immediate: true }
)

watch(selectedDisease, () => fetchTemplates(), { immediate: true })

loadDiseaseOptions()

// 接口不支持关键字检索，在已加载的启用模板内按名称/正文/触发问题前端过滤
const filteredList = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return list.value
  return list.value.filter((item) => {
    const hay = [item.name, item.content, ...(item.questionList || [])]
      .join(' ')
      .toLowerCase()
    return hay.includes(kw)
  })
})

const choose = (item) => {
  activeId.value = String(item.id)
}

const current = computed(() => {
  return list.value.find((item) => item.id === activeId.value) ||
    allTemplates.value.find((item) => item.id === activeId.value) || null
})

const templateOptions = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  const matchedIds = new Set(filteredList.value.map((item) => item.id))
  const source = allTemplates.value.length ? allTemplates.value : filteredList.value
  return [...source]
    .filter((item) => {
      if (!kw) return true
      return [item.name, item.content, ...(item.questionList || [])].join(' ').toLowerCase().includes(kw)
    })
    .sort((a, b) => Number(matchedIds.has(b.id)) - Number(matchedIds.has(a.id)))
})

watch(filteredList, (rows) => {
  if (!rows.some((item) => item.id === activeId.value)) {
    activeId.value = rows[0]?.id || ''
  }
})

const fillInput = (item) => {
  if (!isMissing(item?.content)) emit('fill', item.content)
}
</script>

<template>
  <div v-loading="loading" class="faq-panel">
    <div class="faq-filters">
      <label class="filter-field">
        <span>疾病</span>
        <el-select
          v-model="selectedDisease"
          class="full-width"
          filterable
          clearable
          placeholder="全部疾病"
        >
          <el-option v-for="disease in diseaseOptions" :key="disease" :label="disease" :value="disease" />
        </el-select>
      </label>
      <label class="filter-field">
        <span>模板</span>
        <el-select
          v-model="activeId"
          class="full-width"
          filterable
          :disabled="!templateOptions.length"
          placeholder="请选择模板"
        >
          <el-option v-for="item in templateOptions" :key="item.id" :label="item.name" :value="item.id" />
        </el-select>
      </label>
    </div>
    <div class="faq-search">
      <el-icon><Search /></el-icon>
      <input v-model.trim="keyword" type="text" placeholder="检索常用回复..." />
    </div>

    <div v-if="error" class="block-error" @click="fetchTemplates">常用回复加载失败，点击重试</div>

    <template v-else>
      <div v-if="filteredList.length" class="faq-body">
        <div class="faq-questions">
          <button
            v-for="item in filteredList"
            :key="item.id"
            type="button"
            class="faq-question"
            :class="{ active: current?.id === item.id }"
            @click="choose(item)"
          >
            {{ item.name }}
          </button>
        </div>
        <div class="faq-answer">
          <template v-if="current">
            <div class="answer-tags">
              <el-tag v-if="current.type" size="small" effect="plain">
                {{ current.type }}
              </el-tag>
              <el-tag v-if="current.surgeryType" size="small" type="info" effect="plain">
                {{ current.surgeryType }}
              </el-tag>
            </div>
            <p class="answer-text">{{ current.content }}</p>
            <ul v-if="current.questionList.length" class="similar-list">
              <li v-for="(q, i) in current.questionList" :key="i">{{ q }}</li>
            </ul>
            <el-button v-can="'chat:template:use'" type="primary" size="small" class="fill-btn" @click="fillInput(current)">
              填入输入框
            </el-button>
          </template>
          <el-empty v-else description="请选择左侧问题" :image-size="60" />
        </div>
      </div>
      <el-empty v-else description="暂无常用回复" :image-size="70" class="faq-empty" />
    </template>
  </div>
</template>

<style scoped>
.faq-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  min-height: 360px;
}

.faq-filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.filter-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  font-size: 12px;
  color: #64748b;
}

.full-width {
  width: 100%;
}

.faq-search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #f8fafc;
}

.faq-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 13px;
}

.faq-body {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  flex: 1;
  min-height: 0;
}

.faq-questions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
}

.faq-question {
  padding: 9px 12px;
  border: 1px solid #e8edf5;
  border-radius: 8px;
  background: #fff;
  font-size: 12px;
  color: #334155;
  text-align: left;
  cursor: pointer;
}

.faq-question.active {
  border-color: #2563eb;
  background: #eff6ff;
  color: #1d4ed8;
}

.faq-answer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 8px;
  background: #f8fafc;
  overflow-y: auto;
}

.answer-tags {
  display: flex;
  gap: 6px;
}

.answer-text {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: #475569;
  white-space: pre-line;
}

.similar-list {
  margin: 0;
  padding-left: 16px;
  font-size: 12px;
  color: #64748b;
}

.fill-btn {
  align-self: flex-start;
}

.faq-empty {
  padding: 30px 0;
}

.block-error {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 160px;
  color: #ef4444;
  font-size: 13px;
  cursor: pointer;
}
</style>
