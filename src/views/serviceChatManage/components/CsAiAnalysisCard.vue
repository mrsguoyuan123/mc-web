<script setup>
import { computed, ref, watch } from 'vue'
import { Aim, ChatLineSquare, CircleCheck, DataAnalysis, QuestionFilled } from '@element-plus/icons-vue'
import { getConversationAiAnalysisById } from '../../../api/index.js'
import { isMissing } from '../../../utils/index.js'

const props = defineProps({
  conversationId: { type: [String, Number], default: '' }
})

const analysis = ref(null)
const loading = ref(false)
const error = ref(false)

const fetchAnalysis = async (id) => {
  loading.value = true
  error.value = false
  analysis.value = null
  try {
    analysis.value = await getConversationAiAnalysisById(id)
  } catch {
    analysis.value = null
    error.value = true
  } finally {
    loading.value = false
  }
}

watch(
  () => props.conversationId,
  (id) => {
    if (id) fetchAnalysis(String(id))
  },
  { immediate: true }
)

const pickList = (data, keys) => {
  for (const key of keys) {
    const value = data?.[key]
    if (Array.isArray(value)) {
      return value.filter((item) => !isMissing(item))
    }
  }
  return []
}

const historyList = computed(() =>
  pickList(analysis.value, ['consultHistory', 'consultationHistory', 'historyRecords', 'history'])
)
const questionList = computed(() =>
  pickList(analysis.value, ['suggestedQuestions', 'recommendQuestions', 'questions'])
)
const actionList = computed(() =>
  pickList(analysis.value, ['suggestedActions', 'recommendActions', 'actions'])
)

const formatHistoryItem = (item) => {
  if (item && typeof item === 'object') {
    const date = item.date || item.time || item.consultDate || item.createTime || ''
    const text = item.content || item.text || item.title || item.summary || ''
    return date ? `${date}：${text}` : String(text)
  }
  return String(item)
}

const formatActionItem = (item) => {
  if (item && typeof item === 'object') {
    return item.content || item.text || item.title || item.action || ''
  }
  return String(item)
}

const hasAnyData = computed(
  () => historyList.value.length || questionList.value.length || actionList.value.length
)
</script>

<template>
  <section v-loading="loading" class="ai-analysis-card">
    <div class="analysis-head">
      <span class="head-icon"><el-icon><DataAnalysis /></el-icon></span>
      <strong>AI详细分析</strong>
      <el-tag
        v-if="analysis?.source === 'MOCK'"
        size="small"
        type="warning"
        effect="plain"
      >
        降级示例
      </el-tag>
    </div>

    <div v-if="error" class="block-error" @click="fetchAnalysis(String(conversationId))">
      AI 详细分析加载失败，点击重试
    </div>

    <template v-else-if="hasAnyData">
      <div v-if="historyList.length" class="analysis-block block-history">
        <div class="block-title">
          <el-icon><ChatLineSquare /></el-icon>
          <span>咨询历史记录</span>
        </div>
        <ul class="history-list">
          <li v-for="(item, index) in historyList" :key="index" class="history-item">
            {{ formatHistoryItem(item) }}
          </li>
        </ul>
      </div>

      <div v-if="questionList.length" class="analysis-block block-question">
        <div class="block-title">
          <el-icon><QuestionFilled /></el-icon>
          <span>AI建议询问</span>
        </div>
        <ul class="question-list">
          <li v-for="(item, index) in questionList" :key="index" class="question-item">
            <span class="dot"></span>
            <span>{{ typeof item === 'object' ? item.content || item.text || item.question : item }}</span>
          </li>
        </ul>
      </div>

      <div v-if="actionList.length" class="analysis-block block-action">
        <div class="block-title">
          <el-icon><Aim /></el-icon>
          <span>AI建议行动</span>
        </div>
        <ul class="action-list">
          <li v-for="(item, index) in actionList" :key="index" class="action-item">
            <el-icon class="check-icon"><CircleCheck /></el-icon>
            <span>{{ formatActionItem(item) }}</span>
          </li>
        </ul>
      </div>
    </template>

    <el-empty v-else-if="!loading" description="暂无 AI 详细分析" :image-size="64" />
  </section>
</template>

<style scoped>
.ai-analysis-card {
  padding: 14px 16px;
  background: #fff;
  border: 1px solid #edf1f7;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(31, 45, 80, 0.05);
}

.analysis-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.analysis-head strong {
  font-size: 14px;
  color: #1f2937;
}

.head-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  font-size: 16px;
  color: #7c3aed;
  background: rgba(124, 58, 237, 0.1);
}

.analysis-block {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid transparent;
}

.block-history {
  background: #f7f4ff;
  border-color: #e3d8ff;
}

.block-question {
  background: #f0f7ff;
  border-color: #cfe4ff;
}

.block-action {
  background: #f0fbf4;
  border-color: #c9f0d8;
}

.block-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.4;
}

.block-history .block-title {
  color: #7c3aed;
}

.block-question .block-title {
  color: #2563eb;
}

.block-action .block-title {
  color: #16a34a;
}

.history-list,
.question-list,
.action-list {
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.history-item {
  position: relative;
  padding-left: 12px;
  font-size: 12px;
  line-height: 1.7;
  color: #475569;
}

.history-item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 9px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #a78bfa;
}

.question-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
  line-height: 1.7;
  color: #475569;
}

.question-item .dot {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  margin-top: 7px;
  border-radius: 50%;
  background: #3b82f6;
}

.action-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
  line-height: 1.7;
  color: #475569;
}

.check-icon {
  flex-shrink: 0;
  margin-top: 3px;
  color: #22c55e;
  font-size: 15px;
}

.block-error {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100px;
  color: #ef4444;
  font-size: 13px;
  cursor: pointer;
}
</style>