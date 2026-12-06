/* --------------------------------------------------------------------------
 * conversation 模块（swagger tag = conversation，30 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /conversations · 会话列表（客服工作台）
export function getConversations(params = {}) {
  return http.get('/conversations', params)
}

// GET /conversations/stats · 客服统计卡（总会话/ACTIVE 会话/紧急/答复率占位）
export function getConversationsStats() {
  return http.get('/conversations/stats')
}

// GET /conversations/{id} · 会话详情（患者信息+成员）
export function getConversationsById(id) {
  return http.get(`/conversations/${encodeURIComponent(String(id))}`)
}

// POST /conversations/{id}/audit · 显式访问审计（陪诊师/客服/公司管理）
export function auditConversationsById(id, data) {
  return http.post(`/conversations/${encodeURIComponent(String(id))}/audit`, data)
}

// GET /conversations/{id}/doctors · 当前群医生名单（具体医生库ID）
export function getConversationsDoctorsById(id) {
  return http.get(`/conversations/${encodeURIComponent(String(id))}/doctors`)
}

// PUT /conversations/{id}/doctors · 后台维护群医生名单（全量替换）
export function updateConversationsDoctorsById(id, data) {
  return http.put(`/conversations/${encodeURIComponent(String(id))}/doctors`, data)
}

// POST /conversations/{id}/evaluation · 患者评价客服（v2 旧路径，保留兼容；返回 void）
export function createConversationsEvaluationById(id, data) {
  return http.post(`/conversations/${encodeURIComponent(String(id))}/evaluation`, data)
}

// POST /conversations/{id}/manual-service · 患者点「人工服务」（转人工唯一触发方式）→PC提醒
export function createConversationsManualServiceById(id) {
  return http.post(`/conversations/${encodeURIComponent(String(id))}/manual-service`)
}

// GET /conversations/{id}/messages · 历史消息（beforeId 游标，size 默认 30）
export function getConversationsMessagesById(id, params = {}) {
  return http.get(`/conversations/${encodeURIComponent(String(id))}/messages`, params)
}

// POST /conversations/{id}/messages · 发送消息（患者/客服/陪诊师/群医生；支持艾特同群医生）
export function createConversationsMessagesById(id, data) {
  return http.post(`/conversations/${encodeURIComponent(String(id))}/messages`, data)
}

// PUT /conversations/{id}/messages/{messageId} · 编辑消息（仅作者本人；AI/SYSTEM 锁定）
export function updateConversationsMessagesBymessageIdById(id, messageId, data) {
  return http.put(`/conversations/${encodeURIComponent(String(id))}/messages/${encodeURIComponent(String(messageId))}`, data)
}

// PUT /conversations/{id}/priority · 紧急标记（客服；注意是 PUT）
export function updateConversationsPriorityById(id, data) {
  return http.put(`/conversations/${encodeURIComponent(String(id))}/priority`, data)
}

// POST /conversations/{id}/read · 标记已读
export function createConversationsReadById(id) {
  return http.post(`/conversations/${encodeURIComponent(String(id))}/read`)
}

// PUT /conversations/{id}/status · 解决/重新打开会话（客服）
export function updateConversationsStatusById(id, data) {
  return http.put(`/conversations/${encodeURIComponent(String(id))}/status`, data)
}

// GET /conversations/{id}/workspace · 会话工作区（会话+患者+AI 总结+健康摘要）
export function getConversationsWorkspaceById(id) {
  return http.get(`/conversations/${encodeURIComponent(String(id))}/workspace`)
}

// GET /manual-service-requests · 待响应人工服务请求列表（PC客服）
export function getManualServiceRequests() {
  return http.get('/manual-service-requests')
}

// PUT /manual-service-requests/{id} · 受理人工服务请求（PC客服）
export function updateManualServiceRequestsById(id, data) {
  return http.put(`/manual-service-requests/${encodeURIComponent(String(id))}`, data)
}

// GET /me/conversations · 我的会话（两段式：会话入口+站内通知）
export function getMeConversations() {
  return http.get('/me/conversations')
}

// POST /me/conversations/{id}/evaluation · 患者评价客服（星级+标签+评论）
export function createMeConversationsEvaluationById(id, data) {
  return http.post(`/me/conversations/${encodeURIComponent(String(id))}/evaluation`, data)
}

// POST /me/conversations/{id}/manual-service · 患者点「人工服务」（/me 路径别名）
export function createMeConversationsManualServiceById(id) {
  return http.post(`/me/conversations/${encodeURIComponent(String(id))}/manual-service`)
}

// POST /me/conversations/{id}/messages · 患者发消息（/me 路径别名）
export function createMeConversationsMessagesById(id, data) {
  return http.post(`/me/conversations/${encodeURIComponent(String(id))}/messages`, data)
}

// GET /reply-templates · 启用快捷回复（按端/角色/疾病）
export function getReplyTemplates(params = {}) {
  return http.get('/reply-templates', params)
}

// POST /reply-templates · 新增快捷回复
export function createReplyTemplates(data) {
  return http.post('/reply-templates', data)
}

// GET /reply-templates/all · 快捷回复后台分页
export function getReplyTemplatesAll(params = {}) {
  return http.get('/reply-templates/all', params)
}

// PUT /reply-templates/batch-status · 批量启停
export function updateReplyTemplatesBatchStatus(data) {
  return http.put('/reply-templates/batch-status', data)
}

// DELETE /reply-templates/{id} · 删除快捷回复
export function deleteReplyTemplatesById(id) {
  return http.delete(`/reply-templates/${encodeURIComponent(String(id))}`)
}

// PUT /reply-templates/{id} · 编辑快捷回复
export function updateReplyTemplatesById(id, data) {
  return http.put(`/reply-templates/${encodeURIComponent(String(id))}`, data)
}

// PUT /reply-templates/{id}/status · 启用/停用/待完善
export function updateReplyTemplatesStatusById(id, data) {
  return http.put(`/reply-templates/${encodeURIComponent(String(id))}/status`, data)
}

// GET /reply-templates/{id}/usage-logs · 模板使用日志
export function getReplyTemplatesUsageLogsById(id, params = {}) {
  return http.get(`/reply-templates/${encodeURIComponent(String(id))}/usage-logs`, params)
}

// POST /reply-templates/{id}/use · 记录模板使用
export function createReplyTemplatesUseById(id, data) {
  return http.post(`/reply-templates/${encodeURIComponent(String(id))}/use`, data)
}
