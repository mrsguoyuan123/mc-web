/* --------------------------------------------------------------------------
 * followup 模块（swagger tag = followup，7 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /follow-up/summary · 随访统计（待沟通/待跟进/今日随访）
export function getFollowUpSummary() {
  return http.get('/follow-up/summary')
}

// GET /follow-up/tasks · 随访任务列表（PC工作流+手机端同源）
export function getFollowUpTasks(params = {}) {
  return http.get('/follow-up/tasks', params)
}

// POST /follow-up/tasks · 创建随访任务
export function createFollowUpTasks(data) {
  return http.post('/follow-up/tasks', data)
}

// PUT /follow-up/tasks/{id} · 更新任务（分配/改期/状态流转）
export function updateFollowUpTasksById(id, data) {
  return http.put(`/follow-up/tasks/${encodeURIComponent(String(id))}`, data)
}

// GET /follow-up/tasks/{id}/calls · 历史通话记录
export function getFollowUpTasksCallsById(id) {
  return http.get(`/follow-up/tasks/${encodeURIComponent(String(id))}/calls`)
}

// POST /follow-up/tasks/{id}/calls · 提交电话随访记录（PC 4步表单）
export function createFollowUpTasksCallsById(id, data) {
  return http.post(`/follow-up/tasks/${encodeURIComponent(String(id))}/calls`, data)
}

// GET /follow-up/tasks/{id}/phone-status · 电话按钮状态（未拨打=绿/已拨打=蓝）
export function getFollowUpTasksPhoneStatusById(id) {
  return http.get(`/follow-up/tasks/${encodeURIComponent(String(id))}/phone-status`)
}
