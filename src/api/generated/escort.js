/* --------------------------------------------------------------------------
 * escort 模块（swagger tag = escort，25 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /escort/active-service · 当前陪诊师进行中服务（无则null）
export function getEscortActiveService() {
  return http.get('/escort/active-service')
}

// GET /escort/bookings · 权限范围内预约管理（service:escort:manage）
export function getEscortBookings(params = {}) {
  return http.get('/escort/bookings', params)
}

// POST /escort/bookings · 管理员协助预约
export function createEscortBookings(data) {
  return http.post('/escort/bookings', data)
}

// PUT /escort/bookings/{id} · 管理员改期/备注
export function updateEscortBookingsById(id, data) {
  return http.put(`/escort/bookings/${encodeURIComponent(String(id))}`, data)
}

// PUT /escort/bookings/{id}/assign · 管理员改派陪诊师
export function assignEscortBookingsById(id, params = {}) {
  return http.put(`/escort/bookings/${encodeURIComponent(String(id))}/assign`, params)
}

// POST /escort/bookings/{id}/cancel · 管理员取消预约（返还 1 次）
export function cancelEscortBookingsById(id) {
  return http.post(`/escort/bookings/${encodeURIComponent(String(id))}/cancel`)
}

// PUT /escort/config · 陪诊全局配置（未实现：Controller 固定返回 400）
export function updateEscortConfig(data) {
  return http.put('/escort/config', data)
}

// GET /escort/orders · 管理端和陪诊师统一订单列表（分页）
export function getEscortOrders(params = {}) {
  return http.get('/escort/orders', params)
}

// GET /escort/orders/{id} · 订单详情（含患者基本信息、服务记录与打卡）
export function getEscortOrdersById(id) {
  return http.get(`/escort/orders/${encodeURIComponent(String(id))}`)
}

// PUT /escort/orders/{id}/accept · 接单（WAIT_ACCEPT→CONFIRMED）
export function acceptEscortOrdersById(id) {
  return http.put(`/escort/orders/${encodeURIComponent(String(id))}/accept`)
}

// POST /escort/orders/{id}/checkin · 到院打卡（定位+地址+照片；记录 ARRIVE 打卡）
export function createEscortOrdersCheckinById(id, data) {
  return http.post(`/escort/orders/${encodeURIComponent(String(id))}/checkin`, data)
}

// POST /escort/orders/{id}/service-record · 提交服务记录（订单归档 COMPLETED；COMPLETED 才累加服务人次）
export function createEscortOrdersServiceRecordById(id, data) {
  return http.post(`/escort/orders/${encodeURIComponent(String(id))}/service-record`, data)
}

// PUT /escort/orders/{id}/start · 开始服务（CONFIRMED→IN_SERVICE）
export function startEscortOrdersById(id) {
  return http.put(`/escort/orders/${encodeURIComponent(String(id))}/start`)
}

// GET /escort/profile-stats · 陪诊师个人资料+统计（姓名/头像/电话/简介/年限/评分/累计/本月）
export function getEscortProfileStats() {
  return http.get('/escort/profile-stats')
}

// GET /escort/schedules · 月历排班（yyyy-MM-dd → 时段订单）
export function getEscortSchedules(params = {}) {
  return http.get('/escort/schedules', params)
}

// GET /escort/service-records · 权限范围内服务记录（service:escort:manage）
export function getEscortServiceRecords(params = {}) {
  return http.get('/escort/service-records', params)
}

// GET /escort/service-records/stats · 服务记录证据完整度统计（service:escort:manage）
export function getEscortServiceRecordsStats(params = {}) {
  return http.get('/escort/service-records/stats', params)
}

// GET /escort/service-records/{id} · 服务记录与证据详情（service:escort:manage）
export function getEscortServiceRecordsById(id) {
  return http.get(`/escort/service-records/${encodeURIComponent(String(id))}`)
}

// GET /escort/stats · 陪诊师工作台统计（待接单/待服务/服务中/已完成/服务人数）
export function getEscortStats() {
  return http.get('/escort/stats')
}

// GET /escort/users · 陪诊师服务过的患者（会话入口+未读数）
export function getEscortUsers() {
  return http.get('/escort/users')
}

// GET /me/escort · 我的陪诊（剩余次数+当前有效预约）
export function getMeEscort() {
  return http.get('/me/escort')
}

// GET /me/escort/bookings · 我的预约列表（含陪诊师联系方式）
export function getMeEscortBookings() {
  return http.get('/me/escort/bookings')
}

// POST /me/escort/bookings · 预约陪诊（预约即扣 1 次；明天起 10 天；时段冲突校验）
export function createMeEscortBookings(data) {
  return http.post('/me/escort/bookings', data)
}

// POST /me/escort/bookings/{id}/cancel · 取消预约（全额返还 1 次；仅 WAIT_ACCEPT/CONFIRMED 可取消）
export function cancelMeEscortBookingsById(id) {
  return http.post(`/me/escort/bookings/${encodeURIComponent(String(id))}/cancel`)
}

// GET /me/escort/caregivers · 可预约陪诊师列表（含忙碌时段）
export function getMeEscortCaregivers() {
  return http.get('/me/escort/caregivers')
}
