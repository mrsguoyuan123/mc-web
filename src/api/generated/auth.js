/* --------------------------------------------------------------------------
 * auth 模块（swagger tag = auth，19 个接口）
 * 自动生成：来源 swagger.json，请勿手改；业务包装另建 modules 文件。
 * 命名：get/create/update/delete + 资源名，路径含 {id} 统一 ById 后缀。
 * 约定：http 封装负责雪花 ID 字符串化；路径参数统一 encodeURIComponent(String(x))。
 * -------------------------------------------------------------------------- */
import http from '../frontApikit.js'

// GET /accounts/login-logs · 登录日志（公司管理）
export function getAccountsLoginLogs(params = {}) {
  return http.get('/accounts/login-logs', params)
}

// GET /accounts/operation-logs · 操作日志（公司管理）
export function getAccountsOperationLogs(params = {}) {
  return http.get('/accounts/operation-logs', params)
}

// PUT /accounts/security · 安全选项（骨架占位）
export function updateAccountsSecurity(data) {
  return http.put('/accounts/security', data)
}

// GET /auth/dev-tokens · dev 免登静态 token（仅 dev profile 生效，生产 404）
export function getAuthDevTokens() {
  return http.get('/auth/dev-tokens')
}

// POST /auth/doctor/sms-login · 医生手机号验证码登录（兼容入口，推荐统一 sms-login）
export function loginAuthDoctorSms(data) {
  return http.post('/auth/doctor/sms-login', data)
}

// POST /auth/login · 员工账号密码登录（PC后台/手机端客服陪诊师医生医院管理）
export function loginAuth(data) {
  return http.post('/auth/login', data)
}

// POST /auth/logout · 登出（注销 refresh token；需携带 access token）
export function logoutAuth(params = {}) {
  return http.post('/auth/logout', params)
}

// GET /auth/me · 当前登录用户（角色/数据范围）
export function getAuthMe() {
  return http.get('/auth/me')
}

// PUT /auth/password · 修改自己的密码（员工/患者共用）
export function updateAuthPassword(data) {
  return http.put('/auth/password', data)
}

// POST /auth/pc/login · PC 账密登录：返回 loginTicket + 角色列表
export function loginAuthPc(data) {
  return http.post('/auth/pc/login', data)
}

// POST /auth/pc/select-role · PC 选择角色换 token
export function createAuthPcSelectRole(data) {
  return http.post('/auth/pc/select-role', data)
}

// POST /auth/pc/switch-role · PC 已登录切换角色
export function createAuthPcSwitchRole(data) {
  return http.post('/auth/pc/switch-role', data)
}

// POST /auth/refresh · 刷新令牌
export function refreshAuth(params = {}) {
  return http.post('/auth/refresh', params)
}

// POST /auth/register · 自助注册已关闭（旧路由兼容，固定业务错误）
export function createAuthRegister(data) {
  return http.post('/auth/register', data)
}

// POST /auth/sms-code · 发送短信验证码（60秒限频）
export function createAuthSmsCode(data) {
  return http.post('/auth/sms-code', data)
}

// POST /auth/sms-login · 小程序统一手机号验证码登录（后台角色，无角色选择）
export function loginAuthSms(data) {
  return http.post('/auth/sms-login', data)
}

// POST /auth/wx-login · 微信登录（未绑定时验证手机号关联后台账号）
export function loginAuthWx(params = {}) {
  return http.post('/auth/wx-login', params)
}

// GET /me/settings · 系统设定（骨架占位）
export function getMeSettings() {
  return http.get('/me/settings')
}

// PUT /me/settings · 更新系统设定（骨架占位）
export function updateMeSettings(data) {
  return http.put('/me/settings', data)
}
