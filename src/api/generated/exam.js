/* --------------------------------------------------------------------------
 * exam 模块（swagger tag = exam，15 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /patients/{patientId}/exam/ai-summary · 检查 AI 总结
export function getPatientsBypatientIdExamAiSummaryById(patientId, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(patientId))}/exam/ai-summary`, params)
}

// PUT /patients/{patientId}/exam/ai-summary · 保存人工编辑的 AI 总结
export function updatePatientsBypatientIdExamAiSummaryById(patientId, data) {
  return http.put(`/patients/${encodeURIComponent(String(patientId))}/exam/ai-summary`, data)
}

// POST /patients/{patientId}/exam/ai-summary/generate · 生成检查 AI 总结（占位）
export function generatePatientsBypatientIdExamAiSummaryById(patientId, params = {}) {
  return http.post(`/patients/${encodeURIComponent(String(patientId))}/exam/ai-summary/generate`, params)
}

// GET /patients/{patientId}/exam/categories · 检查分类
export function getPatientsBypatientIdExamCategoriesById(patientId) {
  return http.get(`/patients/${encodeURIComponent(String(patientId))}/exam/categories`)
}

// POST /patients/{patientId}/exam/categories · 新增检查分类
export function createPatientsBypatientIdExamCategoriesById(patientId, data) {
  return http.post(`/patients/${encodeURIComponent(String(patientId))}/exam/categories`, data)
}

// DELETE /patients/{patientId}/exam/categories/{id} · 删除/停用检查分类
export function deletePatientsBypatientIdExamCategoriesById(patientId, id) {
  return http.delete(`/patients/${encodeURIComponent(String(patientId))}/exam/categories/${encodeURIComponent(String(id))}`)
}

// PUT /patients/{patientId}/exam/categories/{id} · 编辑检查分类
export function updatePatientsBypatientIdExamCategoriesById(patientId, id, data) {
  return http.put(`/patients/${encodeURIComponent(String(patientId))}/exam/categories/${encodeURIComponent(String(id))}`, data)
}

// GET /patients/{patientId}/exam/indicators · 检查指标分页
export function getPatientsBypatientIdExamIndicatorsById(patientId, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(patientId))}/exam/indicators`, params)
}

// POST /patients/{patientId}/exam/indicators · 新增检查指标
export function createPatientsBypatientIdExamIndicatorsById(patientId, data) {
  return http.post(`/patients/${encodeURIComponent(String(patientId))}/exam/indicators`, data)
}

// DELETE /patients/{patientId}/exam/indicators/{id} · 删除检查指标
export function deletePatientsBypatientIdExamIndicatorsById(patientId, id) {
  return http.delete(`/patients/${encodeURIComponent(String(patientId))}/exam/indicators/${encodeURIComponent(String(id))}`)
}

// PUT /patients/{patientId}/exam/indicators/{id} · 编辑检查指标
export function updatePatientsBypatientIdExamIndicatorsById(patientId, id, data) {
  return http.put(`/patients/${encodeURIComponent(String(patientId))}/exam/indicators/${encodeURIComponent(String(id))}`, data)
}

// GET /patients/{patientId}/exam/reports · 检查报告分页
export function getPatientsBypatientIdExamReportsById(patientId, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(patientId))}/exam/reports`, params)
}

// POST /patients/{patientId}/exam/reports · 登记检查报告
export function createPatientsBypatientIdExamReportsById(patientId, data) {
  return http.post(`/patients/${encodeURIComponent(String(patientId))}/exam/reports`, data)
}

// DELETE /patients/{patientId}/exam/reports/{id} · 删除检查报告
export function deletePatientsBypatientIdExamReportsById(patientId, id, params = {}) {
  return http.delete(`/patients/${encodeURIComponent(String(patientId))}/exam/reports/${encodeURIComponent(String(id))}`, params)
}

// POST /patients/{patientId}/exam/reports/{id}/ocr · 检查报告 OCR（占位）
export function ocrPatientsBypatientIdExamReportsById(patientId, id) {
  return http.post(`/patients/${encodeURIComponent(String(patientId))}/exam/reports/${encodeURIComponent(String(id))}/ocr`)
}
