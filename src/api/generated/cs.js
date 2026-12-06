/* --------------------------------------------------------------------------
 * cs 模块（swagger tag = cs，9 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /cs/faq · 客服 FAQ（启用知识库，按术式+关键词）
export function getCsFaq(params = {}) {
  return http.get('/cs/faq', params)
}

// GET /cs/patients · 客服患者列表（CS 仅本人匹配；ADMIN 全量）
export function getCsPatients(params = {}) {
  return http.get('/cs/patients', params)
}

// GET /cs/patients/{id} · 患者详情（手术档案+AI摘要缓存+时间线）
export function getCsPatientsById(id) {
  return http.get(`/cs/patients/${encodeURIComponent(String(id))}`)
}

// GET /cs/patients/{id}/ai-prediction · AI 沟通初步预判（30 分钟缓存，失败降级 mock）
export function getCsPatientsAiPredictionById(id) {
  return http.get(`/cs/patients/${encodeURIComponent(String(id))}/ai-prediction`)
}

// GET /cs/patients/{id}/ai-summary · AI 沟通关键点总结（30 分钟缓存，失败降级 mock）
export function getCsPatientsAiSummaryById(id) {
  return http.get(`/cs/patients/${encodeURIComponent(String(id))}/ai-summary`)
}

// POST /cs/patients/{id}/call · 发起双呼（虚拟保护号）
export function createCsPatientsCallById(id) {
  return http.post(`/cs/patients/${encodeURIComponent(String(id))}/call`)
}

// POST /cs/patients/{id}/calls · 提交通话记录（表单超集；pushToGroup 同步群卡片）
export function createCsPatientsCallsById(id, data) {
  return http.post(`/cs/patients/${encodeURIComponent(String(id))}/calls`, data)
}

// GET /cs/patients/{id}/phone-status · 电话按钮状态（未拨打=绿/已拨打=蓝）
export function getCsPatientsPhoneStatusById(id) {
  return http.get(`/cs/patients/${encodeURIComponent(String(id))}/phone-status`)
}

// GET /cs/stats · 客服工作台统计（高意向/待沟通/待回复/未读消息）
export function getCsStats() {
  return http.get('/cs/stats')
}
