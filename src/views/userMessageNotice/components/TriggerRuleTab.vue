<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getMessageCenterRules, updateMessageCenterRulesById } from '../../../api/index.js'

// 规则 rolesJson 为角色码 JSON 数组，字典把角色码转成中文展示
const ROLE_META = {
  ADMIN: '管理员',
  PATIENT: '用户',
  CS: '客服',
  CAREGIVER: '驻点',
  DOCTOR: '医生',
  STAFF: '员工'
}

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

const roleText = (code) => ROLE_META[code] || code

// 把 rolesJson 角色码数组转成中文文案（顿号连接），空数组回退 -
const rolesText = (rule) => {
  const codes = parseJsonArray(rule.rolesJson)
  return codes.length ? codes.map(roleText).join('、') : '-'
}

const loading = ref(false)
const rules = ref([])

const fetchRules = async () => {
  loading.value = true
  try {
    const res = await getMessageCenterRules()
    rules.value = Array.isArray(res) ? res : (res?.list || [])
  } catch (err) {
    rules.value = []
    ElMessage.error(err?.message || '触发规则加载失败')
  } finally {
    loading.value = false
  }
}

// PUT 要求完整规则；scene/code 不可变，回填后仅 enabled 可能变化
const buildPayload = (rule, enabled) => ({
  name: rule.name,
  scene: rule.scene,
  code: rule.code,
  rolesJson: rule.rolesJson || '[]',
  redDot: rule.redDot,
  jump: rule.jump,
  enabled
})

const onEnabledChange = async (rule, value) => {
  const previous = rule.enabled
  rule.enabled = value
  try {
    await updateMessageCenterRulesById(String(rule.id), buildPayload(rule, value))
    ElMessage.success(value ? '已启用' : '已停用')
  } catch (err) {
    rule.enabled = previous
    ElMessage.error(err?.message || '状态更新失败')
  }
}

onMounted(() => {
  fetchRules()
})
</script>

<template>
  <div>
    <div v-loading="loading" class="rule-grid">
      <div v-for="rule in rules" :key="rule.id" class="panel rule-card">
        <div class="rule-head">
          <div class="rule-title">
            <el-icon class="rule-icon"><Bell /></el-icon>
            <span>{{ rule.name }}</span>
          </div>
          <el-switch v-can="'message:manage'" :model-value="rule.enabled" @change="(value) => onEnabledChange(rule, value)" />
        </div>
        <div class="rule-target">{{ rule.target }}</div>
        <div class="rule-roles">
          <template v-if="parseJsonArray(rule.rolesJson).length">
            <el-tag
              v-for="role in parseJsonArray(rule.rolesJson)"
              :key="role"
              size="small"
              effect="plain"
              round
            >{{ roleText(role) }}</el-tag>
          </template>
          <span v-else class="rule-empty">--</span>
        </div>
        <div class="rule-meta">
          <el-icon><ChatDotRound /></el-icon>
          <span>{{ rule.redDot ? '产生红点' : '不产生红点' }}</span>
          <el-icon class="status-icon"><Clock /></el-icon>
          <span>{{ rule.enabled ? '已启用' : '已停用' }}</span>
        </div>
        <div class="rule-redirect">跳转：{{ rule.jump || '-' }}</div>
      </div>
    </div>
    <el-empty v-if="!loading && !rules.length" description="暂无触发规则" :image-size="100" />
  </div>
</template>

<style scoped>

.rule-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}
.rule-card {
  padding: 20px 22px;
}
.rule-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.rule-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 700;
}
.rule-icon {
  color: #2563eb;
}
.rule-target {
  margin-top: 10px;
  font-size: 13px;
  color: #6b7280;
}
.rule-roles {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.rule-empty {
  font-size: 13px;
  color: #9ca3af;
}
.rule-meta {
  margin-top: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #6b7280;
}
.rule-meta .status-icon {
  margin-left: 14px;
}
.rule-redirect {
  margin-top: 12px;
  padding: 8px 12px;
  background: #f8fafc;
  border-radius: 8px;
  font-size: 13px;
  color: #4b5563;
}
@media (max-width: 992px) {
  .rule-grid {
    grid-template-columns: 1fr;
  }
}
</style>
