/* --------------------------------------------------------------------------
 * consult 模块（swagger tag = consult，11 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /consultations · 专业咨询列表
export function getConsultations(params = {}) {
  return http.get('/consultations', params)
}

// POST /consultations · 发起专业咨询
export function createConsultations(data) {
  return http.post('/consultations', data)
}

// GET /consultations/patients/{patientId} · 某患者咨询记录
export function getConsultationsPatientsBypatientIdById(patientId, params = {}) {
  return http.get(`/consultations/patients/${encodeURIComponent(String(patientId))}`, params)
}

// GET /consultations/stats · 咨询统计
export function getConsultationsStats(params = {}) {
  return http.get('/consultations/stats', params)
}

// GET /consultations/{id} · 咨询详情
export function getConsultationsById(id) {
  return http.get(`/consultations/${encodeURIComponent(String(id))}`)
}

// PUT /consultations/{id}/close · 关闭咨询
export function closeConsultationsById(id) {
  return http.put(`/consultations/${encodeURIComponent(String(id))}/close`)
}

// POST /consultations/{id}/follow-ups · 再次留言（父留言）
export function createConsultationsFollowUpsById(id, data) {
  return http.post(`/consultations/${encodeURIComponent(String(id))}/follow-ups`, data)
}

// PUT /consultations/{id}/internal-note · 保存内部备注
export function updateConsultationsInternalNoteById(id, data) {
  return http.put(`/consultations/${encodeURIComponent(String(id))}/internal-note`, data)
}

// POST /consultations/{id}/replies/{replyId}/forward-to-user · 医生回复转发给用户
export function createConsultationsRepliesByreplyIdForwardToUserById(id, replyId) {
  return http.post(`/consultations/${encodeURIComponent(String(id))}/replies/${encodeURIComponent(String(replyId))}/forward-to-user`)
}

// PUT /consultations/{id}/replies/{replyId}/read · 医生回复标记已读
export function updateConsultationsRepliesByreplyIdReadById(id, replyId) {
  return http.put(`/consultations/${encodeURIComponent(String(id))}/replies/${encodeURIComponent(String(replyId))}/read`)
}

// PUT /consultations/{id}/resolve · 标记已解决
export function resolveConsultationsById(id) {
  return http.put(`/consultations/${encodeURIComponent(String(id))}/resolve`)
}
