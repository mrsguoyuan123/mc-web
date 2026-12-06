/* --------------------------------------------------------------------------
 * dashboard 模块（swagger tag = dashboard，18 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /dashboard/anomalies · 异常预警
export function getDashboardAnomalies(params = {}) {
  return http.get('/dashboard/anomalies', params)
}

// GET /dashboard/filters · 看板筛选器
export function getDashboardFilters() {
  return http.get('/dashboard/filters')
}

// GET /dashboard/focus-node · 当前聚焦对象
export function getDashboardFocusNode(params = {}) {
  return http.get('/dashboard/focus-node', params)
}

// GET /dashboard/knowledge-graph · 健康服务知识图谱
export function getDashboardKnowledgeGraph(params = {}) {
  return http.get('/dashboard/knowledge-graph', params)
}

// GET /dashboard/live-events · 实时事件
export function getDashboardLiveEvents(params = {}) {
  return http.get('/dashboard/live-events', params)
}

// GET /dashboard/overview · 全局看板概览
export function getDashboardOverview(params = {}) {
  return http.get('/dashboard/overview', params)
}

// GET /dashboard/service-activity · 服务项目活跃度
export function getDashboardServiceActivity(params = {}) {
  return http.get('/dashboard/service-activity', params)
}

// GET /dashboard/service-trend · 服务规模趋势
export function getDashboardServiceTrend(params = {}) {
  return http.get('/dashboard/service-trend', params)
}

// GET /department/dashboard/daily-consultations · 科室近 N 日咨询
export function getDepartmentDashboardDailyConsultations(params = {}) {
  return http.get('/department/dashboard/daily-consultations', params)
}

// GET /department/dashboard/efficiency · 科室效能
export function getDepartmentDashboardEfficiency() {
  return http.get('/department/dashboard/efficiency')
}

// GET /department/dashboard/hourly-distribution · 科室时段分布
export function getDepartmentDashboardHourlyDistribution(params = {}) {
  return http.get('/department/dashboard/hourly-distribution', params)
}

// GET /department/dashboard/summary · 科室看板概览
export function getDepartmentDashboardSummary(params = {}) {
  return http.get('/department/dashboard/summary', params)
}

// GET /department/dashboard/trends · 科室看板趋势
export function getDepartmentDashboardTrends(params = {}) {
  return http.get('/department/dashboard/trends', params)
}

// GET /hospital/dashboard/daily-activity · 医院近 N 日活跃
export function getHospitalDashboardDailyActivity(params = {}) {
  return http.get('/hospital/dashboard/daily-activity', params)
}

// GET /hospital/dashboard/departments · 医院科室分布
export function getHospitalDashboardDepartments(params = {}) {
  return http.get('/hospital/dashboard/departments', params)
}

// GET /hospital/dashboard/efficiency · 医院效能
export function getHospitalDashboardEfficiency() {
  return http.get('/hospital/dashboard/efficiency')
}

// GET /hospital/dashboard/summary · 医院看板概览
export function getHospitalDashboardSummary(params = {}) {
  return http.get('/hospital/dashboard/summary', params)
}

// GET /hospital/dashboard/trends · 医院看板趋势
export function getHospitalDashboardTrends(params = {}) {
  return http.get('/hospital/dashboard/trends', params)
}
