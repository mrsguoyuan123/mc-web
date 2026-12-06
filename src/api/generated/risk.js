/* --------------------------------------------------------------------------
 * risk 模块（swagger tag = risk，4 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /risk-alerts · 风险提示列表（PC客服核心模块）
export function getRiskAlerts(params = {}) {
  return http.get('/risk-alerts', params)
}

// POST /risk-alerts · 手动上报风险（兜底）
export function createRiskAlerts(data) {
  return http.post('/risk-alerts', data)
}

// GET /risk-alerts/summary · 风险统计（未处理/高中低）
export function getRiskAlertsSummary() {
  return http.get('/risk-alerts/summary')
}

// PUT /risk-alerts/{id} · 处理/关闭风险提示
export function updateRiskAlertsById(id, data) {
  return http.put(`/risk-alerts/${encodeURIComponent(String(id))}`, data)
}
