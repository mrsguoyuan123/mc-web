/* --------------------------------------------------------------------------
 * kb 模块（swagger tag = kb，27 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /kb/documents · 知识库文档分页
export function getKbDocuments(params = {}) {
  return http.get('/kb/documents', params)
}

// POST /kb/documents · 上传知识库文档（解析占位） [multipart/form-data，data 传 FormData]
export function createKbDocuments(data) {
  return http.post('/kb/documents', data)
}

// DELETE /kb/documents/{id} · 删除知识库文档
export function deleteKbDocumentsById(id) {
  return http.delete(`/kb/documents/${encodeURIComponent(String(id))}`)
}

// GET /kb/documents/{id}/chunks · 文档分块
export function getKbDocumentsChunksById(id, params = {}) {
  return http.get(`/kb/documents/${encodeURIComponent(String(id))}/chunks`, params)
}

// POST /kb/documents/{id}/reparse · 重新解析文档（占位）
export function reparseKbDocumentsById(id) {
  return http.post(`/kb/documents/${encodeURIComponent(String(id))}/reparse`)
}

// GET /kb/entries · 知识库问答列表（客服共享）
export function getKbEntries(params = {}) {
  return http.get('/kb/entries', params)
}

// POST /kb/entries · 新增知识条目（管理员或客服）
export function createKbEntries(data) {
  return http.post('/kb/entries', data)
}

// DELETE /kb/entries/batch · 批量删除问答
export function deleteKbEntriesBatch(data) {
  return http.delete('/kb/entries/batch', data)
}

// PUT /kb/entries/batch-status · 批量发布/转草稿
export function updateKbEntriesBatchStatus(data) {
  return http.put('/kb/entries/batch-status', data)
}

// POST /kb/entries/import · 批量导入问答
export function importKbEntries(data) {
  return http.post('/kb/entries/import', data)
}

// POST /kb/entries/import-csv · 批量导入知识库 CSV 问答 [multipart/form-data，data 传 FormData]
export function createKbEntriesImportCsv(data) {
  return http.post('/kb/entries/import-csv', data)
}

// GET /kb/entries/import-template · 下载知识库 CSV 导入模板
export function getKbEntriesImportTemplate() {
  return http.get('/kb/entries/import-template')
}

// DELETE /kb/entries/{id} · 删除知识条目（人工客服）
export function deleteKbEntriesById(id) {
  return http.delete(`/kb/entries/${encodeURIComponent(String(id))}`)
}

// PUT /kb/entries/{id} · 修改知识条目（管理员或客服）
export function updateKbEntriesById(id, data) {
  return http.put(`/kb/entries/${encodeURIComponent(String(id))}`, data)
}

// PUT /kb/entries/{id}/status · 启用/停用（人工客服）
export function updateKbEntriesStatusById(id, data) {
  return http.put(`/kb/entries/${encodeURIComponent(String(id))}/status`, data)
}

// GET /kb/hit-trend · 知识库近七天命中趋势
export function getKbHitTrend() {
  return http.get('/kb/hit-trend')
}

// GET /kb/overview · 知识库概览
export function getKbOverview() {
  return http.get('/kb/overview')
}

// POST /kb/rollback · 回滚版本（占位）
export function rollbackKb(data) {
  return http.post('/kb/rollback', data)
}

// POST /kb/search-test · 知识库检索测试
export function testKbSearch(data) {
  return http.post('/kb/search-test', data)
}

// POST /kb/train · 训练（占位）
export function trainKb() {
  return http.post('/kb/train')
}

// GET /kb/train/{jobId} · 训练任务
export function getKbTrainByjobIdById(jobId) {
  return http.get(`/kb/train/${encodeURIComponent(String(jobId))}`)
}

// GET /kb/unresolved · 未解决问题分页
export function getKbUnresolved(params = {}) {
  return http.get('/kb/unresolved', params)
}

// POST /kb/unresolved/{id}/convert · 未解决转标准问答
export function convertKbUnresolvedById(id, data) {
  return http.post(`/kb/unresolved/${encodeURIComponent(String(id))}/convert`, data)
}

// POST /kb/unresolved/{id}/ignore · 忽略未解决
export function ignoreKbUnresolvedById(id) {
  return http.post(`/kb/unresolved/${encodeURIComponent(String(id))}/ignore`)
}

// POST /kb/unresolved/{id}/merge · 未解决合并到问答
export function mergeKbUnresolvedById(id, data) {
  return http.post(`/kb/unresolved/${encodeURIComponent(String(id))}/merge`, data)
}

// GET /kb/versions · 知识库版本列表
export function getKbVersions() {
  return http.get('/kb/versions')
}

// POST /kb/versions/{id}/publish · 发布版本（占位）
export function publishKbVersionsById(id) {
  return http.post(`/kb/versions/${encodeURIComponent(String(id))}/publish`)
}
