/* --------------------------------------------------------------------------
 * account 模块（swagger tag = account，5 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// PUT /me/account/profile · 员工个人资料编辑
export function updateMeAccountProfile(data) {
  return http.put('/me/account/profile', data)
}

// GET /me/login-logs · 个人登录日志
export function getMeLoginLogs(params = {}) {
  return http.get('/me/login-logs', params)
}

// GET /me/operation-logs · 个人操作日志
export function getMeOperationLogs(params = {}) {
  return http.get('/me/operation-logs', params)
}

// GET /me/security · 个人安全设置
export function getMeSecurity() {
  return http.get('/me/security')
}

// PUT /me/security · 保存个人安全设置
export function updateMeSecurity(data) {
  return http.put('/me/security', data)
}
