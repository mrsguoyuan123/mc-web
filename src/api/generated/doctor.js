/* --------------------------------------------------------------------------
 * doctor 模块（swagger tag = doctor，27 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /doctor/consultations · 医生待处理咨询
export function getDoctorConsultations(params = {}) {
  return http.get('/doctor/consultations', params)
}

// POST /doctor/consultations/{id}/replies · 医生回复咨询
export function createDoctorConsultationsRepliesById(id, data) {
  return http.post(`/doctor/consultations/${encodeURIComponent(String(id))}/replies`, data)
}

// PUT /doctor/consultations/{id}/view · 医生查看咨询
export function viewDoctorConsultationsById(id) {
  return http.put(`/doctor/consultations/${encodeURIComponent(String(id))}/view`)
}

// GET /doctor/notes · 当前医生接收留言列表
export function getDoctorNotes(params = {}) {
  return http.get('/doctor/notes', params)
}

// GET /doctor/notes/unread-counts · 按患者汇总当前医生未读留言
export function getDoctorNotesUnreadCounts(params = {}) {
  return http.get('/doctor/notes/unread-counts', params)
}

// PUT /doctor/notes/{id}/read · 当前医生标记留言已读
export function updateDoctorNotesReadById(id) {
  return http.put(`/doctor/notes/${encodeURIComponent(String(id))}/read`)
}

// PUT /doctor/notes/{id}/replied · 当前医生标记留言已回复并已读
export function updateDoctorNotesRepliedById(id) {
  return http.put(`/doctor/notes/${encodeURIComponent(String(id))}/replied`)
}

// GET /doctor/patients · 本人患者列表（姓名/手机号/术式/病症/入院诊断搜索；surgery_date 区间+排序）
export function getDoctorPatients(params = {}) {
  return http.get('/doctor/patients', params)
}

// GET /doctor/patients/{id}/archive · 10 模块临床档案（进入自动写访问审计）
export function getDoctorPatientsArchiveById(id) {
  return http.get(`/doctor/patients/${encodeURIComponent(String(id))}/archive`)
}

// POST /doctor/patients/{id}/attachments · 登记患者附件（文件本体先走 /files/upload）
export function createDoctorPatientsAttachmentsById(id, data) {
  return http.post(`/doctor/patients/${encodeURIComponent(String(id))}/attachments`, data)
}

// DELETE /doctor/patients/{id}/attachments/{attId} · 删除本人上传的附件（他人上传只读，403）
export function deleteDoctorPatientsAttachmentsByattIdById(id, attId) {
  return http.delete(`/doctor/patients/${encodeURIComponent(String(id))}/attachments/${encodeURIComponent(String(attId))}`)
}

// GET /doctor/patients/{id}/conversation · 医生群聊（仅后台群成员；进入自动审计）
export function getDoctorPatientsConversationById(id) {
  return http.get(`/doctor/patients/${encodeURIComponent(String(id))}/conversation`)
}

// GET /doctor/profile · 医生个人档案（certified=账号启用；prescriptionSignEnabled 仅展示）
export function getDoctorProfile() {
  return http.get('/doctor/profile')
}

// PUT /doctor/profile · 编辑医生个人档案（写 dict_doctor；5 个必填字段）
export function updateDoctorProfile(data) {
  return http.put('/doctor/profile', data)
}

// GET /doctors · 医生分页列表
export function getDoctors(params = {}) {
  return http.get('/doctors', params)
}

// POST /doctors · 录入医生（ADMIN/驻点）
export function createDoctors(data) {
  return http.post('/doctors', data)
}

// GET /doctors/options · 在职医生下拉
export function getDoctorsOptions(params = {}) {
  return http.get('/doctors/options', params)
}

// GET /doctors/{id} · 医生详情
export function getDoctorsById(id) {
  return http.get(`/doctors/${encodeURIComponent(String(id))}`)
}

// PUT /doctors/{id} · 编辑医生
export function updateDoctorsById(id, data) {
  return http.put(`/doctors/${encodeURIComponent(String(id))}`, data)
}

// GET /doctors/{id}/change-logs · 医生变更历史
export function getDoctorsChangeLogsById(id, params = {}) {
  return http.get(`/doctors/${encodeURIComponent(String(id))}/change-logs`, params)
}

// PUT /doctors/{id}/manager · 设置上级医生
export function updateDoctorsManagerById(id, data) {
  return http.put(`/doctors/${encodeURIComponent(String(id))}/manager`, data)
}

// GET /doctors/{id}/patients · 医生负责患者
export function getDoctorsPatientsById(id, params = {}) {
  return http.get(`/doctors/${encodeURIComponent(String(id))}/patients`, params)
}

// PUT /doctors/{id}/patients · 绑定/解绑医患
export function updateDoctorsPatientsById(id, data) {
  return http.put(`/doctors/${encodeURIComponent(String(id))}/patients`, data)
}

// PUT /doctors/{id}/status · 变更医生状态
export function updateDoctorsStatusById(id, data) {
  return http.put(`/doctors/${encodeURIComponent(String(id))}/status`, data)
}

// GET /doctors/{id}/team · 医生团队
export function getDoctorsTeamById(id) {
  return http.get(`/doctors/${encodeURIComponent(String(id))}/team`)
}

// GET /patients/{patientId}/doctor-notes · 患者医生留言与各接收人回执（客服；医生仅返回本人回执）
export function getPatientsBypatientIdDoctorNotesById(patientId, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(patientId))}/doctor-notes`, params)
}

// POST /patients/{patientId}/doctor-notes · 向指定医生发送留言（chat:send或consult:create）
export function createPatientsBypatientIdDoctorNotesById(patientId, data) {
  return http.post(`/patients/${encodeURIComponent(String(patientId))}/doctor-notes`, data)
}
