/* --------------------------------------------------------------------------
 * user 模块（swagger tag = user，11 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /me/health-manager · 我的健康管家：主管医生+客服信息（代码仍保留，文档已标记移除）
export function getMeHealthManager() {
  return http.get('/me/health-manager')
}

// GET /me/home · 患者首页聚合（术后天数/顾问名片/健康监测/陪诊/待确认告知书）
export function getMeHome() {
  return http.get('/me/home')
}

// GET /me/informed-consent · 我的告知书列表（按术式匹配，含已确认标记）
export function getMeInformedConsent() {
  return http.get('/me/informed-consent')
}

// POST /me/informed-consent/{id}/confirm · 确认告知书（幂等）
export function confirmMeInformedConsentById(id) {
  return http.post(`/me/informed-consent/${encodeURIComponent(String(id))}/confirm`)
}

// GET /me/medical-record · 我的病历
export function getMeMedicalRecord() {
  return http.get('/me/medical-record')
}

// POST /me/medical-record/confirm · 确认 OCR 结果回填 patient + 病历/检验指标（部分更新）
export function confirmMeMedicalRecord(data) {
  return http.post('/me/medical-record/confirm', data)
}

// POST /me/medical-record/scan · 扫一扫添加：LLM 自动分类病历/检验报告
export function createMeMedicalRecordScan(data) {
  return http.post('/me/medical-record/scan', data)
}

// GET /me/medical-record/scan/{taskId} · OCR 识别结果（docType+fields+labReports）
export function getMeMedicalRecordScanBytaskIdById(taskId) {
  return http.get(`/me/medical-record/scan/${encodeURIComponent(String(taskId))}`)
}

// POST /me/medical-record/scan/{taskId}/apply · 重试 OCR 检验自动入库（幂等）
export function createMeMedicalRecordScanBytaskIdApplyById(taskId) {
  return http.post(`/me/medical-record/scan/${encodeURIComponent(String(taskId))}/apply`)
}

// GET /me/profile · 我的个人基本信息
export function getMeProfile() {
  return http.get('/me/profile')
}

// PUT /me/profile · 编辑我的信息（白名单字段+手机号验证码）
export function updateMeProfile(data) {
  return http.put('/me/profile', data)
}
