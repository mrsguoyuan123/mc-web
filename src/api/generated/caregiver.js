/* --------------------------------------------------------------------------
 * caregiver 模块（swagger tag = caregiver，6 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /caregiver/conversations · 驻点只读会话列表
export function getCaregiverConversations(params = {}) {
  return http.get('/caregiver/conversations', params)
}

// GET /caregiver/conversations/departments · 驻点聊天科室筛选项（不分页）
export function getCaregiverConversationsDepartments(params = {}) {
  return http.get('/caregiver/conversations/departments', params)
}

// GET /caregiver/conversations/hospitals · 驻点聊天医院筛选项（不分页）
export function getCaregiverConversationsHospitals() {
  return http.get('/caregiver/conversations/hospitals')
}

// GET /caregiver/conversations/stats · 驻点会话统计
export function getCaregiverConversationsStats() {
  return http.get('/caregiver/conversations/stats')
}

// GET /caregiver/conversations/{id}/messages · 驻点只读消息
export function getCaregiverConversationsMessagesById(id, params = {}) {
  return http.get(`/caregiver/conversations/${encodeURIComponent(String(id))}/messages`, params)
}

// GET /caregiver/scope · 驻点数据范围
export function getCaregiverScope() {
  return http.get('/caregiver/scope')
}
