/* --------------------------------------------------------------------------
 * health 模块（swagger tag = health，54 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /exercise/library · 运动动作库
export function getExerciseLibrary(params = {}) {
  return http.get('/exercise/library', params)
}

// GET /exercise/self-eval/library · 运动自评项目库
export function getExerciseSelfEvalLibrary(params = {}) {
  return http.get('/exercise/self-eval/library', params)
}

// PUT /health-records/{id}/advice · 健康记录写建议（客服/后台）
export function updateHealthRecordsAdviceById(id, data) {
  return http.put(`/health-records/${encodeURIComponent(String(id))}/advice`, data)
}

// GET /me/devices · 本人已绑定设备列表
export function getMeDevices() {
  return http.get('/me/devices')
}

// POST /me/devices · 绑定 BLE 设备（同用户同 MAC 不可重复）
export function createMeDevices(data) {
  return http.post('/me/devices', data)
}

// DELETE /me/devices/{id} · 解绑本人设备
export function deleteMeDevicesById(id) {
  return http.delete(`/me/devices/${encodeURIComponent(String(id))}`)
}

// POST /me/devices/{id}/sync · 同步设备：体脂秤必传 weightKg 并 upsert 当日 SCALE 记录；睡眠仪仅更新时间/电量
export function syncMeDevicesById(id, data) {
  return http.post(`/me/devices/${encodeURIComponent(String(id))}/sync`, data)
}

// GET /me/exercise/eval-config · 评估表单配置（PC 可维护；配置缺失失败关闭 400）
export function getMeExerciseEvalConfig() {
  return http.get('/me/exercise/eval-config')
}

// POST /me/exercise/items/{id}/complete-set · 完成一组（达到目标组数→NEED_EVAL）
export function createMeExerciseItemsCompleteSetById(id) {
  return http.post(`/me/exercise/items/${encodeURIComponent(String(id))}/complete-set`)
}

// POST /me/exercise/items/{id}/evaluation · 训练后评估（动态表单；异常→PAUSED）
export function createMeExerciseItemsEvaluationById(id, data) {
  return http.post(`/me/exercise/items/${encodeURIComponent(String(id))}/evaluation`, data)
}

// POST /me/exercise/items/{id}/finish · 提前结束动作（→NEED_EVAL）
export function createMeExerciseItemsFinishById(id) {
  return http.post(`/me/exercise/items/${encodeURIComponent(String(id))}/finish`)
}

// POST /me/exercise/items/{id}/pause · 暂停动作（异常，无自动恢复）
export function createMeExerciseItemsPauseById(id) {
  return http.post(`/me/exercise/items/${encodeURIComponent(String(id))}/pause`)
}

// GET /me/exercise/plan · 我的运动康复方案（动作+本周统计；每日重置昨日完成项）
export function getMeExercisePlan() {
  return http.get('/me/exercise/plan')
}

// GET /me/health-archive · 我的健康档案（基本信息+肿瘤标志物/血常规/肝功能 records+historyTrend）
export function getMeHealthArchive(params = {}) {
  return http.get('/me/health-archive', params)
}

// GET /me/health-dashboard · 我的健康看板（骨架）
export function getMeHealthDashboard() {
  return http.get('/me/health-dashboard')
}

// GET /me/health-records · 我的健康记录（按类型/时间；legacy 兼容入口）
export function getMeHealthRecords(params = {}) {
  return http.get('/me/health-records', params)
}

// POST /me/health-records · 录入健康数据（legacy；体重统一走 canonical 逻辑）
export function createMeHealthRecords(data) {
  return http.post('/me/health-records', data)
}

// POST /me/medication · 添加用药（药名+每日次数 1-3；v3 不再设置提醒时间）
export function createMeMedication(data) {
  return http.post('/me/medication', data)
}

// PUT /me/medication/reminder · 用药提醒设置（已移除：接口固定返回 400）
export function updateMeMedicationReminder() {
  return http.put('/me/medication/reminder')
}

// GET /me/medication/today · 今日用药列表（status 由当日打卡推导）
export function getMeMedicationToday() {
  return http.get('/me/medication/today')
}

// DELETE /me/medication/{id} · 删除本人用药提醒
export function deleteMeMedicationById(id) {
  return http.delete(`/me/medication/${encodeURIComponent(String(id))}`)
}

// POST /me/medication/{id}/take · 用药打卡（当日幂等）
export function takeMeMedicationById(id) {
  return http.post(`/me/medication/${encodeURIComponent(String(id))}/take`)
}

// POST /me/nutrition/analyze · 拍照→AI 营养分析（失败降级 mock；每日 30 次）
export function createMeNutritionAnalyze(data) {
  return http.post('/me/nutrition/analyze', data)
}

// GET /me/scales/psqi · PSQI 睡眠评估题目（近1个月，18题）
export function getMeScalesPsqi() {
  return http.get('/me/scales/psqi')
}

// POST /me/scales/psqi/draft · PSQI 断点暂存（upsert 唯一草稿）
export function createMeScalesPsqiDraft(data) {
  return http.post('/me/scales/psqi/draft', data)
}

// GET /me/scales/psqi/status · PSQI 评估状态（UNASSESSED/IN_PROGRESS/COMPLETED/EXPIRED）
export function getMeScalesPsqiStatus() {
  return http.get('/me/scales/psqi/status')
}

// GET /me/scales/psqi/submissions · PSQI 历史记录
export function getMeScalesPsqiSubmissions(params = {}) {
  return http.get('/me/scales/psqi/submissions', params)
}

// POST /me/scales/psqi/submissions · 提交 PSQI 作答→服务端计分（0-21+7维度）
export function createMeScalesPsqiSubmissions(data) {
  return http.post('/me/scales/psqi/submissions', data)
}

// GET /me/weight/records · 体重记录列表（range=7d|30d，默认 7d；最近 200 条）
export function getMeWeightRecords(params = {}) {
  return http.get('/me/weight/records', params)
}

// POST /me/weight/records · 新增体重记录（record_date=今天）
export function createMeWeightRecords(data) {
  return http.post('/me/weight/records', data)
}

// DELETE /me/weight/records/{id} · 删除本人未删除的体重记录
export function deleteMeWeightRecordsById(id) {
  return http.delete(`/me/weight/records/${encodeURIComponent(String(id))}`)
}

// PUT /patients/{id}/exercise/items/{itemId}/unlock · 人工解锁动作项（客服/医生/公司管理）
export function updatePatientsExerciseItemsByitemIdUnlockById(id, itemId) {
  return http.put(`/patients/${encodeURIComponent(String(id))}/exercise/items/${encodeURIComponent(String(itemId))}/unlock`)
}

// GET /patients/{id}/exercise/plan · 运动方案（管理端）
export function getPatientsExercisePlanById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/exercise/plan`)
}

// PUT /patients/{id}/exercise/plan · 保存运动方案
export function updatePatientsExercisePlanById(id, data) {
  return http.put(`/patients/${encodeURIComponent(String(id))}/exercise/plan`, data)
}

// POST /patients/{id}/exercise/plan/items/archive · 批量归档动作项
export function createPatientsExercisePlanItemsArchiveById(id, data) {
  return http.post(`/patients/${encodeURIComponent(String(id))}/exercise/plan/items/archive`, data)
}

// POST /patients/{id}/exercise/plan/items/{itemId}/archive · 归档动作项
export function createPatientsExercisePlanItemsByitemIdArchiveById(id, itemId) {
  return http.post(`/patients/${encodeURIComponent(String(id))}/exercise/plan/items/${encodeURIComponent(String(itemId))}/archive`)
}

// PUT /patients/{id}/exercise/plan/order · 保存运动方案排序
export function updatePatientsExercisePlanOrderById(id, data) {
  return http.put(`/patients/${encodeURIComponent(String(id))}/exercise/plan/order`, data)
}

// GET /patients/{id}/exercise/self-eval-config · 患者自评配置
export function getPatientsExerciseSelfEvalConfigById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/exercise/self-eval-config`)
}

// PUT /patients/{id}/exercise/self-eval-config · 保存患者自评配置
export function updatePatientsExerciseSelfEvalConfigById(id, data) {
  return http.put(`/patients/${encodeURIComponent(String(id))}/exercise/self-eval-config`, data)
}

// GET /patients/{id}/exercise/weekly-completion · 运动周完成率
export function getPatientsExerciseWeeklyCompletionById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/exercise/weekly-completion`)
}

// GET /patients/{id}/health-dashboard · 患者看板（骨架：最近20条+趋势占位）
export function getPatientsHealthDashboardById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/health-dashboard`)
}

// GET /patients/{id}/health-records · 患者健康记录（后台）
export function getPatientsHealthRecordsById(id, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/health-records`, params)
}

// POST /patients/{id}/health-records · 后台代录健康数据（公司管理/客服）
export function createPatientsHealthRecordsById(id, data) {
  return http.post(`/patients/${encodeURIComponent(String(id))}/health-records`, data)
}

// GET /patients/{id}/scales · 患者 PSQI 结果（后台查看）
export function getPatientsScalesById(id) {
  return http.get(`/patients/${encodeURIComponent(String(id))}/scales`)
}

// GET /patients/{patientId}/medication/records · 按日用药计划+状态
export function getPatientsBypatientIdMedicationRecordsById(patientId, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(patientId))}/medication/records`, params)
}

// PUT /patients/{patientId}/medication/records/{logId} · 客服代录服药状态
export function updatePatientsBypatientIdMedicationRecordsBylogIdById(patientId, logId, data) {
  return http.put(`/patients/${encodeURIComponent(String(patientId))}/medication/records/${encodeURIComponent(String(logId))}`, data)
}

// GET /patients/{patientId}/medication/reminders · 用药提醒列表
export function getPatientsBypatientIdMedicationRemindersById(patientId) {
  return http.get(`/patients/${encodeURIComponent(String(patientId))}/medication/reminders`)
}

// POST /patients/{patientId}/medication/reminders · 新增用药提醒
export function createPatientsBypatientIdMedicationRemindersById(patientId, data) {
  return http.post(`/patients/${encodeURIComponent(String(patientId))}/medication/reminders`, data)
}

// DELETE /patients/{patientId}/medication/reminders/{id} · 删除用药提醒
export function deletePatientsBypatientIdMedicationRemindersById(patientId, id) {
  return http.delete(`/patients/${encodeURIComponent(String(patientId))}/medication/reminders/${encodeURIComponent(String(id))}`)
}

// PUT /patients/{patientId}/medication/reminders/{id} · 编辑用药提醒
export function updatePatientsBypatientIdMedicationRemindersById(patientId, id, data) {
  return http.put(`/patients/${encodeURIComponent(String(patientId))}/medication/reminders/${encodeURIComponent(String(id))}`, data)
}

// PUT /patients/{patientId}/medication/reminders/{id}/push · 推送开关
export function updatePatientsBypatientIdMedicationRemindersPushById(patientId, id, data) {
  return http.put(`/patients/${encodeURIComponent(String(patientId))}/medication/reminders/${encodeURIComponent(String(id))}/push`, data)
}

// GET /patients/{patientId}/sleep/assessments · PSQI 评估历史
export function getPatientsBypatientIdSleepAssessmentsById(patientId, params = {}) {
  return http.get(`/patients/${encodeURIComponent(String(patientId))}/sleep/assessments`, params)
}

// PUT /patients/{patientId}/sleep/assessments/{assessmentId}/advice · 保存睡眠 AI 建议
export function updatePatientsBypatientIdSleepAssessmentsByassessmentIdAdviceById(patientId, assessmentId, data) {
  return http.put(`/patients/${encodeURIComponent(String(patientId))}/sleep/assessments/${encodeURIComponent(String(assessmentId))}/advice`, data)
}

// GET /patients/{patientId}/sleep/device · 睡眠设备绑定
export function getPatientsBypatientIdSleepDeviceById(patientId) {
  return http.get(`/patients/${encodeURIComponent(String(patientId))}/sleep/device`)
}
