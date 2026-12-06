/* --------------------------------------------------------------------------
 * notification 模块（swagger tag = notification，17 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /message-center/records · 发送台账（message:manage，与本人收件箱共享已读状态）
export function getMessageCenterRecords(params = {}) {
  return http.get('/message-center/records', params)
}

// GET /message-center/rules · 消息触发规则（message:manage）
export function getMessageCenterRules() {
  return http.get('/message-center/rules')
}

// PUT /message-center/rules/{id} · 更新触发规则（scene/code不可变，message:manage）
export function updateMessageCenterRulesById(id, data) {
  return http.put(`/message-center/rules/${encodeURIComponent(String(id))}`, data)
}

// GET /message-center/statistics · 消息台账统计（message:manage）
export function getMessageCenterStatistics(params = {}) {
  return http.get('/message-center/statistics', params)
}

// GET /message-center/templates · 消息模板列表（message:manage）
export function getMessageCenterTemplates(params = {}) {
  return http.get('/message-center/templates', params)
}

// POST /message-center/templates · 新增消息模板（message:manage）
export function createMessageCenterTemplates(data) {
  return http.post('/message-center/templates', data)
}

// DELETE /message-center/templates/{id} · 删除消息模板（message:manage）
export function deleteMessageCenterTemplatesById(id) {
  return http.delete(`/message-center/templates/${encodeURIComponent(String(id))}`)
}

// PUT /message-center/templates/{id} · 更新完整消息模板（message:manage）
export function updateMessageCenterTemplatesById(id, data) {
  return http.put(`/message-center/templates/${encodeURIComponent(String(id))}`, data)
}

// PUT /message-center/templates/{id}/status · 启停消息模板（message:manage）
export function updateMessageCenterTemplatesStatusById(id, data) {
  return http.put(`/message-center/templates/${encodeURIComponent(String(id))}/status`, data)
}

// GET /notifications · 通知列表（系统信息/资料更新/人工服务提醒/风险）
export function getNotifications(params = {}) {
  return http.get('/notifications', params)
}

// PUT /notifications/read · 全部标记已读
export function updateNotificationsRead() {
  return http.put('/notifications/read')
}

// PUT /notifications/read-category · 按分类标记已读（聊天单独标记）
export function updateNotificationsReadCategory(data) {
  return http.put('/notifications/read-category', data)
}

// GET /notifications/todo · 按角色聚合待办
export function getNotificationsTodo() {
  return http.get('/notifications/todo')
}

// GET /notifications/unread-count · 未读数
export function getNotificationsUnreadCount() {
  return http.get('/notifications/unread-count')
}

// GET /notifications/unread-summary · 当前身份未读分类汇总
export function getNotificationsUnreadSummary() {
  return http.get('/notifications/unread-summary')
}

// POST /notifications/wx-subscribe · 小程序订阅消息授权登记（TODO 骨架）
export function createNotificationsWxSubscribe(data) {
  return http.post('/notifications/wx-subscribe', data)
}

// PUT /notifications/{id}/read · 单条已读
export function updateNotificationsReadById(id) {
  return http.put(`/notifications/${encodeURIComponent(String(id))}/read`)
}
