/* --------------------------------------------------------------------------
 * patient 模块（swagger tag = patient，29 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /patients · 患者列表（按权限范围筛选，创建时间倒序）
export function getPatients(params = {}) {
  return http.get('/patients', params)
}

// POST /patients · 新增患者（公司管理）
export function createPatients(data) {
  return http.post('/patients', data)
}

// GET /patients/area-options · 当前账号可查看的院区筛选选项
export function getPatientsAreaOptions(params = {}) {
  return http.get('/patients/area-options', params)
}

// GET /patients/export · 导出患者 CSV
export function exportPatients(params = {}) {
  return http.get('/patients/export', params)
}

// GET /patients/health-overview · 权限范围内患者健康概览（筛选前）
export function getPatientsHealthOverview() {
  return http.get('/patients/health-overview')
}

// DELETE /patients/{id} · 删除患者（公司管理）
export function deletePatientsById(id) {
  return http.delete(`/patients/${encodeURIComponent(String(id))}`)
}

// GET /patients/{id} · 患者详情
export function getPatientsById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}`)
}

// PUT /patients/{id} · 修改患者（公司管理）
export function updatePatientsById(id, data) {
  return http.put(`/patients/${encodeURIComponent(String(id))}`, data)
}

// GET /patients/{id}/attachments · 患者附件列表
export function getPatientsAttachmentsById(id, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/attachments`, params)
}

// POST /patients/{id}/attachments · 登记患者附件
export function createPatientsAttachmentsById(id, data) {
  return http.post(`/patients/${encodeURIComponent(String(id))}/attachments`, data)
}

// DELETE /patients/{id}/attachments/{attachmentId} · 删除患者附件
export function deletePatientsAttachmentsByattachmentIdById(id, attachmentId) {
  return http.delete(`/patients/${encodeURIComponent(String(id))}/attachments/${encodeURIComponent(String(attachmentId))}`)
}

// GET /patients/{id}/communications · 患者沟通时间线
export function getPatientsCommunicationsById(id, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/communications`, params)
}

// PUT /patients/{id}/escort-quota · 陪诊次数配置 0-999（PC配置）
export function updatePatientsEscortQuotaById(id, params = {}) {
  return http.put(`/patients/${encodeURIComponent(String(id))}/escort-quota`, params)
}

// GET /patients/{id}/escort-quota/records · 陪诊次数变更记录
export function getPatientsEscortQuotaRecordsById(id, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/escort-quota/records`, params)
}

// GET /patients/{id}/health-group · 查看患者健康管理群名单
export function getPatientsHealthGroupById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/health-group`)
}

// PUT /patients/{id}/health-group · 保存健康管理群协作名单
export function updatePatientsHealthGroupById(id, data) {
  return http.put(`/patients/${encodeURIComponent(String(id))}/health-group`, data)
}

// GET /patients/{id}/health-group/staff-options · 患者服务匹配与群协作人员选项
export function getPatientsHealthGroupStaffOptionsById(id, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/health-group/staff-options`, params)
}

// GET /patients/{id}/health-snapshot · 患者实时健康快照（范围校验）
export function getPatientsHealthSnapshotById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/health-snapshot`)
}

// GET /patients/{id}/health-summary · 患者健康摘要（饮食/运动/体重/血压/睡眠/检验）
export function getPatientsHealthSummaryById(id, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/health-summary`, params)
}

// PUT /patients/{id}/match · 匹配客服/陪诊师（PC端配置）
export function updatePatientsMatchById(id, params = {}) {
  return http.put(`/patients/${encodeURIComponent(String(id))}/match`, params)
}

// DELETE /patients/{id}/match/{relationType} · 解绑患者的主客服或主驻点
export function deletePatientsMatchByrelationTypeById(id, relationType, params = {}) {
  return http.delete(`/patients/${encodeURIComponent(String(id))}/match/${encodeURIComponent(String(relationType))}`, params)
}

// GET /patients/{id}/medical-record · 患者病历（附件1样表结构）
export function getPatientsMedicalRecordById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/medical-record`)
}

// PUT /patients/{id}/medical-record · 维护病历（公司管理/医院管理）
export function updatePatientsMedicalRecordById(id, data) {
  return http.put(`/patients/${encodeURIComponent(String(id))}/medical-record`, data)
}

// POST /patients/{id}/medical-record/ocr · 员工侧病历或出院小结 OCR 任务
export function ocrPatientsMedicalRecordById(id, data) {
  return http.post(`/patients/${encodeURIComponent(String(id))}/medical-record/ocr`, data)
}

// GET /patients/{id}/medical-record/ocr/{taskId} · 员工侧病历或出院小结 OCR 结果
export function getPatientsMedicalRecordOcrBytaskIdById(id, taskId) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/medical-record/ocr/${encodeURIComponent(String(taskId))}`)
}

// GET /patients/{id}/profile · 患者档案聚合
export function getPatientsProfileById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/profile`)
}

// GET /patients/{id}/service-records · 患者的电话回访与驻点上门服务记录
export function getPatientsServiceRecordsById(id, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/service-records`, params)
}

// GET /patients/{id}/service-relations · 患者服务关系+变更
export function getPatientsServiceRelationsById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/service-relations`)
}

// PUT /patients/{id}/tags · 患者标签（动态枚举，前端维护）
export function updatePatientsTagsById(id, data) {
  return http.put(`/patients/${encodeURIComponent(String(id))}/tags`, data)
}
